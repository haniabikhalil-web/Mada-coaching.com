// Every way to pay for Mada AI must reach Stripe, and no step may leave a blank page.
//
// On 20 Dec 2026 a redesign dropped the one line that put the plan cards on the checkout page. Nothing threw, the prices
// still matched the contract and the site still built, so nothing failed, and nobody could buy. This test drives the real
// built pages in a browser and asks the only questions that matter: is there something to press, does pressing it ask the
// server for the right plan, and does the browser then go to Stripe.
//
// Run after a build, from the repository root:  node tests/checkout.test.js
// Needs Playwright. In CI (CI=true) a missing Playwright is a failure, not a skip. No network and no Stripe: both are faked.

const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const CONTRACT = JSON.parse(fs.readFileSync(path.join(__dirname, 'pricing_contract.json'), 'utf8'));
const PASSES = CONTRACT.passes, ADDONS = CONTRACT.addons;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
                '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon', '.woff2': 'font/woff2' };

let chromium, devices;
for (const where of ['playwright', '/opt/npm-tools/node_modules/playwright', '/opt/node22/lib/node_modules/playwright']) {
  try { ({ chromium, devices } = require(where)); break; } catch (e) { /* try the next one */ }
}
if (!chromium) {
  console.log('checkout: Playwright not installed');
  process.exit(process.env.CI ? 1 : 0);
}

const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p.endsWith('/')) p += 'index.html';
  const file = path.join(ROOT, p);
  if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});

const rows = [];
function check(area, what, ok, detail) {
  rows.push({ area, what, ok: !!ok });
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} [${area}] ${what}${ok || detail === undefined ? '' : ': ' + JSON.stringify(detail)}`);
}

const STRIPE = 'https://checkout.stripe.com/c/pay/cs_test_fake';
const NOPASS = { active: false, plan: null, addons: [], coach: { total: 0, taken: 0, left: 0, nextExpiry: null }, coachSessions: [], lastPass: null, upgradeCreditCents: 0 };
const RUNNING = {
  active: true, plan: 'pass90', planName: 'Mada AI 90-Day Prep Pass', startsAt: '2026-12-20T00:00:00Z', expiresAt: '2027-03-20T00:00:00Z', daysLeft: 83,
  interviewsTotal: 40, interviewsUsed: 3, interviewsLeft: 37, unlimited: false, minutesTotal: 240, minutesUsed: 10, minutesLeft: 230,
  coach: { total: 0, taken: 0, left: 0, nextExpiry: null }, coachSessions: [], lastPass: null, upgradeCreditCents: 0,
  addons: ADDONS.map(a => ({ id: a.id, name: a.id, priceCents: a.price_usd * 100, available: true })),
};

// One visit: a fresh browser context, signed in or not, with the server's answers faked.
async function visit(browser, port, url, o = {}) {
  const ctx = await browser.newContext(o.mobile ? devices['iPhone 13'] : { viewport: { width: 1280, height: 900 } });
  const p = await ctx.newPage();
  const seen = { errors: [], checkouts: [], stripe: null, otp: 0 };
  p.on('pageerror', e => seen.errors.push(e.message));
  if (o.signedIn !== false) await p.addInitScript(() => {
    localStorage.setItem('mada_ai_session', JSON.stringify({ token: 't', email: 'buyer@example.com', refresh: 'r', until: Date.now() + 3e6 }));
  });
  const json = (r, body, status = 200) => r.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: JSON.stringify(body) });
  // The last matching route registered is the one that runs, so the catch-all for other sites goes first.
  await p.route(u => u.hostname !== '127.0.0.1', r => r.abort());
  await p.route('https://checkout.stripe.com/**', r => { seen.stripe = r.request().url(); return r.fulfill({ status: 200, contentType: 'text/html', body: '<title>Stripe</title>' }); });
  await p.route('**/auth/v1/**', r => {
    if (r.request().method() === 'OPTIONS') return json(r, {});
    if (/\/otp/.test(r.request().url())) { seen.otp++; return json(r, {}); }
    if (o.refreshFails && /token\?grant_type/.test(r.request().url())) return json(r, {}, 400);
    return json(r, { access_token: 't2', refresh_token: 'r2', expires_in: 3600 });
  });
  await p.route('**/functions/v1/**', r => {
    if (r.request().method() === 'OPTIONS') return json(r, {});
    const fn = r.request().url().split('/').pop();
    let body = {};
    try { body = JSON.parse(r.request().postData() || '{}'); } catch (e) { /* none */ }
    if (o.fn) { const a = o.fn(fn, body, seen); if (a) return a === 'drop' ? r.abort() : json(r, a.body, a.status || 200); }
    if (fn === 'prep-access' && body.action === 'checkout') { seen.checkouts.push(body.plan); return json(r, { url: STRIPE }); }
    if (fn === 'prep-access') return json(r, o.pass || NOPASS);
    if (fn === 'interview-checkout') return json(r, { credits: 0, pass: !!(o.pass && o.pass.active), free_first: !!o.freeFirst });
    if (fn === 'interview-report') return json(r, { reports: [] });
    return json(r, { active: false, status: null, attempts: [] });
  });
  if (o.block) await p.route(o.block, r => r.abort());
  await p.goto(`http://127.0.0.1:${port}${url}`, { waitUntil: 'load' });
  await p.waitForTimeout(o.wait || 500);
  return { p, seen, done: () => ctx.close() };
}
const text = (p, sel) => p.evaluate(s => { const n = document.querySelector(s); return n ? n.innerText.trim() : ''; }, sel);
const START = '/ai/case-practice/start/';

