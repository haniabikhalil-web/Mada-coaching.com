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

  await browser.close();
  server.close();
  console.log(fail.length ? `signed_in_views: ${fail.length} failed` : 'signed_in_views: passed');
  process.exit(fail.length ? 1 : 0);
});
