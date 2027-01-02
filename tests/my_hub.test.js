// My Mada's hub: the advice (a plain function) and the page that shows it.
//   node tests/my_hub.test.js
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const H = require('../assets/js/my-hub.js');
const DASH = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'learn_dashboard.json'), 'utf8'));
const READY = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'readiness_payloads.json'), 'utf8')).state;
const fail = [];
function check(what, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${what}: ${JSON.stringify(got)}${ok ? '' : ' (wanted ' + JSON.stringify(want) + ')'}`); if (!ok) fail.push(what);
}
const NOW = Date.parse('2027-01-10T00:00:00Z');
const URLS = { learn: 'L', start: 'S', reports: 'R', report: 'r', readiness: 'A', stories: 'T', maths: 'M', fit: 'F', expert: 'E', pricing: 'P', sample: 'X' };
const lesson = (key, title, completed, locked) => ({ key, title, minutes: 20, completed: !!completed, locked: !!locked });
const LEARN = { entitlement: { full: true }, modules: [lesson('m1', 'Understanding Case Interviews', true), lesson('m2', 'Approaching a Case')], extraLessons: [lesson('x1', 'Break-even')] };
const FREE_LEARN = { entitlement: { full: false }, modules: [lesson('m1', 'One', true), lesson('m2', 'Two', true), lesson('m3', 'Three', false, true)], extraLessons: [] };
const rep = (id, at, overall, study, kind) => ({ id, released_at: at, report: { title: 'Case interview report: ' + id, overall, kind, competencies: [], next_practice_action: 'Redo it aloud.' }, study });
const STUDY = [{ skill: 'quantitative_skills', label: 'Quantitative skills', score: 2, lessons: [{ key: 'x1', title: 'Break-even', minutes: 20, open: true }] }];
const PRO = { active: true, open: { academy: 1, mocks: 1, stories: 1 }, interviewsLeft: 37, interviewsTotal: 40, expiresAt: '2027-03-31T00:00:00Z', depth: 'advanced', coach: { left: 0 } };
const EMPTY = { stories: [], access: { full: true } };
const base = o => Object.assign({ now: NOW, prep: {}, balance: { credits: 0, free_first: false }, reports: [], maths: null, learn: LEARN, readiness: { latest: null, inProgress: null }, stories: EMPTY, insights: null }, o);
const ids = o => H.next(H.summarise(base(o)), URLS).map(x => x.id);

check('a new account: readiness first, then the free interview, then a lesson or a story', ids({ balance: { credits: 0, free_first: true }, stories: { stories: [], access: { full: false, free_stories_left: 1 } } }), ['readiness', 'first', 'stories']);
check('someone who stopped halfway is asked to finish', ids({ readiness: { latest: null, inProgress: {} } })[0], 'readiness');
check('readiness done, an interview open: take it', ids({ prep: PRO, readiness: READY })[0], 'first');
check('a weak report: study before the next case', ids({ prep: PRO, readiness: READY, reports: [rep('a', '2027-01-02', 2.4, STUDY)] }), ['study', 'again', 'stories']);
check('the newest case decides, not the newest list entry', ids({ prep: PRO, reports: [rep('old', '2026-12-01', 2, STUDY), rep('new', '2027-01-05', 4, [])] })[0], 'again');
check('a lesson that is not included is never the next step', ids({ balance: { credits: 0 }, learn: FREE_LEARN, reports: [rep('a', '2027-01-02', 2.4, [Object.assign({}, STUDY[0], { lessons: [{ key: 'x1', title: 'B', open: false }] })])], stories: { stories: [{ approved: true }], access: { full: false, free_stories_left: 0 } } }), ['pass']);
check('the pass is ending with interviews left: say so', ids({ prep: Object.assign({}, PRO, { expiresAt: '2027-01-18T00:00:00Z' }), reports: [rep('a', '2027-01-02', 4, [])] })[0], 'ending');
check('two reports and a session in the pass: bring in the coach', ids({ prep: Object.assign({}, PRO, { coach: { left: 2, total: 2 } }), reports: [rep('a', '2027-01-02', 4, []), rep('b', '2027-01-03', 4, [])] })[0], 'coach');
check('no interviews left: lessons go on, and the way to add more is there', ids({ prep: Object.assign({}, PRO, { interviewsLeft: 0 }), reports: [rep('a', '2027-01-02', 4, [])], stories: { stories: [{ approved: true }] } }), ['lesson', 'more']);
check('Academy only: a lesson, never an interview', ids({ prep: { active: true, open: { academy: 1 }, interviewsLeft: 0, expiresAt: PRO.expiresAt }, readiness: READY, stories: { stories: [], access: { full: false, free_stories_left: 0 } } }), ['lesson']);
check('nothing could be read: still one step', H.next(H.summarise({ now: NOW, prep: null, balance: null, reports: null, learn: null, readiness: null, stories: null, insights: null }), URLS).length, 1);
const sum = H.summarise(base({ reports: [rep('a', '2026-12-01', 2, []), rep('b', '2027-01-01', 3.4, []), rep('f', '2027-01-02', 61, null, 'fit_v1')], maths: { attempts: [{ ok: true }, { ok: false }, { ok: true }] } }));
check('the numbers: cases, fits, trend oldest first, last of each, maths', [sum.cases, sum.fits, sum.trend, sum.lastCase, sum.lastFit, sum.maths], [2, 1, [2, 3.4], 3.4, 61, { n: 3, pct: 67 }]);

let chromium;
try { ({ chromium } = require('playwright')); } catch (e) { try { ({ chromium } = require('/opt/npm-tools/node_modules/playwright')); } catch (e2) { console.log('my_hub: Playwright not installed, page checks skipped'); process.exit(fail.length ? 1 : 0); } }
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.woff2': 'font/woff2' };
const server = http.createServer((q, r) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html'; const f = path.join(ROOT, p); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
server.listen(0, async () => {
  const at = `http://127.0.0.1:${server.address().port}`, browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
  async function visit(answers, w) {
    const p = await browser.newPage({ viewport: { width: w || 1280, height: 900 } }), errors = []; p.on('pageerror', e => errors.push(e.message));
    await p.addInitScript(() => { const s = { restore: () => Promise.resolve({ token: 't', email: 'a@example.com' }), get: () => ({ token: 't', email: 'a@example.com' }), clear() {}, save() {}, recover: () => Promise.resolve(false) }; Object.defineProperty(window, 'MadaSession', { get: () => s, set() {}, configurable: false }); });
    await p.route('**/*', r => r.request().url().startsWith(at) ? r.continue() : r.abort());
    await p.route('**/functions/v1/*', r => { const fn = r.request().url().split('/v1/')[1].split('?')[0], a = answers[fn]; return a === undefined ? r.fulfill({ status: 500, body: '{}' }) : r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(a) }); });
    await p.goto(at + '/ai/account/', { waitUntil: 'load' }); await p.waitForTimeout(1500);
    return { p, errors };
  }
  const SEVEN = { 'maths-access': { active: true }, 'interview-checkout': { credits: 0, free_first: false }, 'pass-access': { active: false }, 'academy-access': { active: false }, 'maths-progress': { attempts: [{ ok: true }, { ok: false }] },
    'prep-access': Object.assign({ plan: 'pro90', planName: 'Mada Pro Pass', interviewsUsed: 3, minutesTotal: 240, minutesLeft: 200, addons: [], upgrades: [], coachSessions: [] }, PRO, { coach: { total: 0, taken: 0, left: 0 } }),
    'interview-report': { reports: [rep('a', '2026-12-20T10:00:00Z', 2.4, []), rep('b', '2027-01-02T10:00:00Z', 3, STUDY)] } };
  const BC = [['Quantitative skills', 2, 2], ['Problem solving', 2, 3], ['Business sense / acumen', 3, 4], ['Impact-driven execution', 2, 3], ['Communication', 3, 3]].map(([label, first, latest]) => ({ id: label, label, first, latest }));
  const ALL = Object.assign({}, SEVEN, { 'learn-state': DASH, readiness: READY, stories: EMPTY, 'interview-insights': { me: { improvement: 0.6, by_competency: BC }, next_focus: null } });
  for (const w of [1280, 390]) {
    const { p, errors } = await visit(ALL, w);
    const g = await p.evaluate(() => { const a = document.getElementById('account-app'), o = s => [...a.children].findIndex(x => x.matches(s) || x.querySelector(s)); return { step: a.querySelector('.hb-next h2').textContent, lines: a.querySelectorAll('.hb-row').length, skills: a.querySelectorAll('.hb-skills li').length, order: o('.hb-next') < o('.mm-plan') && o('.mm-plan') < o('.xp, [class*=xp-]'), wide: document.documentElement.scrollWidth <= innerWidth, steps: a.querySelectorAll('.hb-next .btn').length }; });
    check(`${w}px: one next step, a line for each stage, the pass after it, nothing sideways`, g, { step: 'Study Break-even', lines: 7, skills: 5, order: true, wide: true, steps: 1 });
    check(`${w}px: no script error`, errors, []);
    if (process.env.SHOT) await p.screenshot({ path: `${process.env.SHOT}/hub_${w}.png`, fullPage: true });
    await p.close();
  }
  { // the four extra answers all fail: the pass is untouched, each line says so, and there is still a step
    const { p, errors } = await visit(SEVEN);
    const g = await p.evaluate(() => { const a = document.getElementById('account-app'); return { plan: /37 left of 40/.test((a.querySelector('.mm-plan') || {}).innerText || ''), said: (a.innerText.match(/could not read this/g) || []).length, step: !!a.querySelector('.hb-next .btn') }; });
    check('the extra answers fail: the pass stands, three lines say they could not be read, one step is still offered', g, { plan: true, said: 3, step: true });
    check('and no script error', errors, []); await p.close();
  }
  { // an answer of the wrong shape must not take the page or the reports away
    const { p, errors } = await visit(Object.assign({}, ALL, { readiness: { latest: { scores: {} } } }));
    const g = await p.evaluate(() => { const a = document.getElementById('account-app'); return { plan: !!a.querySelector('.mm-plan'), reports: !!a.querySelector('.hb-fallback a[href*="reports"]') }; });
    check('an answer of the wrong shape: the pass and the way to the reports stay', g, { plan: true, reports: true });
    check('and nothing is thrown past the page', errors, []); await p.close();
  }
  await browser.close(); server.close(); console.log(fail.length ? `my_hub: ${fail.length} failed` : 'my_hub: passed'); process.exit(fail.length ? 1 : 0);
});
