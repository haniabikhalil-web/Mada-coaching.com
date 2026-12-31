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
ESSENTIAL.upgrades = UPS(['complete90', 40000]);
const FREE_CODE = Object.assign({}, ESSENTIAL, { upgrades: [] });   // got Essential with a 100% code: nothing to take off
const ONLY_ACADEMY = Object.assign({}, RUNNING, { plan: 'academy90', planName: 'Mada Academy (90 days)', depth: 'standard', interviewsTotal: 0, interviewsUsed: 0, interviewsLeft: 0, minutesTotal: 60, minutesLeft: 60, minutesUsed: 0,
  passes: [{ plan: 'academy90', name: 'Mada Academy (90 days)', expiresAt: END }], open: Object.assign({}, ALL, { mocks: null, stories: null }),
  addons: RUNNING.addons.map(a => Object.assign({}, a, { available: !/^interviews/.test(a.id) })), upgrades: UPS(['essential90', 4000], ['complete90', 44000]) });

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
    const fn = r.request().url().split('/').pop();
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
const text = (p, sel) => p.evaluate(s => { const n = document.querySelector(s); return n ? n.innerText.trim() : ''; }, sel);
const START = '/ai/case-practice/start/';

async function run(browser, port) {
  // ---- Every pricing button on the site leads to a checkout page that can take the money
  const only = ids => ids.filter(id => PASSES.some(p => p.id === id));
  const SOLD = { '/pricing/': PASSES.map(p => p.id), '/ai/': only(['essential90', 'pro90', 'complete90']), '/academy/': only(['academy90', 'essential90', 'pro90']) };
  for (const from of Object.keys(SOLD)) {
    const v = await visit(browser, port, from);
    const got = await v.p.evaluate(() => [...document.querySelectorAll('[data-plan-cta]')].map(a => [a.dataset.planCta, new URL(a.href).pathname + new URL(a.href).search]));
    check('entry', `${from} has one buy button for each of ${SOLD[from].join(', ')}, each to the checkout page`,
      got.length === SOLD[from].length && SOLD[from].every(id => got.some(g => g[0] === id && g[1] === `${START}?plan=${id}`)), got);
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

  // Links to the passes sold before 31 Dec 2026 are still in emails and shared messages: each must open today's nearest pass.
  for (const [old, now] of [['pass30', 'essential90'], ['pass90', SOON.length ? 'essential90' : 'pro90'], ['coach90', 'complete90'], ['unlimited90', SOON.length ? 'essential90' : 'pro90']]) {
    const v = await visit(browser, port, `${START}?plan=${old}`);
    const i = 0;   // what was asked for is always the first card
    const cards = v.p.locator('.call-pay-plans .card');
    const chosen = await cards.count() > i && /Your choice/i.test(await cards.nth(i).innerText());
    if (chosen) { await cards.nth(i).locator('button').click(); await v.p.waitForTimeout(400); }
    check('old link', `?plan=${old} opens ${now}, and buys ${now}`, chosen && v.seen.checkouts.join() === now && !!v.seen.stripe, v.seen);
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
      const i = 0;   // the plan chosen is always the first card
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

  await newBuyer(browser, port);
  await returns(browser, port);
  await addons(browser, port);
  await dialog(browser, port);
  await failures(browser, port);
  await neverBlank(browser, port);
}

const firstBuy = p => p.locator('.call-pay-plans .card button').first();

// ---- Someone new: email, code, and the plan they chose is still waiting for them
async function newBuyer(browser, port) {
  const v = await visit(browser, port, `${START}?plan=essential90`, { signedIn: false, freeFirst: true });
  await v.p.fill('#call-app input[type=email]', 'new@example.com');
  await v.p.click('#call-app button[type=submit]');
  await v.p.waitForSelector('#call-app input[autocomplete=one-time-code]');
  await v.p.fill('#call-app input[autocomplete=one-time-code]', '123456');
  await v.p.click('#call-app button[type=submit]');
  await v.p.waitForTimeout(600);
  check('sign-up', 'a new buyer signs up and lands on the plan they chose, not on the free interview', /Your choice/i.test(await text(v.p, '.call-pay-plans .card')), await text(v.p, '#call-app'));
  await firstBuy(v.p).click(); await v.p.waitForTimeout(400);
  check('sign-up', 'and can go on to Stripe', v.seen.checkouts.join() === 'essential90' && !!v.seen.stripe, v.seen);
  await v.done();

  // Someone who only wants to start an interview is never offered a product that has none.
  const x = await visit(browser, port, START, { fn: fn => fn === 'interview-start' ? { status: 402, body: { error: { code: 'payment_required', message: 'x' } } } : null });
  const names = await x.p.locator('.call-pay-plans .card h3').allInnerTexts();
  check('sign-up', 'without a plan in the link, only what includes interviews is offered', !names.includes('Mada Academy') && names.length === PASSES.filter(p => p.interviews > 0).length, names);
  await x.done();

  const m = await visit(browser, port, '/ai/account/', { signedIn: false });
  check('sign-up', 'My Mada gives someone without an account a way to create one', await m.p.locator('#account-app a[href*="case-practice/start"]').count() > 0);
  await m.done();

  const f = await visit(browser, port, START, { freeFirst: true });
  check('sign-up', 'someone who chose no plan is offered the free interview', /first AI interview is free/i.test(await text(f.p, '#call-app')));
  await f.done();

  const h = await visit(browser, port, `${START}?plan=complete90`, { pass: RUNNING });
  check('upgrade', 'someone with a running pass is told so before paying again', /already have an active plan/i.test(await text(h.p, '#call-app')) && await firstBuy(h.p).isVisible());
  await h.done();
}

// ---- Coming back from Stripe
async function returns(browser, port) {
  let v = await visit(browser, port, '/pricing/?canceled=1', {});
  check('cancelled', 'a cancelled pass checkout says nothing was charged, and the plans are there', /not been charged/i.test(await text(v.p, '.plan-cancel')) && await v.p.locator('[data-plan-cta]').count() >= PASSES.length);
  await v.done();
  v = await visit(browser, port, '/ai/account/?canceled=1', { pass: RUNNING });
  check('cancelled', 'a cancelled add-on checkout says nothing was charged', /not been charged/i.test(await text(v.p, '#account-app')));
  await v.done();
  v = await visit(browser, port, '/ai/account/?pass=1', { pass: RUNNING, passAfter: 2, wait: 1000 });
  check('paid', 'while the payment is confirmed the page says so', /Confirming your payment/i.test(await text(v.p, '#account-app')));
  await v.p.waitForSelector('.mm-plan', { timeout: 15000 }).catch(() => {});
  check('paid', 'then the pass appears with its interviews, without a refresh', /37 left of 40/.test(await text(v.p, '.mm-plan')) && /Your access is open/.test(await text(v.p, '#account-app')), await text(v.p, '#account-app'));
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
    if (there) { await b.click(); await v.p.waitForTimeout(400); }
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
  const NEEDS = { academy_lesson: 'academy', academy_from_report: 'academy', second_story: 'stories', free_report: 'mocks', pro_report: 'mocks' };
  const WANT = { academy_lesson: only(['academy90', 'essential90', 'pro90']), academy_from_report: only(['academy90', 'essential90', 'pro90']), second_story: only(['essential90', 'pro90', 'complete90']), free_report: only(['essential90', 'pro90', 'complete90']), pro_report: only(['pro90', 'complete90']) };
  for (const [context, ids] of Object.entries(WANT)) {
    check('dialog', `${context}: everything offered opens it`, ids.every(id => PASSES.find(p => p.id === id).opens.includes(NEEDS[context])));
    for (const id of ids) {
      const v = await visit(browser, port, '/ai/account/', {});
      await v.p.evaluate(c => window.MadaUpgrade.open({ context: c }), context);
      const n = await v.p.locator('.um-plan button').count();
      await v.p.locator('.um-plan button').nth(ids.indexOf(id)).click(); await v.p.waitForTimeout(400);
      check('dialog', `${context}: ${id} goes to Stripe for ${id}`, n === ids.length && v.seen.checkouts.join() === id && !!v.seen.stripe, v.seen);
      await v.done();
    }
  }
  // My Mada says what each buyer has, and offers the next step up, not what they already hold.
  for (const [name, pass, has, not] of [
    ['Academy alone', ONLY_ACADEMY, ['Mada Academy', 'Not included', 'Upgrade for $40', 'Upgrade for $440', 'Continue learning'], ['Start an interview', 'AI mock interviews', '5 AI mock interviews', 'Pro Pass']],
    ['Essential', ESSENTIAL, ['Essential Pass', 'Upgrade for $400', 'Your access still ends on', 'Start an interview', 'Continue learning'], ['Upgrade for $40\n', 'Pro Pass']],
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
    await v.p.locator('.mm-up button', { hasText: 'Upgrade for $40' }).first().click(); await v.p.waitForTimeout(400);
    check('upgrade', 'My Mada: Academy to Essential asks for the upgrade and goes to Stripe', bodies(v).length === 1 && bodies(v)[0].plan === 'essential90' && bodies(v)[0].upgrade === true && !!v.seen.stripe, bodies(v));
    await v.done();
    v = await visit(browser, port, `${START}?plan=essential90`, { pass: ONLY_ACADEMY });
    const card = v.p.locator('.call-pay-plans .card').first(), t = await card.innerText();
    check('upgrade', 'checkout: shows $40 instead of $99, and the end date', /\$40/.test(t) && /instead of \$99/.test(t) && /still ends on/.test(t), t);
    await card.locator('button.btn').click(); await v.p.waitForTimeout(400);
    check('upgrade', 'checkout: and asks for the upgrade', bodies(v).length === 1 && bodies(v)[0].upgrade === true && !!v.seen.stripe, bodies(v));
    await v.done();
    v = await visit(browser, port, `${START}?plan=essential90`, { pass: ONLY_ACADEMY });
    await v.p.locator('.call-pay-plans .card').first().locator('button.um-link').click(); await v.p.waitForTimeout(400);
    check('upgrade', 'checkout: buying it new at the full price is still possible', bodies(v).length === 1 && !bodies(v)[0].upgrade && !!v.seen.stripe, bodies(v));
    await v.done();
    v = await visit(browser, port, '/ai/account/', { pass: ESSENTIAL });
    await v.p.evaluate(() => window.MadaUpgrade.open({ context: 'pro_report' }));
    await v.p.waitForTimeout(400);
    const rows = await v.p.locator('.um-plan').allInnerTexts();
    check('upgrade', 'a standard report offers Complete at the difference, and nothing they already have', rows.length === only(['pro90', 'complete90']).length && /\$400/.test(rows.join()) && !/Essential|Mada Academy\n/.test(rows.map(r => r.split('\n')[0]).join()), rows);
    await v.p.locator('.um-plan button').last().click(); await v.p.waitForTimeout(400);
    check('upgrade', 'and asks for the upgrade', bodies(v).length === 1 && bodies(v)[0].plan === 'complete90' && bodies(v)[0].upgrade === true && !!v.seen.stripe, bodies(v));
    await v.done();
  }
  for (const [kind, want] of [['interviews', 'interviews5'], ['nour', 'hour']]) {
    const v = await visit(browser, port, '/ai/account/', { pass: RUNNING });
    await v.p.evaluate(k => window.MadaUpgrade.open({ context: 'allowance', kind: k }), kind);
    await v.p.waitForSelector('.um-plan button');
    await v.p.locator('.um-plan button').first().click(); await v.p.waitForTimeout(400);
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
  let v = await visit(browser, port, `${START}?plan=complete90`, { edit: ['**/js/call.js*', s => s.replace('wrapEl.appendChild(grid);', '')], wait: 2600 });
  check('safety net', 'a checkout page with no buttons: the visitor gets a message and Try again, and the team is told',
    /did not load properly/i.test(await text(v.p, '#call-app')) && v.seen.reports.includes('checkout_empty'), { text: await text(v.p, '#call-app'), reports: v.seen.reports });
  await v.done();
  v = await visit(browser, port, `${START}?plan=complete90`, { block: '**/js/call.js*', wait: 7000 });
  check('safety net', 'the page script does not load: a message and Try again', /did not load properly/i.test(await text(v.p, '#call-app')), await text(v.p, '#call-app'));
  await v.done();

  const pages = { '/ai/account/': 'My Mada', [START]: 'checkout', '/ai/learn/': 'Academy', '/ai/maths/': 'maths', '/ai/stories/': 'stories', '/ai/fit-interview/': 'fit interview', '/ai/reports/': 'reports' };
  for (const [url, name] of Object.entries(pages)) {
    for (const [state, o] of Object.entries({ 'signed out': { signedIn: false }, 'signed in': {}, 'every server call fails': { fn: () => ({ status: 500, body: {} }) }, 'the server cannot be reached': { fn: () => 'drop' } })) {
      const x = await visit(browser, port, url, Object.assign({ wait: 1800 }, o));
      const got = await x.p.evaluate(() => { const a = document.querySelector('[id$="-app"]'); return { len: a ? a.innerText.trim().length : -1, rescued: !!a.querySelector('[data-rescue]') }; });
      check('never blank', `${name}, ${state}: there is something to read, drawn by the page itself`, got.len > 10 && !got.rescued, got);
      await x.done();
    }
  }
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
