// The readiness report must be all or nothing.
//
// The hub and the anonymous report are built from a saved assessment. Before the guards this test covers, a payload
// missing a field the page expects cleared the page and then threw partway through building it, leaving the visitor
// looking at nothing at all — no report, no error, no way back. Now the view is built detached and swapped in only
// when it is whole, and a failure shows the page's own "Try again" state.
//
// Run with the site built and this file's repo as the working directory:
//   node tests/readiness_view.test.js
// Needs Playwright. If it is not installed the test says so and exits 0.
//
// tests/fixtures/readiness_payloads.json was produced by the readiness handler itself (mada-ai,
// supabase/functions/_shared/handlers/readiness.ts), answering `questions` and `state` for a completed assessment,
// so the page is tested against the server's real shape rather than one written by hand. Regenerate it the same way
// if the handler's response changes.

const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const P = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'readiness_payloads.json'), 'utf8'));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
                '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.woff2': 'font/woff2' };

let chromium;
try { ({ chromium } = require('playwright')); }
catch (e) {
  try { ({ chromium } = require('/opt/npm-tools/node_modules/playwright')); }
  catch (e2) { console.log('readiness_view: Playwright not installed, skipping'); process.exit(0); }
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

// One run of the page: `broken` removes the roadmap the hub reads, the way a changed or partial response would.
async function run(browser, port, broken) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => {
    const stub = { restore: () => Promise.resolve({ token: 't', email: 'a@example.com' }),
                   get: () => ({ token: 't', email: 'a@example.com' }),
                   clear: () => {}, save: () => {}, recover: () => Promise.resolve(false) };
    Object.defineProperty(window, 'MadaSession', { get: () => stub, set: () => {}, configurable: false });
  });
  // The catch-all goes first on purpose: the last matching route registered is the one that runs.
  await page.route('**/*', route => route.continue());
  await page.route('**/functions/v1/readiness*', route => {
    const body = JSON.parse(route.request().postData() || '{}');
    const json = (o) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(o) });
    if (body.action === 'questions') return json(P.questions);
    if (body.action !== 'state') return json({});
    const s = JSON.parse(JSON.stringify(P.state));
    if (broken) delete s.latest.roadmap;
    return json(s);
  });
  await page.goto(`http://127.0.0.1:${port}/ai/readiness/`, { waitUntil: 'load' });
  await page.waitForTimeout(1600);
  const got = await page.evaluate(() => {
    const app = document.getElementById('readiness-app');
    return { heading: (app.querySelector('h2') || {}).textContent || null,
             sections: app.querySelectorAll('.rd-section').length,
             blank: app.textContent.trim().length === 0,
             tryAgain: /Try again/.test(app.textContent) };
  });
  await page.close();
  return { got, errors };
}

server.listen(0, async () => {
  const port = server.address().port;
  const browser = await chromium.launch();

  const good = await run(browser, port, false);
  check('a whole assessment draws the hub', good.got.heading, 'Your readiness');
  check('with all of its sections, what would help included', good.got.sections, 5);
  check('and no page errors', good.errors, []);

  const bad = await run(browser, port, true);
  check('a payload the page cannot draw leaves something on screen', bad.got.blank, false);
  check('and offers a way to try again', bad.got.tryAgain, true);
  check('and does not throw past the page', bad.errors, []);

  await browser.close();
  server.close();
  console.log(fail.length ? `readiness_view: ${fail.length} failed` : 'readiness_view: passed');
  process.exit(fail.length ? 1 : 0);
});