async function run(browser, port) {
  // ---- Every pricing button on the site leads to a checkout page that can take the money
  for (const from of ['/ai/', '/pricing/']) {
    const v = await visit(browser, port, from);
    const got = await v.p.evaluate(() => [...document.querySelectorAll('[data-plan-cta]')].map(a => [a.dataset.planCta, new URL(a.href).pathname + new URL(a.href).search]));
    check('entry', `${from} has a buy button for every pass, each to the checkout page`,
      PASSES.every(x => got.some(g => g[0] === x.id && g[1] === `${START}?plan=${x.id}`)), got);
    await v.done();
  }

  for (const mobile of [false, true]) {
    const where = mobile ? 'mobile' : 'desktop';
    for (const pass of PASSES) {
      const v = await visit(browser, port, `${START}?plan=${pass.id}`, { mobile });
      const cards = await v.p.evaluate(() => [...document.querySelectorAll('.call-pay-plans .card')].map(c => {
        const b = c.querySelector('button'), r = b && b.getBoundingClientRect();
        return { price: (c.querySelector('.pp-price') || {}).innerText || '', btn: !!(r && r.width > 40 && r.height > 20), chosen: /Your choice/i.test(c.innerText) };
      }));
      check(where, `${pass.id}: all ${PASSES.length} plan cards are on the page with a button that can be pressed`, cards.length === PASSES.length && cards.every(c => c.btn), cards);
      const i = PASSES.indexOf(pass);
      check(where, `${pass.id}: shows $${pass.price_usd} and is marked as the plan chosen`, !!cards[i] && cards[i].price.startsWith('$' + pass.price_usd) && cards[i].chosen, cards[i]);
      if (cards[i]) {
        await v.p.locator('.call-pay-plans .card button').nth(i).click();
        await v.p.waitForTimeout(400);
      }
      check(where, `${pass.id}: pressing it asks the server for ${pass.id}, once, and goes to Stripe`, v.seen.checkouts.join() === pass.id && !!v.seen.stripe, v.seen);
      check(where, `${pass.id}: no script error`, v.seen.errors.length === 0, v.seen.errors);
      await v.done();
    }
  }
}

module.exports = { visit, check, text, rows, PASSES, ADDONS, NOPASS, RUNNING, START };

server.listen(0, async () => {
  const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
  try { await run(browser, server.address().port); }
  catch (e) { check('test', 'ran to the end', false, e.message); }
  await browser.close();
  server.close();
  const bad = rows.filter(r => !r.ok).length;
  if (process.env.CHECKOUT_REPORT) fs.writeFileSync(process.env.CHECKOUT_REPORT, JSON.stringify(rows, null, 1));
  console.log(bad ? `checkout: ${bad} of ${rows.length} failed` : `checkout: all ${rows.length} passed`);
  process.exit(bad ? 1 : 0);
});
