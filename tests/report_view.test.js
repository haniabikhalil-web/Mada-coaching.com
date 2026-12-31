// A report must survive a coaching payload it does not expect.
//
// The coaching notes ("How you could have done better") are written by a model, so a field can be missing or null.
// Before the guards this test covers, one such item threw inside the render loop and took down everything after it:
// the remaining skills, the case milestones and the strengths and improvements. A candidate saw the first skill and
// then nothing, with no error on the page to explain it.
//
// Run with the site built and this file's repo as the working directory:
//   node tests/report_view.test.js
// Needs Playwright. If it is not installed the test says so and exits 0, so it never fails a machine without it.

const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
                '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.woff2': 'font/woff2' };

let chromium;
try { ({ chromium } = require('playwright')); }
catch (e) {
  try { ({ chromium } = require('/opt/npm-tools/node_modules/playwright')); }
  catch (e2) { console.log('report_view: Playwright not installed, skipping'); process.exit(0); }
}

// ---------------------------------------------------------------- the payload
function item(over) {
  return Object.assign({
    moment: 'When you sized the market',
    kind: 'gap',
    what_was_missing: 'A stated population base.',
    you_said: 'Maybe a few million people.',
    what_you_could_have_done: 'Anchor on the population and segment it.',
    stronger_answer: 'There are about 10 million people, of whom a third are in the target segment.',
    calculation: { kind: 'arithmetic_error', your_calculation: '10000000/4', corrected_expression: '10000000/3',
                   corrected_result: 3333333, unit: 'people', implication: 'A quarter understates the segment.' },
  }, over || {});
}
function comp(id, label, coaching) {
  return { id, label, score: 3, rationale: 'Held up under pressure.',
           evidence: { quote: 'I would start with revenue.' }, more_evidence: [], coaching };
}

const whole = { items: [item(), item({ moment: 'When you closed' })], keep_doing: 'Signposting.' };
// Three shapes a model can produce: a calculation with no corrected expression, no stronger answer, no calculation.
const partial = { items: [item({ calculation: { kind: 'arithmetic_error', your_calculation: '2*2' } }),
                          item({ stronger_answer: null }),
                          item({ calculation: null })] };

const REPORT = {
  product: 'case', overall: 3, assessed: 5, total: 5, notices: [],
  competencies: [comp('structuring', 'Structuring', whole),
                 comp('maths', 'Case maths', partial),
                 comp('judgement', 'Business judgement', 'poison'),   // built in the page: a getter that throws
                 comp('communication', 'Communication', whole),
                 comp('synthesis', 'Synthesis', whole)],
  milestones: [{ id: 'M1', label: 'Structure', badge: 'Reached', tone: 'ok', note: 'Clear.' }],
  strengths: ['Clear voice'], improvements: ['Put more numbers on it'],
};

// ---------------------------------------------------------------- run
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

