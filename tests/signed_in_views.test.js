// The signed-in pages must stay usable when the server's answer is not the shape they expect.
//
// Each of these pages clears the screen and then builds into it, so anything that throws halfway used to leave a blank
// or half-built page with nothing to explain it. My reports also drew its list in one pass, so a single report it could
// not summarise cost the learner every other report.
//
// Run with the site built and this file's repo as the working directory:
//   node tests/signed_in_views.test.js
// Needs Playwright. If it is not installed the test says so and exits 0.

const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
// A real learn-state answer, captured from the deployed function, so the healthy case is checked against the shape the
// server actually sends rather than one written by hand.
const DASH = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'learn_dashboard.json'), 'utf8'));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
                '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.woff2': 'font/woff2' };

let chromium;
try { ({ chromium } = require('playwright')); }
catch (e) {
  try { ({ chromium } = require('/opt/npm-tools/node_modules/playwright')); }
  catch (e2) { console.log('signed_in_views: Playwright not installed, skipping'); process.exit(0); }
}

const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p.endsWith('/')) p += 'index.html';
  const file = path.join(ROOT, p);
  if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});

const fail = [];
function check(what, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${what}: ${JSON.stringify(got)}${ok ? '' : ' (wanted ' + JSON.stringify(want) + ')'}`);
  if (!ok) fail.push(what);
}

// ---------------------------------------------------------------- payloads
const report = (id, broken) => ({
  id: id, released_at: '2026-12-01T00:00:00Z', difficulty: 'standard',
  report: broken
    ? { title: 'Case interview report: Broken', overall: 'three', competencies: [] }   // a score that is not a number
    : { title: 'Case interview report: NorthStar', overall: 3.2,
        competencies: [{ id: 'structuring', label: 'Structuring', score: 3 }] },
});

async function page(browser, port, routes) {
  const p = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errors = [];
  p.on('pageerror', e => errors.push(e.message));
  await p.addInitScript(() => {
    const stub = { restore: () => Promise.resolve({ token: 't', email: 'a@example.com' }),
                   get: () => ({ token: 't', email: 'a@example.com' }),
                   clear: () => {}, save: () => {}, recover: () => Promise.resolve(false) };
    Object.defineProperty(window, 'MadaSession', { get: () => stub, set: () => {}, configurable: false });
  });
  // The catch-all goes first on purpose: the last matching route registered is the one that runs.
  await p.route('**/*', r => r.continue());
  for (const [pattern, handler] of routes) await p.route(pattern, handler);
  return { p, errors };
}
const json = (route, o) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(o) });

server.listen(0, async () => {
  const port = server.address().port;
  const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});

  // ---- My reports: one report it cannot summarise must not cost the others
  {
    const { p, errors } = await page(browser, port, [
      ['**/functions/v1/interview-report*', r => json(r, { reports: [report('a'), report('b', true), report('c')] })],
      ['**/functions/v1/interview-insights*', r => json(r, null)],
    ]);
    await p.goto(`http://127.0.0.1:${port}/ai/reports/`, { waitUntil: 'load' });
    await p.waitForTimeout(1200);
    const got = await p.evaluate(() => {
      const app = document.getElementById('reports-app') || document.querySelector('[id$="-app"]');
      return { cards: app.querySelectorAll('.rp-item').length, note: /could not be summarised/.test(app.textContent) };
    });
    check('the reports it can summarise are all listed', got.cards, 2);
    check('and the one it cannot is accounted for', got.note, true);
    check('My reports throws nothing past the page', errors, []);
    await p.close();
  }

  // ---- The learner app: a whole dashboard draws
  {
    const { p, errors } = await page(browser, port, [
      ['**/functions/v1/learn-state*', r => json(r, DASH)],
    ]);
    await p.goto(`http://127.0.0.1:${port}/ai/learn/`, { waitUntil: 'load' });
    await p.waitForTimeout(1400);
    const got = await p.evaluate(() => {
      const app = document.getElementById('learn-app') || document.querySelector('[id$="-app"]');
      return { modules: app.querySelectorAll('.ln-mod, .ln-module').length, hero: !!app.querySelector('.ln-hero'),
               tryAgain: /Try again/.test(app.textContent) };
    });
    check('a whole dashboard draws its hero', got.hero, true);
    check('and does not fall back to Try again', got.tryAgain, false);
    check('the dashboard throws nothing past the page', errors, []);
    await p.close();
  }

  // ---- The learner app: interviews are a separate product, said only to someone the server says does not have them
  for (const [interviews, want] of [[false, true], [true, false], [null, false]]) {
    const { p, errors } = await page(browser, port, [
      ['**/functions/v1/learn-state*', r => json(r, Object.assign({}, DASH, { interviews }))],
    ]);
    await p.goto(`http://127.0.0.1:${port}/ai/learn/`, { waitUntil: 'load' });
    await p.waitForTimeout(1400);
    const said = await p.evaluate(() => /comes with the Essential Pass/.test(document.getElementById('learn-app').textContent));
    check(`interviews ${interviews}: the Academy ${want ? 'says' : 'does not say'} they come with a pass`, [said, errors.length], [want, 0]);
    await p.close();
  }

  // ---- The learner app: a dashboard missing a field it reads must not blank the page
  {
    const { p, errors } = await page(browser, port, [
      ['**/functions/v1/learn-state*', r => json(r, { level: 'intermediate', modules: [], mini: {}, entitlement: { full: true } })],
    ]);
    await p.goto(`http://127.0.0.1:${port}/ai/learn/`, { waitUntil: 'load' });
    await p.waitForTimeout(1200);
    const got = await p.evaluate(() => {
      const app = document.getElementById('learn-app') || document.querySelector('[id$="-app"]');
      return { blank: app.textContent.trim().length === 0, tryAgain: /Try again/.test(app.textContent) };
    });
    check('the learner is not left with a blank page', got.blank, false);
    check('and is offered a way to try again', got.tryAgain, true);
    check('the learner app throws nothing past the page', errors, []);
    await p.close();
  }

  // ---- The interview review: offered only when the server says so, waits while it is made, survives the second drawing, and takes a second answer
  const FULL = { product: 'case', title: 'Case interview report: NorthStar', disclaimer: 'Developmental.', overall: 3.2, assessed: 1, total: 1, notices: [], milestones: [], strengths: ['Clear'], improvements: ['Numbers'],
    next_practice_action: 'Redo it.', competencies: [{ id: 'problem_solving', label: 'Problem solving', score: 3, rationale: 'Held up.', evidence: { quote: 'I would start with revenue.' }, more_evidence: [] }] };
  for (const offered of [true, false]) {
    const REVIEW = { version: 1, summary: 'You found the right question early and lost time on the running costs.', moments: [
      { at: 48, asked: 'Where would you like to start?', said: 'I would first compare what they pay today with the cost of owning.', kind: 'strong', skill: 'Problem solving', title: 'When you opened the case',
        what_happened: 'You set the comparison before any number.', effect: 'The rest of the case had a clear purpose.', better_answer: null, question: null },
      { at: 252, asked: 'How many flights is that a year?', said: 'So that is about two hundred, I think, or maybe more.', kind: 'costly', skill: 'Quantitative skills', title: 'When you counted the flights',
        what_happened: 'You gave a number without the steps behind it.', effect: 'The yearly saving rested on a figure nobody could check, and the interviewer had to come back to it twice.',
        better_answer: 'Forty executives fly five times a year, so 40 x 5 = 200 return trips. I will use 200.', question: 'There are 40 executives and each takes 5 return trips a year. How many trips is that, and what will you do with the figure?' },
      { at: null, asked: null, said: 'I think they should buy it.', kind: 'costly', skill: 'Impact-driven execution', title: 'When you closed', what_happened: 'You gave the decision alone.', effect: 'The client would not know why, or what to do next.',
        better_answer: 'I would buy the jet, because it saves money from year three.', question: 'Close the case: what should the client do, why, and what comes next?' }] };
    let opens = 0; const sent = [];
    const { p, errors } = await page(browser, port, [
      ['**/functions/v1/interview-report*', r => json(r, { reports: [{ id: 'a', released_at: '2026-12-01T00:00:00Z', difficulty: 'standard', depth: 'advanced', review: offered, report: FULL }] })],
      ['**/functions/v1/interview-insights*', async r => { await new Promise(f => setTimeout(f, 2500)); return json(r, { count: 1, reports: [], me: { by_competency: [] }, others: { by_competency: [] }, depth: 'advanced' }); }],
      ['**/functions/v1/interview-review*', r => {
        if (r.request().method() === 'OPTIONS') return json(r, {});
        const b = JSON.parse(r.request().postData()); sent.push(b);
        if (b.action === 'retry') return json(r, { result: { verdict: 'stronger', better_now: 'You showed the steps.', still_missing: 'Say what the 200 trips cost today.' }, left: 1 });
        opens++;
        return opens < 2 ? r.fulfill({ status: 202, contentType: 'application/json', body: '{"status":"making"}' }) : json(r, { status: 'ready', review: REVIEW, retries: [], tries: 2 });
      }],
    ]);
    await p.goto(`http://127.0.0.1:${port}/ai/report/?id=a`, { waitUntil: 'load' });
    await p.waitForTimeout(900);
    const btn = p.getByRole('button', { name: 'Open the interview review' });
    check(`the review is ${offered ? '' : 'not '}offered when the server says ${offered}`, await btn.count(), offered ? 1 : 0);
    if (offered) {
      check('nothing is asked for until it is opened', sent.length, 0);
      await btn.click();
      await p.waitForSelector('.iv-m', { timeout: 9000 });
      await p.waitForTimeout(2500);
      check('it stays open when the report is drawn again', await p.locator('.iv-m').count(), 3);
      check('each moment has its time, when the call has one', await p.locator('.iv-meta').allInnerTexts(), ['0:48 \u00b7 Problem solving', '4:12 \u00b7 Quantitative skills', 'Impact-driven execution']);
      check('the stronger answers are folded', await p.locator('.iv details[open]').count(), 0);
      check('only the costly moments can be tried again', await p.getByRole('button', { name: 'Try this answer again' }).count(), 2);
      await p.getByRole('button', { name: 'Try this answer again' }).first().click();
      await p.locator('.iv-form textarea').fill('Too short');
      await p.getByRole('button', { name: 'Check my answer' }).click();
      check('a very short answer is not sent', sent.filter(b => b.action === 'retry').length, 0);
      await p.locator('.iv-form textarea').fill('Forty people times five trips is 200 return trips a year. I will multiply that by the fare.');
      await p.getByRole('button', { name: 'Check my answer' }).click();
      await p.waitForSelector('.iv-try');
      check('the second answer is sent for its own moment', sent.filter(b => b.action === 'retry').map(b => [b.id, b.moment]), [['a', 1]]);
      check('and the result is shown with one try left', [/Stronger than before/i.test(await p.locator('.iv-try').innerText()), await p.getByRole('button', { name: 'Try once more' }).count()], [true, 1]);
      for (const [w, name] of [[1280, 'desktop'], [390, 'phone']]) {
        await p.setViewportSize({ width: w, height: 900 });
        check(`nothing scrolls sideways on a ${name}`, await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
        if (process.env.SHOTS) await p.addStyleTag({ content: '.site-header{display:none!important}' }), await p.locator('.iv').screenshot({ path: `${process.env.SHOTS}/review-${name}.png` });
      }
    }
    check('the report page throws nothing past the page', errors, []);
    await p.close();
  }

  await browser.close();
  server.close();
  console.log(fail.length ? `signed_in_views: ${fail.length} failed` : 'signed_in_views: passed');
  process.exit(fail.length ? 1 : 0);
});
