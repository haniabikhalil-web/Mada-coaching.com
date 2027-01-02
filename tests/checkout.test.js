// Every way to pay for Mada AI must reach Stripe, and no step may leave a blank page.
//
// A page can build, match the price contract and throw no error, and still have nothing to press. This test drives the real built
// pages in a browser and asks the questions that matter: is there something to press, does pressing it ask the server for the right
// plan, and does the browser then go to Stripe.
//
// Run after a build, from the repository root:  node tests/checkout.test.js
// Needs Playwright. In CI (CI=true) a missing Playwright is a failure, not a skip. No Stripe and no real accounts: the server is faked.
//   BROWSER=webkit|firefox|chromium   which engine (webkit is Safari's)
//   BASE_URL=https://mada-coaching.com   test the pages that are live now, with the server still faked. Nothing is bought.

const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const CONTRACT = JSON.parse(fs.readFileSync(path.join(__dirname, 'pricing_contract.json'), 'utf8'));
// PASSES is what can be bought today; SOON is shown and must never reach Stripe.
const PASSES = CONTRACT.passes.filter(p => p.on_sale), SOON = CONTRACT.passes.filter(p => !p.on_sale), ADDONS = CONTRACT.addons;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
                '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon', '.woff2': 'font/woff2' };

let engines, devices;
for (const where of ['playwright', '/opt/npm-tools/node_modules/playwright', '/opt/node22/lib/node_modules/playwright']) {
  try { engines = require(where); devices = engines.devices; break; } catch (e) { /* try the next one */ }
}
if (!engines) {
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

const LIVE = (process.env.BASE_URL || '').replace(/\/+$/, '');
const rows = [];
const far = [];   // server calls that were not sent to the region of the database
function check(area, what, ok, detail) {
  rows.push({ area, what, ok: !!ok });
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} [${area}] ${what}${ok || detail === undefined ? '' : ': ' + JSON.stringify(detail)}`);
}

const STRIPE = 'https://checkout.stripe.com/c/pay/cs_test_fake';
const NOPASS = { active: false, plan: null, addons: [], coach: { total: 0, taken: 0, left: 0, nextExpiry: null }, coachSessions: [], lastPass: null, upgradeCreditCents: 0 };
const RUNNING = {
  active: true, plan: 'pro90', planName: 'Mada Pro Pass', depth: 'advanced', startsAt: '2026-12-20T00:00:00Z', expiresAt: '2027-03-20T00:00:00Z', daysLeft: 83,
  interviewsTotal: 40, interviewsUsed: 3, interviewsLeft: 37, unlimited: false, minutesTotal: 240, minutesUsed: 10, minutesLeft: 230,
  coach: { total: 0, taken: 0, left: 0, nextExpiry: null }, coachSessions: [], lastPass: null, upgradeCreditCents: 0,
  addons: ADDONS.map(a => ({ id: a.id, name: a.id, priceCents: a.price_usd * 100, available: true })),
};

const END = '2027-03-20T00:00:00Z', ALL = { academy: END, maths: END, mocks: END, stories: END };
RUNNING.passes = [{ plan: 'pro90', name: 'Mada Pro Pass', expiresAt: END }]; RUNNING.open = ALL;
const ESSENTIAL = Object.assign({}, RUNNING, { plan: 'essential90', planName: 'Mada Essential Pass', depth: 'standard', interviewsTotal: 15, interviewsLeft: 12, minutesTotal: 120, minutesLeft: 110, passes: [{ plan: 'essential90', name: 'Mada Essential Pass', expiresAt: END }] });
const UPS = (...u) => u.map(([plan, priceCents]) => ({ plan, priceCents, paidCents: 5900, expiresAt: END }));
ESSENTIAL.upgrades = UPS(['complete90', 45000]);
const FREE_CODE = Object.assign({}, ESSENTIAL, { upgrades: [] });   // got Essential with a 100% code: nothing to take off
const ONLY_ACADEMY = Object.assign({}, RUNNING, { plan: 'academy90', planName: 'Mada Academy (90 days)', depth: 'standard', interviewsTotal: 0, interviewsUsed: 0, interviewsLeft: 0, minutesTotal: 60, minutesLeft: 60, minutesUsed: 0,
  passes: [{ plan: 'academy90', name: 'Mada Academy (90 days)', expiresAt: END }], open: Object.assign({}, ALL, { mocks: null, stories: null }),
  addons: RUNNING.addons.map(a => Object.assign({}, a, { available: !/^interviews/.test(a.id) })), upgrades: UPS(['essential90', 4000], ['complete90', 49000]) });

// One visit: a fresh browser context, signed in or not, with the server's answers faked.
async function visit(browser, port, url, o = {}) {
  const ctx = await browser.newContext(o.mobile ? devices['iPhone 13'] : { viewport: { width: 1280, height: 900 } });
  const p = await ctx.newPage();
  const seen = { errors: [], checkouts: [], bodies: [], stripe: null, otp: 0, reports: [], status: 0 };
  p.on('pageerror', e => seen.errors.push(e.message));
  if (o.signedIn !== false) await p.addInitScript(() => {
    localStorage.setItem('mada_ai_session', JSON.stringify({ token: 't', email: 'buyer@example.com', refresh: 'r', until: Date.now() + 3e6 }));
  });
  const json = (r, body, status = 200) => r.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: JSON.stringify(body) });
  // The last matching route registered is the one that runs, so the catch-all for other sites goes first.
  const home = LIVE ? new URL(LIVE).hostname : '127.0.0.1';
  await p.route(u => u.hostname !== home, r => r.abort());
  await p.route('https://checkout.stripe.com/**', r => { seen.stripe = r.request().url(); return r.fulfill({ status: 200, contentType: 'text/html', body: '<title>Stripe</title>' }); });
  await p.route('**/auth/v1/**', r => {
    if (r.request().method() === 'OPTIONS') return json(r, {});
    if (/\/otp/.test(r.request().url())) { seen.otp++; return json(r, {}); }
    if (o.refreshFails && /token\?grant_type/.test(r.request().url())) return json(r, {}, 400);
    return json(r, { access_token: 't2', refresh_token: 'r2', expires_in: 3600 });
  });
  await p.route('**/functions/v1/**', r => {
    if (r.request().method() === 'OPTIONS') return json(r, {});
    const fn = r.request().url().split('?')[0].split('/').pop();
    if (!/\?forceFunctionRegion=eu-central-1$/.test(r.request().url())) far.push(fn);
    let body = {};
    try { body = JSON.parse(r.request().postData() || '{}'); } catch (e) { /* none */ }
    seen.bodies.push(body);
    if (fn === 'prep-access' && body.action === 'report_problem') { seen.reports.push(body.stage); return json(r, { ok: true }); }
    if (o.fn) { const a = o.fn(fn, body, seen); if (a) return a === 'drop' ? r.abort() : json(r, a.body, a.status || 200); }
    if (fn === 'prep-access' && body.action === 'checkout') { seen.checkouts.push(body.plan); return json(r, { url: STRIPE }); }
    if (fn === 'prep-access') { seen.status++; return json(r, o.passAfter && seen.status <= o.passAfter ? NOPASS : (o.pass || NOPASS)); }
    if (fn === 'interview-checkout') return json(r, { credits: 0, pass: !!(o.pass && o.pass.active), free_first: !!o.freeFirst });
    if (fn === 'interview-report') return json(r, { reports: [] });
    return json(r, { active: false, status: null, attempts: [] });
  });
  if (o.block) await p.route(o.block, r => r.abort());
  if (o.edit) await p.route(o.edit[0], async r => { const a = await r.fetch(); await r.fulfill({ response: a, body: o.edit[1](await a.text()) }); });
  await p.goto(`${LIVE || 'http://127.0.0.1:' + port}${url}`, { waitUntil: 'load' });
  await p.waitForTimeout(o.wait || 500);
  return { p, seen, done: () => ctx.close() };
}
// A press has worked when Stripe's page was asked for. Wait for that, up to six seconds on a slow machine, then a moment more so that a second request would show too.
async function atStripe(v, after = 400) {
  for (const end = Date.now() + 6000; !v.seen.stripe && Date.now() < end;) await v.p.waitForTimeout(50);
  await v.p.waitForTimeout(after);
}
const text = (p, sel) => p.evaluate(s => { const n = document.querySelector(s); return n ? n.innerText.trim() : ''; }, sel);
const START = '/ai/case-practice/start/';
// The checkout page with the free interview on, whether or not it is on sale today (FREE_FIRST_LIVE).
const FREE_ON = ['**' + START, h => h.replace(/ data-free(?=[ >])/, '').replace('id="call-app"', 'id="call-app" data-free')];

async function run(browser, port) {
  // ---- The menu fits on one line at every width where it is shown, down to a small laptop
  for (const width of [1101, 1180, 1241]) {
    const m = await visit(browser, port, '/coaches/');
    await m.p.setViewportSize({ width, height: 700 });
    const o = await m.p.evaluate(() => ({ wide: document.documentElement.scrollWidth, tall: Math.max(...[...document.querySelectorAll('.nav-links a,.nav-cta a')].map(a => a.offsetHeight)), items: document.querySelectorAll('.nav-links a').length }));
    check('menu', `one line and nothing cut off at ${width}px`, o.wide <= width && o.tall <= 48 && o.items === 8, o);
    await m.done();
  }
  // ---- Every pricing button on the site leads to a checkout page that can take the money
  const only = ids => ids.filter(id => PASSES.some(p => p.id === id));
  const SOLD = { '/pricing/': PASSES.map(p => p.id), '/ai/': only(['essential90', 'pro90', 'complete90']), '/academy/': only(['academy90', 'essential90', 'pro90']) };
  for (const from of Object.keys(SOLD)) {
    const v = await visit(browser, port, from);
    const got = await v.p.evaluate(() => [...document.querySelectorAll('[data-plan-cta]')].map(a => [a.dataset.planCta, new URL(a.href).pathname + new URL(a.href).search]));
    check('entry', `${from} has a buy button for each of ${SOLD[from].join(', ')} and nothing else, each to its own checkout`,
      SOLD[from].every(id => got.some(g => g[0] === id)) && got.every(g => SOLD[from].includes(g[0]) && g[1] === `${START}?plan=${g[0]}`), got);
    check('entry', `${from}: nothing scrolls sideways`, await v.p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    const shown = await v.p.evaluate(() => [...document.querySelectorAll('[data-plan]')].map(c => [c.dataset.plan, (c.querySelector('.plan-price') || {}).textContent]));
    check('entry', `${from} shows each at the price that is charged`, SOLD[from].every(id => shown.some(s => s[0] === id && s[1] === '$' + PASSES.find(p => p.id === id).price_usd)), shown);
    for (const x of SOON) {
      const c = v.p.locator(`[data-plan="${x.id}"]`);
      check('coming soon', `${from}: ${x.id} says so and has no way to pay`, /Coming soon/i.test(await c.innerText()) && await c.locator('[data-plan-cta]').count() === 0 && await c.locator('a[href*="plan="]').count() === 0);
      let sent = null;
      await v.p.route('**/rest/v1/rpc/join_waitlist', r => { if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' } }); sent = JSON.parse(r.request().postData()); return r.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*' } }); });
      await c.locator('[data-waitlist]').click();
      await v.p.fill('#wl-email', 'soon@example.com'); await v.p.check('#wl-consent'); await v.p.click('.wl-submit'); await v.p.waitForTimeout(300);
      check('coming soon', `${from}: leaving an email is saved for the pro-pass list, with consent`, !!sent && sent.p_tool === 'pro-pass' && sent.p_consent === true && /You are on the list/.test(await text(v.p, '.wl-msg')), sent);
    }
    await v.done();
  }

  // Product pages: the hero button lands on the prices, and on a phone the slim bar shows up only between the places that already have a price.
  for (const [page, zone, to] of [['/academy/', '#pricing', '?plan=academy90'], ['/ai/', '#pricing', '#pricing'], ['/expert/', '#services', '#services']]) {
    const v = await visit(browser, port, page, { mobile: true });
    const bar = v.p.locator('[data-buy-bar]'), at = async sel => {
      // Pictures load as the page scrolls and push things down, so scroll again until the place stays in view, then let the bar settle.
      for (let n = 0, still = 0; n < 20 && still < 3; n++) {
        const y = await v.p.evaluate(s => { const e = document.querySelector(s), r = e.getBoundingClientRect(); if (r.top < 80 || r.bottom > innerHeight - 80) { e.scrollIntoView({ block: 'center', behavior: 'instant' }); return false; } return true; }, sel);
        still = y ? still + 1 : 0;
        await v.p.waitForTimeout(150);
      }
    };
    check('phone bar', `${page}: hidden at the top`, !(await bar.isVisible()));
    const y = await v.p.evaluate(s => document.querySelector(s).getBoundingClientRect().top / innerHeight, zone);
    check('phone bar', `${page}: the prices start within one screen of the top`, y <= 1.05, y);
    const mid = { '/academy/': '#curriculum .section-head', '/ai/': '#compare h2', '/expert/': '#matching h2' }[page];
    await at(mid);
    check('phone bar', `${page}: there in the middle of the page, with a way to buy`, await bar.isVisible() && (await bar.locator('a').getAttribute('href')).endsWith(to));
    await at('.recap .btn');
    check('phone bar', `${page}: gone again at the recap, where there is already a button`, !(await bar.isVisible()));
    check('phone bar', `${page}: no script error`, v.seen.errors.length === 0, v.seen.errors);
    await v.done();
    const d = await visit(browser, port, page);
    await d.p.evaluate(s => document.querySelector(s).scrollIntoView({ behavior: 'instant' }), mid); await d.p.waitForTimeout(350);
    check('phone bar', `${page}: never on a computer`, !(await d.p.locator('[data-buy-bar]').isVisible()));
    await d.done();
  }
  {
    const v = await visit(browser, port, '/expert/');
    const got = await v.p.evaluate(() => [...document.querySelectorAll('#services a[href*="tidycal.com"], #full-journey a[href*="tidycal.com"]')].map(a => [a.href.split('/').pop(), a.innerText.trim()]));
    check('experts', 'every service and package can be booked, once, on its own page', got.length === 7 && new Set(got.map(g => g[0])).size === 7, got);
    check('experts', 'the button says what it does: a session, a package or a subscription', got.every(([k, t]) => t === (k === 'mentorship' ? 'Subscribe' : /pack|journey/.test(k) ? 'Book Package' : 'Book a Session')), got);
    await v.done();
  }

  // Links to the passes sold before 31 Dec 2026 are still in emails and shared messages: each must open today's nearest pass.
  for (const [old, now] of [['pass30', 'essential90'], ['pass90', SOON.length ? 'essential90' : 'pro90'], ['coach90', 'complete90'], ['unlimited90', SOON.length ? 'essential90' : 'pro90']]) {
    const v = await visit(browser, port, `${START}?plan=${old}`);
    const chosen = await firstBuy(v.p).count() === 1 && await firstBuy(v.p).getAttribute('data-pay') === now;
    if (chosen) { await firstBuy(v.p).click(); await atStripe(v); }
    check('old link', `?plan=${old} opens ${now}, and buys ${now}`, chosen && v.seen.checkouts.join() === now && !!v.seen.stripe, v.seen);
    await v.done();
  }

  for (const mobile of [false, true]) {
    const where = mobile ? 'mobile' : 'desktop';
    for (const pass of PASSES) {
      const v = await visit(browser, port, `${START}?plan=${pass.id}`, { mobile });
      const o = await seenOrder(v.p), b = await firstBuy(v.p).boundingBox().catch(() => null);
      check(where, `${pass.id}: the order shows its name, $${pass.price_usd}, 90 days and what is included`, named(o, pass) && o.price.startsWith('$' + pass.price_usd) && /90 days/.test(o.price) && o.lines >= 3 && /No automatic renewal/.test(o.text), o);
      check(where, `${pass.id}: one button, big enough to press, and no second choice to make`, !!b && b.width > 40 && b.height > 20 && await v.p.locator('[data-pay]').count() === 1 && await v.p.locator('.call-pay-plans').count() === 0, b);
      check(where, `${pass.id}: the page is titled with the product, not "Your AI interview"`, named({ name: await text(v.p, '#cs-title') }, pass) && named({ name: await v.p.title() }, pass, true), await v.p.title());
      check(where, `${pass.id}: a signed-in buyer is not sent to Stripe before pressing`, v.seen.checkouts.length === 0, v.seen.checkouts);
      await firstBuy(v.p).click();
      await atStripe(v);
      check(where, `${pass.id}: pressing it asks the server for ${pass.id}, once, and goes to Stripe`, v.seen.checkouts.join() === pass.id && !!v.seen.stripe, v.seen);
      check(where, `${pass.id}: no script error`, v.seen.errors.length === 0, v.seen.errors);
      await v.done();
    }
  }

  await newBuyer(browser, port);
  await freeDoor(browser, port);
  await returns(browser, port);
  await addons(browser, port);
  await dialog(browser, port);
  await failures(browser, port);
  await neverBlank(browser, port);
}

// One product, one button. Where several are offered (someone out of interviews who has picked nothing) it is the first of them.
const firstBuy = p => p.locator('[data-pay], .call-pay-plans .card button').first();
const NAMES = { academy90: 'Mada Academy', essential90: 'Essential Pass', pro90: 'Pro Pass', complete90: 'Complete Pass' };
const named = (o, pass, loose) => loose ? o.name.includes(NAMES[pass.id]) : o.name === NAMES[pass.id];
const seenOrder = p => p.evaluate(() => { const o = document.querySelector('.co-order'), t = s => { const n = o && o.querySelector(s); return n ? n.innerText.trim() : ''; }; return { name: t('h2'), price: t('.co-price'), lines: o ? o.querySelectorAll('li').length : 0, text: o ? o.innerText : '' }; });

// ---- Someone new: email, code, and the plan they chose is still waiting for them
async function newBuyer(browser, port) {
  // The whole way in, for every product: they always see what they are buying, and they never choose or press "pay" twice.
  for (const pass of PASSES) for (const mobile of [false, true]) {
    const who = `${pass.id} on ${mobile ? 'a phone' : 'a computer'}`;
    const v = await visit(browser, port, `${START}?plan=${pass.id}`, { signedIn: false, freeFirst: true, mobile });
    const o1 = await seenOrder(v.p), h1 = await text(v.p, '#call-app h3');
    check('sign-up', `${who}: the sign-in says what it is for and shows the order`, h1.includes('Create your account to access') && h1.includes(NAMES[pass.id]) && named(o1, pass) && o1.price.startsWith('$' + pass.price_usd), { h1, o1 });
    await v.p.fill('#call-app input[type=email]', 'new@example.com');
    await v.p.click('#call-app button[type=submit]');
    await v.p.waitForSelector('#call-app input[autocomplete=one-time-code]');
    check('sign-up', `${who}: the order is still there while they enter the code`, named(await seenOrder(v.p), pass));
    await v.p.fill('#call-app input[autocomplete=one-time-code]', '123456');
    await v.p.click('#call-app button[type=submit]');
    await atStripe(v, 900);
    check('sign-up', `${who}: signing in goes straight on to Stripe for ${pass.id}, once, with nothing else to press`, v.seen.checkouts.join() === pass.id && !!v.seen.stripe, v.seen);
    check('sign-up', `${who}: no script error`, v.seen.errors.length === 0, v.seen.errors);
    await v.done();
  }
  {
    // A wrong code keeps the order and offers a new code. Signing in with an account that already has a pass stops for a look first.
    const code = async (v, reply) => {
      if (reply) await v.p.route('**/auth/v1/verify', r => r.request().method() === 'OPTIONS' ? r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' } }) : r.fulfill({ status: reply, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{}' }));
      await v.p.fill('#call-app input[type=email]', 'new@example.com'); await v.p.click('#call-app button[type=submit]');
      await v.p.waitForSelector('#call-app input[autocomplete=one-time-code]');
      await v.p.fill('#call-app input[autocomplete=one-time-code]', '000000'); await v.p.click('#call-app button[type=submit]'); await v.p.waitForTimeout(700);
    };
    let v = await visit(browser, port, `${START}?plan=academy90`, { signedIn: false });
    await code(v, 403);
    check('sign-up', 'a wrong code: says so, keeps the order, and nothing is asked of Stripe', /did not work/.test(await text(v.p, '#call-app')) && (await seenOrder(v.p)).name === 'Mada Academy' && v.seen.checkouts.length === 0);
    await v.p.click('#call-app button:has-text("Send a new code")'); await v.p.waitForTimeout(300);
    check('sign-up', 'a new code can be sent without typing the email again', v.seen.otp === 2 && /sent a new code to new@example.com/.test(await text(v.p, '#call-app')), v.seen.otp);
    await v.done();
    v = await visit(browser, port, `${START}?plan=essential90`, { signedIn: false, pass: ONLY_ACADEMY });
    await code(v);
    check('sign-up', 'someone who turns out to have a pass is shown the upgrade, not sent to pay the full price', v.seen.checkouts.length === 0 && /Upgrade for \$40/.test(await text(v.p, '#call-app')), v.seen.checkouts);
    await v.done();
    v = await visit(browser, port, `${START}?plan=essential90`, { signedIn: false, fn: (fn, b) => fn === 'prep-access' && b.action === 'status' ? { status: 500, body: {} } : null });
    await code(v);
    check('sign-up', 'the account cannot be read after signing in: the order waits for a press, so nobody owed an upgrade is sent to the full price', v.seen.checkouts.length === 0 && await firstBuy(v.p).isEnabled(), v.seen.checkouts);
    await v.done();
    v = await visit(browser, port, `${START}?plan=academy90`, { signedIn: false, fn: (fn, b) => fn === 'prep-access' && b.action === 'checkout' ? { status: 502, body: {} } : null });
    await code(v);
    check('sign-up', 'the payment page does not open after signing in: nothing was charged, the order is there, and it can be pressed again', /not been charged/i.test(await text(v.p, '#call-app')) && (await seenOrder(v.p)).name === 'Mada Academy' && await firstBuy(v.p).isEnabled());
    await v.done();
  }

  // Someone who only wants to start an interview is never offered a product that has none.
  const x = await visit(browser, port, START, { fn: fn => fn === 'interview-start' ? { status: 402, body: { error: { code: 'payment_required', message: 'x' } } } : null });
  const names = await x.p.locator('.call-pay-plans .card h3').allInnerTexts();
  check('sign-up', 'without a plan in the link, only what includes interviews is offered', !names.includes('Mada Academy') && names.length === PASSES.filter(p => p.interviews > 0).length, names);
  await x.done();

  // Someone who has started an interview before, or who came when the day's places were gone, is told why there are prices. The server gives
  // one answer for both, so the words must fit both. Nobody is told it when the answer could not be read, or while there is no free interview.
  const WHY = /free interview is not available right now/i, why = async o => { const w = await visit(browser, port, START, o), t = await text(w.p, '.call-pay'), n = await w.p.locator('.call-pay-plans .card button').count(); await w.done(); return { t, n }; };
  for (const mobile of [false, true]) {
    const w = await why({ mobile, edit: FREE_ON });
    check('sign-up', `no free interview to start, on ${mobile ? 'a phone' : 'a computer'}: says why before the prices, and the passes can be bought`, WHY.test(w.t) && /only for your first interview with us/.test(w.t) && /limited each day/.test(w.t) && w.t.search(WHY) < w.t.indexOf('$') && w.n > 0, w);
  }
  const unread = await why({ edit: FREE_ON, fn: fn => fn === 'interview-checkout' ? { status: 500, body: {} } : null });
  check('sign-up', 'the server did not say whether there is a free interview: no reason is made up, and the passes are there', !WHY.test(unread.t) && unread.n > 0, unread);
  const off = await why({ edit: ['**' + START, h => h.replace(/ data-free(?=[ >])/, '')] });
  check('sign-up', 'while the free interview is switched off it is not mentioned, and the passes are there', !WHY.test(off.t) && off.n > 0, off);

  const m = await visit(browser, port, '/ai/account/', { signedIn: false });
  check('sign-up', 'My Mada gives someone without an account a way to create one', await m.p.locator('#account-app a[href*="case-practice/start"]').count() > 0);
  await m.done();

  const f = await visit(browser, port, START, { freeFirst: true });
  const ft = await text(f.p, '#call-app');
  check('sign-up', 'someone who chose no plan is offered the free interview', /Your free interview/.test(ft) && /No payment needed/.test(ft), ft);
  await f.done();
  // The free interview is one fixed case. The rest is locked, says it comes with a pass, and leads to the Essential Pass alone.
  for (const mobile of [false, true]) {
    const at = mobile ? 'phone' : 'desktop';
    const v = await visit(browser, port, START + '?case=rotaform-saudi', { freeFirst: true, mobile });
    const t = await text(v.p, '#call-app');
    check('free interview', `${at}: Tatiana, the private jet case and easier, nothing to pick`, /Tatiana/.test(t) && /The Private Jet Dilemma/.test(t) && /Easier/.test(t) && !/Random|Market sizing|case library/i.test(t)
      && await v.p.locator('#call-app button.pk-card, #call-app .dl-stop, #call-app .lib-tab').count() === 0, t);
    check('free interview', `${at}: says 12 and 15 minutes, never 25`, /12 minutes/.test(t) && /15 minutes/.test(t) && !/25 minutes/.test(t), t);
    check('free interview', `${at}: nothing scrolls sideways`, await v.p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    check('free interview', `${at}: five interviewers and two levels are locked`, await v.p.locator('.fr-lock').count() === 7);
    for (const who of ['Faisal', 'Harder']) {
      await v.p.locator('.fr-lock', { hasText: who }).click(); await v.p.waitForTimeout(300);
      check('free interview', `${at}: pressing ${who} offers the Essential Pass, and only that`, await v.p.locator('.um-plan').count() === 1 && /Essential Pass/.test(await text(v.p, '.um-plan')) && /every interviewer/.test(await text(v.p, '.um')));
      await v.p.locator('.um-later').click();
    }
    check('free interview', `${at}: starts only after consent`, await v.p.locator('#call-app button[type=submit]').isDisabled());
    check('free interview', `${at}: no script error`, v.seen.errors.length === 0, v.seen.errors);
    await v.done();
  }
  {
    // What the page asks the server for, with a microphone that works.
    const v = await visit(browser, port, START, { freeFirst: true, fn: fn => fn === 'interview-start' ? { status: 402, body: { error: { code: 'payment_required', message: 'x' } } } : null });
    await v.p.evaluate(() => { navigator.mediaDevices.getUserMedia = () => Promise.resolve({ getTracks: () => [] }); });
    await v.p.locator('#call-app input[type=checkbox]').check();
    await v.p.locator('#call-app button[type=submit]').click(); await v.p.waitForTimeout(500);
    const b = v.seen.bodies.find(x => x.interviewer) || {};
    check('free interview', 'asks for Tatiana, an investment case and easier', b.interviewer === 'victoria' && b.case_type === 'investment' && b.difficulty === 'easier' && !b.case_id && b.consent === true, b);
    await v.done();
    // From consent to the report, with a stand-in for the voice call.
    const report = { product: 'case', title: 'The Private Jet Dilemma', disclaimer: 'd', overall: 3, assessed: 3, total: 5, notices: [], strengths: ['s'], improvements: ['i'], practice_plan: [], next_practice_action: 'Redo the payback.',
      competencies: ['structuring', 'quantitative_skills', 'communication'].map(id => ({ id, label: id, score: 3, rationale: 'r', evidence: null, coaching: null })), milestones: [] };
    const j = await visit(browser, port, START, { freeFirst: true, fn: fn => fn === 'interview-start' ? { body: { session_id: 's1', token: 't', dynamic_variables: {}, max_seconds: 900, interviewer: 'victoria' } }
      : fn === 'interview-status' ? { body: { status: 'ready', report, depth: 'standard', difficulty: 'easier', study: [], debrief: null } } : null });
    await j.p.evaluate(() => {
      navigator.mediaDevices.getUserMedia = () => Promise.resolve({ getTracks: () => [] });
      window.MadaVoice = { Conversation: { startSession: o => { const c = { endSession: () => { o.onDisconnect(); return Promise.resolve(); }, setMicMuted() {}, getInputVolume: () => 0, getOutputVolume: () => 0, sendContextualUpdate() {} }; setTimeout(() => o.onConnect(), 50); return Promise.resolve(c); } } };
    });
    await j.p.locator('#call-app input[type=checkbox]').check();
    await j.p.locator('#call-app button[type=submit]').click(); await j.p.waitForTimeout(1500);
    const ct = await text(j.p, '#call-app');
    check('free interview', 'the call is with Tatiana and ends by 15 minutes', /Tatiana/.test(ct) && /1[45]:\d\d/.test(ct) && !/25:00/.test(ct), ct);
    await j.p.locator('.call-btn-end').click();
    await j.p.waitForSelector('.rp', { timeout: 15000 }).catch(() => {});
    check('free interview', 'the report shows the improvement plan as included in Pro', await j.p.locator('.rp-pro').count() === 1 && /Included in Pro/i.test(await text(j.p, '.rp-pro')), await text(j.p, '#call-app'));
    await j.p.waitForSelector('.um-plan', { timeout: 8000 }).catch(() => {});
    check('free interview', 'then the Essential Pass is suggested, and only that', await j.p.locator('.um-plan').count() === 1 && /Essential Pass/.test(await text(j.p, '.um-plan')));
    check('free interview', 'no script error from start to report', j.seen.errors.length === 0, j.seen.errors);
    if (process.env.SHOT) { await j.p.locator('.um-later').click(); await j.p.locator('.rp-pro').scrollIntoViewIfNeeded(); await j.p.screenshot({ path: process.env.SHOT }); }
    await j.done();
    // Someone with a pass still chooses everything.
    const paid = await visit(browser, port, START, { pass: RUNNING });
    const pt = await text(paid.p, '#call-app');
    check('free interview', 'someone with a pass still chooses the interviewer, the case and the level', /Choose your interviewer/.test(pt) && /Choose a case type/.test(pt) && /Choose a difficulty/.test(pt) && await paid.p.locator('.fr-lock').count() === 0 && /25 minutes/.test(pt), pt);
    await paid.done();
  }

  const h = await visit(browser, port, `${START}?plan=complete90`, { pass: RUNNING });
  check('upgrade', 'someone with a running pass is told so before paying again', /already have an active plan/i.test(await text(h.p, '#call-app')) && await firstBuy(h.p).isVisible());
  await h.done();
}

// ---- The way into the free interview: what the page says first, and that nobody starts a call, or meets an error, they cannot see
async function freeDoor(browser, port) {
  const h1 = v => text(v.p, '#cs-title'), FREE = /first interview is free/i;
  // Wholly inside the window, under the sticky menu, and really drawn.
  const onScreen = (p, sel) => p.evaluate(s => [...document.querySelectorAll(s)].some(n => { const r = n.getBoundingClientRect(); return r.height > 0 && r.top >= 60 && r.bottom <= innerHeight + 1; }), sel);
  const SUPPORT = 'main a[href^="mailto:"]';

  let v = await visit(browser, port, START, { signedIn: false });
  check('free door', 'someone new is told the first interview is free, with an AI interviewer, and that places are limited', FREE.test(await h1(v)) && /AI interviewer/.test(await text(v.p, '#cs-lede')) && /limited each day/.test(await text(v.p, '#cs-lede')), await text(v.p, '.subhero'));
  await v.p.fill('#call-app input[type=email]', 'new@example.com'); await v.p.click('#call-app button[type=submit]');
  await v.p.waitForSelector('#call-app input[autocomplete=one-time-code]');
  await v.p.fill('#call-app input[autocomplete=one-time-code]', '123456'); await v.p.click('#call-app button[type=submit]'); await v.p.waitForTimeout(900);
  check('free door', 'once signed in the usual heading is back', !FREE.test(await h1(v)) && !!await h1(v), await h1(v));
  check('free door', 'no script error', v.seen.errors.length === 0, v.seen.errors);
  await v.done();
  for (const [who, query, signedIn] of [['someone buying a pass', '?plan=pro90', false], ['someone back from paying', '?paid=1', false], ['someone sent to a case', '?case=rotaform-saudi', false], ['someone signed in', '', true]]) {
    // Without the page's own script as well: that is what shows while it loads, and the wrong words must not flash by either.
    for (const block of [undefined, '**/js/call.js*']) {
      v = await visit(browser, port, START + query, { signedIn, block });
      check('free door', `${who} is not told the first interview is free${block ? ', not even while the page loads' : ''}`, !FREE.test(await h1(v)) && !!await h1(v), await h1(v));
      await v.done();
    }
  }

  // On a phone, pressed where a thumb finds it: Start near the bottom of the screen, a long way down the page.
  const start = async v => {
    await v.p.locator('#call-app input[type=checkbox]').check();
    const at = await v.p.evaluate(() => { const b = document.querySelector('#call-app button[type=submit]'); scrollTo({ top: b.getBoundingClientRect().bottom + scrollY - innerHeight + 30, behavior: 'instant' }); const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, down: scrollY }; });
    await v.p.touchscreen.tap(at.x, at.y);
    return at;
  };
  v = await visit(browser, port, START, { freeFirst: true, mobile: true, fn: fn => fn === 'interview-start' ? { body: { session_id: 's1', token: 't', dynamic_variables: {}, max_seconds: 900, interviewer: 'victoria' } } : null });
  await v.p.evaluate(() => {
    navigator.mediaDevices.getUserMedia = () => Promise.resolve({ getTracks: () => [] });
    window.MadaVoice = { Conversation: { startSession: o => { setTimeout(() => o.onConnect(), 50); return Promise.resolve({ endSession: () => Promise.resolve(), setMicMuted() {}, getInputVolume: () => 0, getOutputVolume: () => 0, sendContextualUpdate() {} }); } } };
  });
  let at = await start(v); await v.p.waitForTimeout(1200);
  check('free door', 'during the call the page holds only the call: no page header, help cards or footer', await v.p.evaluate(() => !!document.querySelector('.call-stage') && ['.subhero', '.m-info', '.site-footer'].every(s => !document.querySelector(s).offsetHeight)));
  check('free door', 'on a phone, the interviewer, the time and End call are on the screen after Start', at.down > 300 && await onScreen(v.p, '.call-name') && await onScreen(v.p, '.call-clock') && await onScreen(v.p, '.call-btn-end'), { at, now: await v.p.evaluate(() => scrollY) });
  await v.done();

  v = await visit(browser, port, START, { freeFirst: true, mobile: true });
  await v.p.evaluate(() => { navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('no', 'NotAllowedError')); });
  at = await start(v); await v.p.waitForTimeout(700);
  check('free door', 'on a phone, a blocked microphone is explained on the screen, with Try again', at.down > 300 && /Microphone access is blocked/.test(await text(v.p, '#call-app')) && await onScreen(v.p, '#call-app h2') && await onScreen(v.p, '#call-app .btn-primary'), { at, now: await v.p.evaluate(() => scrollY) });
  check('free door', 'and support is on the same screen', await onScreen(v.p, SUPPORT));
  await v.done();

  // Just back from Stripe, and the account cannot be read: someone who may have paid must see whom to write to.
  for (const mobile of [false, true]) {
    const on = mobile ? 'a phone' : 'a computer';
    v = await visit(browser, port, START + '?paid=1', { mobile, fn: fn => fn === 'interview-checkout' ? 'drop' : null });
    check('free door', `back from paying on ${on}, the account cannot be opened: support is on the screen`, /could not open your account/i.test(await text(v.p, '#call-app')) && await onScreen(v.p, SUPPORT), await text(v.p, '#call-app'));
    await v.done();
    v = await visit(browser, port, START + '?paid=1', { mobile });
    check('free door', `back from paying on ${on}, while the payment is confirmed: support is on the screen`, /Confirming your payment/i.test(await text(v.p, '#call-app')) && await onScreen(v.p, SUPPORT), await text(v.p, '#call-app'));
    await v.done();
  }

  // The closing block: the sun never sits on a button or on words.
  for (const url of ['/', '/ai/', '/academy/', '/expert/', '/how-it-works/', '/resources/']) {
    v = await visit(browser, port, url);
    const hit = [];
    for (const width of [390, 681, 700, 768, 820, 900, 901, 1024]) {
      await v.p.setViewportSize({ width, height: 900 }); await v.p.waitForTimeout(60);
      if (await v.p.evaluate(() => { const b = document.querySelector('.cta-band'), s = b.querySelector('.sun').getBoundingClientRect();
        return [...b.querySelectorAll('h2,p,.btn-row>*')].some(n => { const r = n.getBoundingClientRect(); return r.right > s.left && r.left < s.right && r.bottom > s.top && r.top < s.bottom; }); })) hit.push(width);
    }
    check('free door', `${url}: the sun in the closing block covers nothing, from a phone to a small laptop`, !hit.length, hit);
    await v.done();
  }
}

// ---- Coming back from Stripe
async function returns(browser, port) {
  let v = await visit(browser, port, '/pricing/?canceled=1', {});
  check('cancelled', 'a cancelled pass checkout says nothing was charged, and the plans are there', /not been charged/i.test(await text(v.p, '.plan-cancel')) && await v.p.locator('[data-plan-cta]').count() >= PASSES.length);
  await v.done();
  v = await visit(browser, port, `${START}?plan=academy90`, {});
  await firstBuy(v.p).click(); await atStripe(v);
  await v.p.goto(`${LIVE || 'http://127.0.0.1:' + port}/pricing/?canceled=1`); await v.p.waitForTimeout(300);
  check('cancelled', 'and offers the way back to the product they were buying', /Go back to Mada Academy, \$59/.test(await text(v.p, '.plan-cancel')) && await v.p.locator(`.plan-cancel a[href$="?plan=academy90"]`).count() === 1, await text(v.p, '.plan-cancel'));
  await v.done();
  for (const [pass, name, go] of [[ONLY_ACADEMY, 'Mada Academy', '/ai/learn/'], [ESSENTIAL, 'Essential Pass', '/ai/case-practice/start/']]) {
    v = await visit(browser, port, '/ai/account/?pass=1', { pass });
    const t = await text(v.p, '.mm-paid'), href = await v.p.locator('.mm-paid a.btn-primary').getAttribute('href').catch(() => '');
    check('paid', `${name}: says the payment arrived, that it is open, until when, and leads into it`, t.includes('Payment received') && t.includes(name + ' is open') && /2027/.test(t) && new URL(href, 'https://x/ai/account/').pathname === go, { t, href });
    await v.done();
  }
  v = await visit(browser, port, '/ai/account/?canceled=1', { pass: RUNNING });
  check('cancelled', 'a cancelled add-on checkout says nothing was charged', /not been charged/i.test(await text(v.p, '#account-app')));
  await v.done();
  v = await visit(browser, port, '/ai/account/?pass=1', { pass: RUNNING, passAfter: 2, wait: 1000 });
  check('paid', 'while the payment is confirmed the page says so', /Confirming your payment/i.test(await text(v.p, '#account-app')));
  await v.p.waitForSelector('.mm-plan', { timeout: 15000 }).catch(() => {});
  check('paid', 'then the pass appears with its interviews, without a refresh', /37 left of 40/.test(await text(v.p, '.mm-plan')) && /Pro Pass is open/.test(await text(v.p, '.mm-paid')), await text(v.p, '#account-app'));
  await v.done();
  v = await visit(browser, port, '/ai/account/?pass=1', { signedIn: false });
  check('paid', 'a buyer who comes back signed out is told the payment was received', /Payment received/i.test(await text(v.p, '#account-app')));
  await v.done();
  v = await visit(browser, port, '/ai/account/?pass=1', {});
  await v.p.waitForFunction(() => /still being confirmed/.test(document.getElementById('account-app').innerText), null, { timeout: 45000 }).catch(() => {});
  check('paid', 'if the pass never arrives the buyer is told what to do', /still being confirmed/.test(await text(v.p, '#account-app')) && /hello@mada-coaching.com/.test(await text(v.p, '#account-app')));
  check('paid', 'and the team is told', v.seen.reports.includes('pass_not_arrived'), v.seen.reports);
  await v.done();
  v = await visit(browser, port, '/ai/account/?addon=interviews5', { pass: RUNNING, wait: 5500 });
  check('paid', 'an add-on buyer sees the payment was received', /Payment received/i.test(await text(v.p, '#account-app')) && await v.p.locator('.mm-plan').count() === 1);
  await v.done();
}

// ---- Add-ons from My Mada, and none offered without a pass
async function addons(browser, port) {
  for (const a of ADDONS) {
    const v = await visit(browser, port, '/ai/account/', { pass: RUNNING });
    await v.p.click('.mm-addons summary');
    const b = v.p.locator('.mm-addon button', { hasText: 'Add for $' + a.price_usd }).nth(0);
    const there = await b.count() > 0;
    if (there) { await b.click(); await atStripe(v); }
    check('add-on', `${a.id}: offered at $${a.price_usd} and goes to Stripe for ${a.id}`, there && v.seen.checkouts.join() === a.id && !!v.seen.stripe, v.seen);
    await v.done();
  }
  const n = await visit(browser, port, '/ai/account/', {});
  check('add-on', 'none is offered to someone without a pass', await n.p.locator('.mm-addon').count() === 0);
  await n.done();
}

// ---- The upgrade dialog (free report, locked lesson, second story, allowance used up)
async function dialog(browser, port) {
  const only = ids => ids.filter(id => PASSES.some(p => p.id === id));
  // What each moment offers must open the thing the person just asked for.
  const NEEDS = { academy_lesson: 'academy', academy_from_report: 'academy', second_story: 'stories', free_report: 'mocks', free_choice: 'mocks', pro_report: 'mocks' };
  const WANT = { academy_lesson: only(['academy90', 'essential90', 'pro90']), academy_from_report: only(['academy90', 'essential90', 'pro90']), second_story: only(['essential90', 'pro90', 'complete90']), free_report: only(['essential90']), free_choice: only(['essential90']), pro_report: only(['pro90', 'complete90']) };
  for (const [context, ids] of Object.entries(WANT)) {
    check('dialog', `${context}: everything offered opens it`, ids.every(id => PASSES.find(p => p.id === id).opens.includes(NEEDS[context])));
    for (const id of ids) {
      const v = await visit(browser, port, '/ai/account/', {});
      await v.p.evaluate(c => window.MadaUpgrade.open({ context: c }), context);
      const n = await v.p.locator('.um-plan button').count();
      await v.p.locator('.um-plan button').nth(ids.indexOf(id)).click(); await atStripe(v);
      check('dialog', `${context}: ${id} goes to Stripe for ${id}`, n === ids.length && v.seen.checkouts.join() === id && !!v.seen.stripe, v.seen);
      await v.done();
    }
  }
  // My Mada says what each buyer has, and offers the next step up, not what they already hold.
  for (const [name, pass, has, not] of [
    ['Academy alone', ONLY_ACADEMY, ['Mada Academy', 'Not included', 'Upgrade for $40', 'Upgrade for $490', 'Continue learning'], ['Start an interview', 'AI mock interviews', '5 AI mock interviews', 'Pro Pass']],
    ['Essential', ESSENTIAL, ['Essential Pass', 'Upgrade for $450', 'Your access still ends on', 'Start an interview', 'Continue learning'], ['Upgrade for $40\n', 'Pro Pass']],
    ['Essential from a free code', FREE_CODE, ['Essential Pass', 'See larger passes'], ['Upgrade for']],
    ['Pro', RUNNING, ['Pro Pass', 'Start an interview', 'Continue learning'], ['See larger passes', 'Upgrade for']],
  ]) {
    const v = await visit(browser, port, '/ai/account/', { pass });
    const t = await v.p.evaluate(() => { const d = document.querySelector('.mm-addons'); if (d) d.open = true; return document.querySelector('.mm-plan').innerText; });
    check('dashboard', `${name}: what is open and the next step up`, has.every(x => t.includes(x)) && !not.some(x => t.includes(x)), t);
    check('dashboard', `${name}: no script error`, v.seen.errors.length === 0, v.seen.errors);
    await v.done();
  }
  // Moving up: the difference is what is shown, what is asked for and what goes to Stripe, from all three places.
  const bodies = v => v.seen.bodies.filter(b => b.action === 'checkout');
  {
    let v = await visit(browser, port, '/ai/account/', { pass: ONLY_ACADEMY });
    await v.p.locator('.mm-up button', { hasText: 'Upgrade for $40' }).first().click(); await atStripe(v);
    check('upgrade', 'My Mada: Academy to Essential asks for the upgrade and goes to Stripe', bodies(v).length === 1 && bodies(v)[0].plan === 'essential90' && bodies(v)[0].upgrade === true && !!v.seen.stripe, bodies(v));
    await v.done();
    v = await visit(browser, port, `${START}?plan=essential90`, { pass: ONLY_ACADEMY });
    const t = (await seenOrder(v.p)).text;
    check('upgrade', 'checkout: shows $40 instead of $99, and the end date', /\$40/.test(t) && /instead of \$99/.test(t) && /still ends on/.test(t), t);
    await firstBuy(v.p).click(); await atStripe(v);
    check('upgrade', 'checkout: and asks for the upgrade', bodies(v).length === 1 && bodies(v)[0].upgrade === true && !!v.seen.stripe, bodies(v));
    await v.done();
    v = await visit(browser, port, `${START}?plan=essential90`, { pass: ONLY_ACADEMY });
    await v.p.locator('.co-pay button.um-link').click(); await atStripe(v);
    check('upgrade', 'checkout: buying it new at the full price is still possible', bodies(v).length === 1 && !bodies(v)[0].upgrade && !!v.seen.stripe, bodies(v));
    await v.done();
    v = await visit(browser, port, `${START}?plan=complete90`, { pass: Object.assign({}, RUNNING, { upgrades: UPS(['complete90', 35000]) }) });
    const fromPro = await text(v.p, '#call-app');
    await v.p.locator('[data-pay]').click(); await atStripe(v);
    check('upgrade', 'checkout: Pro to Complete shows $350 instead of $549 and asks for the upgrade', /Upgrade for \$350/.test(fromPro) && /instead of \$549/.test(fromPro) && bodies(v).length === 1 && bodies(v)[0].plan === 'complete90' && bodies(v)[0].upgrade === true && !!v.seen.stripe, { fromPro, b: bodies(v) });
    await v.done();
    v = await visit(browser, port, '/ai/account/', { pass: ESSENTIAL });
    await v.p.evaluate(() => window.MadaUpgrade.open({ context: 'pro_report' }));
    await v.p.waitForTimeout(400);
    const rows = await v.p.locator('.um-plan').allInnerTexts();
    check('upgrade', 'a standard report offers Complete at the difference, and nothing they already have', rows.length === only(['pro90', 'complete90']).length && /\$450/.test(rows.join()) && !/Essential|Mada Academy\n/.test(rows.map(r => r.split('\n')[0]).join()), rows);
    await v.p.locator('.um-plan button').last().click(); await atStripe(v);
    check('upgrade', 'and asks for the upgrade', bodies(v).length === 1 && bodies(v)[0].plan === 'complete90' && bodies(v)[0].upgrade === true && !!v.seen.stripe, bodies(v));
    await v.done();
  }
  for (const [kind, want] of [['interviews', 'interviews5'], ['nour', 'hour']]) {
    const v = await visit(browser, port, '/ai/account/', { pass: RUNNING });
    await v.p.evaluate(k => window.MadaUpgrade.open({ context: 'allowance', kind: k }), kind);
    await v.p.waitForSelector('.um-plan button');
    await v.p.locator('.um-plan button').first().click(); await atStripe(v);
    check('dialog', `${kind} used up: the first top-up goes to Stripe for ${want}`, v.seen.checkouts.join() === want && !!v.seen.stripe, v.seen);
    await v.done();
  }
}

// ---- Things going wrong: a message that says nothing was charged, a button that works again, and the team is told
async function failures(browser, port) {
  const cases = {
    'Stripe refuses (502)': () => ({ status: 502, body: { error: { code: 'payment_unavailable', message: 'x' } } }),
    'payments not configured (503)': () => ({ status: 503, body: { error: { code: 'not_configured', message: 'x' } } }),
    'an answer without a link': () => ({ body: {} }),
    'the connection drops': () => 'drop',
  };
  for (const [name, how] of Object.entries(cases)) {
    const v = await visit(browser, port, `${START}?plan=complete90`, { fn: (fn, b) => fn === 'prep-access' && b.action === 'checkout' ? how() : null });
    await firstBuy(v.p).click(); await v.p.waitForTimeout(500);
    check('failure', `${name}: the buyer is told nothing was charged and can press again`, /not been charged/i.test(await text(v.p, '.call-pay')) && await firstBuy(v.p).isEnabled(), await text(v.p, '.call-pay'));
    check('failure', `${name}: the team is told`, v.seen.reports.includes('checkout_failed'), v.seen.reports);
    await v.done();
  }
  let v = await visit(browser, port, `${START}?plan=complete90`, { fn: fn => fn === 'interview-checkout' ? 'drop' : null });
  check('failure', 'the account check fails: a message and Try again', /not been charged/i.test(await text(v.p, '#call-app')) && await v.p.locator('#call-app button', { hasText: 'Try again' }).count() === 1, await text(v.p, '#call-app'));
  await v.done();
  // The same failure on the way back from Stripe. This person may just have paid: "not charged" could be false, and could make them pay twice.
  const back = await visit(browser, port, START + '?paid=1', { fn: fn => fn === 'interview-checkout' ? 'drop' : null }), told = await text(back.p, '#call-app');
  check('failure', 'back from paying, the account check fails: never says nothing was charged, says not to pay again and whom to write to', !/not been charged/i.test(told) && /cannot confirm your payment yet/i.test(told) && /do not pay again/i.test(told) && /hello@mada-coaching\.com/.test(told) && await back.p.locator('#call-app button', { hasText: 'Try again' }).count() === 1, told);
  await back.done();
  // What each way back from Stripe shows. Opened side by side, because the pages themselves wait up to half a minute for a payment to arrive.
  // Passes and add-ons come back to My Mada; ?paid=1 is the way back from a single interview.
  const ACCOUNT = '/ai/account/', noPass = { fn: fn => fn === 'prep-access' ? 'drop' : null }, noScript = { block: '**/js/my-mada.js*', wait: 7500 };
  const says = async (url, o) => { const w = await visit(browser, port, url, o), t = await text(w.p, '[id$="-app"]'); await w.done(); return t; };
  const [late, passUnread, addonUnread, passBlank, addonBlank, plainBlank] = await Promise.all([
    says(START + '?paid=1', { edit: FREE_ON, wait: 34000 }), says(ACCOUNT + '?pass=1', Object.assign({ wait: 24000 }, noPass)), says(ACCOUNT + '?addon=hour', Object.assign({ wait: 8000 }, noPass)),
    says(ACCOUNT + '?pass=1', noScript), says(ACCOUNT + '?addon=hour', noScript), says(ACCOUNT, noScript)]);
  const honest = t => !/not been charged/i.test(t) && /cannot confirm your payment/i.test(t) && /do not pay again/i.test(t);
  check('failure', 'back from paying, the payment does not arrive: says so, and nothing about a free interview', /not received your payment yet/i.test(late) && !/free interview/i.test(late), late);
  check('failure', 'back to My Mada with a pass, and it cannot be read: says not to pay again and whom to write to', honest(passUnread) && /hello@mada-coaching\.com/.test(passUnread), passUnread);
  check('failure', 'back to My Mada with an add-on, and the pass cannot be read: says the payment arrived and whom to write to', /Payment received/.test(addonUnread) && /hello@mada-coaching\.com/.test(addonUnread) && !/not been charged|cannot confirm/i.test(addonUnread), addonUnread);
  check('failure', 'back to My Mada with a pass, and the page does not load: never says nothing was charged', honest(passBlank), passBlank);
  check('failure', 'back to My Mada with an add-on, and the page does not load: never says nothing was charged', honest(addonBlank), addonBlank);
  check('failure', 'My Mada does not load for someone who has not just paid: still told nothing was charged', /not been charged/i.test(plainBlank), plainBlank);
  v = await visit(browser, port, `${START}?plan=complete90`, { refreshFails: true, fn: (fn, b) => fn === 'prep-access' && b.action === 'checkout' ? { status: 401, body: {} } : null });
  await firstBuy(v.p).click(); await v.p.waitForTimeout(700);
  check('failure', 'the sign-in has expired: the sign-in form comes back', await v.p.locator('#call-app input[type=email]').count() === 1, await text(v.p, '#call-app'));
  await v.done();
  v = await visit(browser, port, `${START}?plan=complete90`, { block: '**/elevenlabs-client.js*' });
  check('failure', 'the voice library is blocked: passes can still be bought', await firstBuy(v.p).isVisible().catch(() => false), await text(v.p, '#call-app'));
  await v.done();
  v = await visit(browser, port, `${START}?plan=complete90`, { block: '**/pricing-data.js*' });
  check('failure', 'the price list does not load: a message and Try again', /could not load the plans/i.test(await text(v.p, '#call-app')), await text(v.p, '#call-app'));
  await v.done();
}

// ---- No signed-in page may end up blank, whatever fails
async function neverBlank(browser, port) {
  // The buy buttons removed on purpose: the safety net must catch it even if every other test were gone.
  let v = await visit(browser, port, `${START}?plan=complete90`, { edit: ['**/js/call.js*', s => s.replace('wrapEl.appendChild(grid);', '').replace('box.appendChild(b);', '')], wait: 2600 });
  check('safety net', 'a checkout page with no buttons: the visitor gets a message and Try again, and the team is told',
    /did not load properly/i.test(await text(v.p, '#call-app')) && v.seen.reports.includes('checkout_empty'), { text: await text(v.p, '#call-app'), reports: v.seen.reports });
  await v.done();
  v = await visit(browser, port, `${START}?plan=complete90`, { block: '**/js/call.js*', wait: 7000 });
  check('safety net', 'the page script does not load: a message and Try again', /did not load properly/i.test(await text(v.p, '#call-app')), await text(v.p, '#call-app'));
  await v.done();

  // ---- Complete: asking for an expert session sends what a coach needs to agree a time
  {
    const sent = [];
    const v = await visit(browser, port, '/ai/account/', { pass: Object.assign({}, RUNNING, { coach: { total: 2, taken: 0, left: 2, nextExpiry: END } }), wait: 1500,
      fn: (fn, b) => { if (b.action === 'coach_request') { sent.push(b.note); return { body: { id: 'x', status: 'requested' } }; } } });
    await v.p.getByRole('button', { name: 'Request a coaching session' }).click();
    check('expert session', 'nothing is sent before the form is filled in', !sent.length, sent);
    const send = v.p.getByRole('button', { name: 'Send my request' });
    await v.p.getByLabel('When are you free').fill('   ');
    await send.click();
    check('expert session', 'and it asks when they are free', !sent.length && /Tell us when you are free/.test(await text(v.p, '.mm-coachblock')), sent);
    await v.p.getByLabel('What do you want to work on?').selectOption('CV and applications');
    await v.p.getByLabel('When are you free').fill('Monday after 6 pm,\nSaturday morning');
    await v.p.getByLabel('Anything the coach should know?').fill('x'.repeat(120));
    await send.click();
    await v.p.waitForTimeout(400);
    check('expert session', 'one request with the topic, the times, the time zone and the note, within the server\'s limit',
      sent.length === 1 && sent[0].length <= 500 && /^Work on: CV and applications\. Free: Monday after 6 pm, Saturday morning \(.+ time\)\. Also: x{120}$/.test(sent[0]), sent);
    await v.p.setViewportSize({ width: 390, height: 844 });
    check('expert session', 'nothing scrolls sideways on a phone', await v.p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await v.done();
  }

  const pages = { '/ai/account/': 'My Mada', [START]: 'checkout', '/ai/learn/': 'Academy', '/ai/maths/': 'maths', '/ai/stories/': 'stories', '/ai/fit-interview/': 'fit interview', '/ai/reports/': 'reports' };
  for (const [url, name] of Object.entries(pages)) {
    for (const [state, o] of Object.entries({ 'signed out': { signedIn: false }, 'signed in': {}, 'every server call fails': { fn: () => ({ status: 500, body: {} }) }, 'the server cannot be reached': { fn: () => 'drop' } })) {
      const x = await visit(browser, port, url, Object.assign({ wait: 1800 }, o));
      const got = await x.p.evaluate(() => { const a = document.querySelector('[id$="-app"]'); return { len: a ? a.innerText.trim().length : -1, rescued: !!a.querySelector('[data-rescue]') }; });
      check('never blank', `${name}, ${state}: there is something to read, drawn by the page itself`, got.len > 10 && !got.rescued, got);
      await x.done();
    }
  }
  check('speed', 'every call to the server, on every page opened here, goes to the region of the database', !far.length, [...new Set(far)]);
}

server.listen(0, async () => {
  const browser = await engines[process.env.BROWSER || 'chromium'].launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
  try { await run(browser, server.address().port); }
  catch (e) { check('test', 'ran to the end', false, e.message); }
  await browser.close();
  server.close();
  const bad = rows.filter(r => !r.ok).length;
  if (process.env.CHECKOUT_REPORT) fs.writeFileSync(process.env.CHECKOUT_REPORT, JSON.stringify(rows, null, 1));
  console.log(bad ? `checkout: ${bad} of ${rows.length} failed` : `checkout: all ${rows.length} passed`);
  process.exit(bad ? 1 : 0);
});