server.listen(0, async () => {
  const port = server.address().port;
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(`http://127.0.0.1:${port}/ai/report/`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.MadaReport && window.MadaReport.render, null, { timeout: 10000 });

  const got = await page.evaluate(r => {
    r.competencies.forEach(c => {
      if (c.coaching === 'poison') c.coaching = { items: [{ get moment() { throw new Error('bad payload'); } }] };
    });
    const root = document.createElement('div');
    document.body.appendChild(root);
    try { window.MadaReport.render(r, root); } catch (e) { return { threw: String(e) }; }
    return {
      skills: [].slice.call(root.querySelectorAll('.rp-comp')).map(c => c.querySelector('strong').textContent),
      panels: root.querySelectorAll('details.rp-coach').length,
      points: root.querySelectorAll('.rp-ci').length,
      notes: root.querySelectorAll('.rp-comp > p.muted').length,
      milestones: root.querySelectorAll('.rp-m').length,
      improvements: /Put more numbers on it/.test(root.textContent),
    };
  }, REPORT);

  // A report is drawn twice: once alone, then again with the benchmarks when interview-insights answers. A second
  // render that fails must leave the complete first one standing, not wipe it.
  const second = await page.evaluate(r => {
    const root = document.createElement('div');
    document.body.appendChild(root);
    window.MadaReport.render(r, root);
    const before = root.querySelectorAll('.rp-comp').length;
    const bad = { others: { available: true, by_competency: [], get candidates() { throw new Error('bad insights'); } } };
    try { window.MadaReport.render(r, root, bad); } catch (e) { /* expected */ }
    return { before: before, after: root.querySelectorAll('.rp-comp').length };
  }, REPORT);
  check('a failed second render keeps the report already drawn', second.after, second.before);

  // The report is drawn again when the benchmarks arrive, a second or two after the candidate can already read it.
  // Anything they opened in between has to survive that, or a panel they opened appears to close by itself.
  const kept = await page.evaluate(r => {
    const root = document.createElement('div');
    document.body.appendChild(root);
    window.MadaReport.render(r, root);
    const panels = root.querySelectorAll('details.rp-coach');
    if (panels[1]) panels[1].open = true;
    const before = [].slice.call(root.querySelectorAll('details.rp-coach')).map(d => d.open);
    const ins = { count: 3, others: { available: true, candidates: 42, by_competency: [] },
                  coverage: [{ id: 'c', label: 'Case', count: 2 }],
                  by_competency: [{ id: r.competencies[0].id, label: r.competencies[0].label, first: 3, avg_new: 3 }] };
    window.MadaReport.render(r, root, ins);
    return { before: before, after: [].slice.call(root.querySelectorAll('details.rp-coach')).map(d => d.open) };
  }, REPORT);
  check('a panel the candidate opened stays open when the benchmarks arrive', kept.after, kept.before);

  // A report earned on an Academy Pass: complete scores and coaching, one next step, and a card that says what Pro adds.
  const std = await page.evaluate(r => {
    const draw = (rep, depth) => { const root = document.createElement('div'); document.body.appendChild(root); window.MadaReport.render(rep, root, undefined, undefined, undefined, undefined, depth); return root; };
    const plan = [{ focus: 'Structure', why: 'w', exercise: 'e', competency: 'structuring' }];
    const a = draw(Object.assign({}, r, { practice_plan: [], next_practice_action: 'Do one market sizing case.' }), 'standard');
    const b = draw(Object.assign({}, r, { practice_plan: plan, next_practice_action: 'x' }), 'advanced');
    const has = (n, t) => n.textContent.indexOf(t) >= 0;
    return { skills: a.querySelectorAll('.rp-comp').length, coaching: a.querySelectorAll('.rp-ci').length, next: has(a, 'Do one market sizing case.'), card: a.querySelectorAll('.rp-pro').length, proCard: b.querySelectorAll('.rp-pro').length };
  }, Object.assign({}, REPORT, { competencies: REPORT.competencies.filter(c => c.coaching !== 'poison') }));
  check('an Academy report keeps every score and coaching point, has a next step and one Pro card; a Pro report has no such card', std, { skills: 4, coaching: 9, next: true, card: 1, proCard: 0 });

  // The lessons a report recommends: the same for everyone, and labelled when the Academy is not included.
  const loop = await page.evaluate(r => {
    const lesson = (key, open) => ({ key, title: 'Lesson ' + key, module: 'Profitability Cases', minutes: 10, open });
    const study = open => [{ skill: 'problem_solving', label: 'Problem solving', score: 2, lessons: [lesson('m2', true), lesson('pf-structure', open)], video: { id: 'wv-17', title: 'A tree' }, nour: 'Hi' }];
    const draw = open => { const root = document.createElement('div'); document.body.appendChild(root); window.MadaReport.render(r, root, undefined, undefined, study(open), undefined, 'standard'); const b = root.querySelector('.rp-study');
      return { lessons: b.querySelectorAll('.rp-study-l a').length, label: (b.textContent.match(/in Mada Academy/g) || []).length, offer: b.querySelectorAll('button').length, extras: b.querySelectorAll('.rp-study-b a').length, again: /Practise again/.test(b.textContent) }; };
    return [draw(false), draw(true)];
  }, Object.assign({}, REPORT, { competencies: REPORT.competencies.filter(c => c.coaching !== 'poison') }));
  check('without the Academy: the same lessons, labelled, with one quiet offer; with it: the video and Nour too', loop,
    [{ lessons: 2, label: 1, offer: 1, extras: 0, again: true }, { lessons: 2, label: 0, offer: 0, extras: 2, again: true }]);

  if (got.threw) { console.log('  FAIL render threw: ' + got.threw); fail.push('render threw'); }
  else {
    check('every skill is drawn', got.skills,
          ['Structuring', 'Case maths', 'Business judgement', 'Communication', 'Synthesis']);
    check('a panel for each skill whose coaching could be drawn', got.panels, 4);
    check('every usable coaching point is drawn', got.points, 9);
    check('the unusable panel says so', got.notes, 1);
    check('the milestones below the skills survive', got.milestones, 1);
    check('the improvements below the skills survive', got.improvements, true);
  }
  check('no page errors', errors, []);

  await browser.close();
  server.close();
  console.log(fail.length ? `report_view: ${fail.length} failed` : 'report_view: passed');
  process.exit(fail.length ? 1 : 0);
});
