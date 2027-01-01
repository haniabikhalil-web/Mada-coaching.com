// What a visitor can see and try without an account (/see-mada/, the sample report, the readiness suggestions) and what an order page must not say.
//   node tests/previews.test.js
// Needs Playwright. If it is not installed the test says so and exits 0.
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const P = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'readiness_payloads.json'), 'utf8'));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.mp4': 'video/mp4', '.woff2': 'font/woff2' };
let chromium;
try { ({ chromium } = require('playwright')); }
catch (e) { try { ({ chromium } = require('/opt/npm-tools/node_modules/playwright')); } catch (e2) { console.log('previews: Playwright not installed, skipping'); process.exit(0); } }
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
});
const fail = [];
function check(what, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${what}: ${JSON.stringify(got)}${ok ? '' : ' (wanted ' + JSON.stringify(want) + ')'}`); if (!ok) fail.push(what);
}
server.listen(0, async () => {
  const at = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
  async function open(p, routes) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } }), errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.route('**/*', r => r.request().url().startsWith(at) ? r.continue() : r.abort());
    for (const [u, h] of routes || []) await page.route(u, h);
    await page.goto(at + p, { waitUntil: 'load' });
    return { page, errors };
  }

  // ---- the home page leads to four free things
  {
    const { page } = await open('/');
    check('"Get started for free" leads to the free section', await page.getAttribute('[data-lp="get_started"]', 'href'), '#free');
    check('which has four ways to start, in order', await page.$$eval('#free [data-lp]', a => a.map(x => x.getAttribute('data-lp'))), ['free_readiness', 'free_lessons', 'free_interview', 'free_call']);
    await page.close();
  }
  // ---- see Mada: the question can be answered, the video has a file, nothing is an empty player
  {
    const { page, errors } = await open('/see-mada/');
    await page.evaluate(() => document.getElementById('sample-question').scrollIntoView());
    await page.waitForSelector('#sm-answer', { timeout: 5000 });
    await page.fill('#sm-answer', 'abc'); await page.click('.sm-form [type=submit]');
    check('a wrong kind of answer is explained, not marked', await page.textContent('.sm-said'), 'Enter a number, for example 1,500.');
    await page.fill('#sm-answer', '5,000'); await page.click('.sm-form [type=submit]');
    check('the right answer is marked right', await page.textContent('.sm-said'), 'Correct.');
    check('with its worked solution', await page.$$eval('.sm-sol li', x => x.length > 0), true);
    const files = await page.$$eval('video source', s => s.map(x => x.getAttribute('src')));
    check('every video on the page has a file', files.every(f => fs.existsSync(path.join(ROOT, 'see-mada', f))) && files.length > 0, true);
    check('see Mada throws nothing', errors, []);
    await page.close();
  }
  // ---- the sample report is drawn by the real renderer, whole
  {
    const { page, errors } = await open('/see-mada/sample-report/');
    const got = await page.evaluate(() => { const h = document.getElementById('sample-report'); return { skills: h.querySelectorAll('.rp-comp[data-skill]').length, coached: h.querySelectorAll('details.rp-coach').length, plan: /practice plan|Your plan|priorit/i.test(h.textContent) }; });
    check('the sample report shows five skills, each with coaching, and the plan', got, { skills: 5, coached: 5, plan: true });
    check('the sample report throws nothing', errors, []);
    await page.close();
  }
  // ---- an order for the Academy says nothing about interviews
  for (const plan of ['academy90', 'essential90']) {
    const { page } = await open('/ai/case-practice/start/?plan=' + plan);
    await page.waitForTimeout(600);
    const words = await page.evaluate(() => document.querySelector('main').innerText);
    check(`${plan}: no interview help under the order`, /interview reports|issue with your interview/i.test(words), false);
    if (plan === 'academy90') check('academy90: the order never mentions interviews', /interview/i.test(words), false);
    await page.close();
  }
  {
    const { page } = await open('/ai/case-practice/start/');
    await page.waitForTimeout(600);
    check('without an order the interview help is still there', /issue with your interview/i.test(await page.evaluate(() => document.querySelector('main').innerText)), true);
    await page.close();
  }
  // ---- readiness: the suggestions follow the scores
  for (const [score, first] of [[40, 'Mada Academy'], [60, 'Mada AI Interviews']]) {
    const { page, errors } = await open('/ai/readiness/', [['**/functions/v1/readiness*', r => {
      const s = JSON.parse(JSON.stringify(P.state)); s.latest.scores.headline.interview.score = score;
      s.latest.roadmap.priorities = [{ id: 'quantitative_skills', label: 'Quantitative skills', score, why: 'x' }, { id: 'app_materials', label: 'CV and application', score, why: 'x' }];
      r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(JSON.parse(r.request().postData() || '{}').action === 'questions' ? P.questions : s) });
    }]]);
    await page.evaluate(() => localStorage.setItem('mada_ai_session', JSON.stringify({ token: 't', email: 'a@example.com', exp: Date.now() + 9e6 })));
    await page.addInitScript(() => { const stub = { restore: () => Promise.resolve({ token: 't', email: 'a@example.com' }), get: () => ({ token: 't', email: 'a@example.com' }), clear() {}, save() {}, recover: () => Promise.resolve(false) }; Object.defineProperty(window, 'MadaSession', { get: () => stub, set() {}, configurable: false }); });
    await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(900);
    check(`interview score ${score}: suggests`, await page.$$eval('.rd-help-l b', x => x.map(y => y.textContent)), [first, 'A positioning session']);
    check('readiness throws nothing', errors, []);
    await page.close();
  }
  // ---- guides: an old link to a place on /resources/ opens the guide's own page, which has one heading, a next step and something to read next
  {
    const { page, errors } = await open('/resources/#guide-how-to-build-a-star-story-bank');
    await page.waitForURL('**/resources/star-story-bank/', { timeout: 4000 }).catch(() => {});
    const got = await page.evaluate(() => ({ at: location.pathname, h1: document.querySelectorAll('h1').length, next: !!document.querySelector('[data-lp^="next_"]'), more: document.querySelectorAll('.gd-list a').length }));
    check('an old guide link opens the guide', got, { at: '/resources/star-story-bank/', h1: 1, next: true, more: 3 });
    check('the guide throws nothing', errors, []);
    await page.close();
  }
  await browser.close(); server.close();
  console.log(fail.length ? `previews: ${fail.length} failed` : 'previews: passed'); process.exit(fail.length ? 1 : 0);
});
