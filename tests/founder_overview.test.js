// The team dashboard's overview: shown to an admin once admin_overview is live, and nothing lost while it is not.
//   node tests/founder_overview.test.js
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'); let chromium;
try { ({ chromium } = require('playwright')); } catch (e) { try { ({ chromium } = require('/opt/npm-tools/node_modules/playwright')); } catch (e2) { console.log('founder_overview: Playwright not installed, skipping'); process.exit(0); } }
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' }, fail = [];
const check = (w, g, x) => { const ok = JSON.stringify(g) === JSON.stringify(x); console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${w}: ${JSON.stringify(g)}${ok ? '' : ' (wanted ' + JSON.stringify(x) + ')'}`); if (!ok) fail.push(w); };
const DASH = { generated_at: '2027-01-02T00:00:00Z', totals: { accounts: 16, new_7d: 2, new_30d: 3 }, signups_by_day: [{ day: '2027-01-01', n: 1 }], users: [], waitlist: [], purchases: [], calls: [], profiles: [], profile_counts: {}, waitlist_by_tool: {} };
const OV = { generated_at: '2027-01-02T00:00:00Z', people: { registered: 13, new_7d: 2, new_30d: 3, active_7d: 2, active_30d: 4, ever_active: 12, paying: 1 }, weeks: [{ week: '2026-12-28', registered: 1, active: 1, interviews: 1, sales: 1 }], free: { readiness_saved: 0, interviews: 0, interview_people: 0, then_paid: 0, lessons_people: 0 },
  academy: { learners_30d: 1, lessons_done: 0, videos_finished: 0, exercises: 0, maths_questions: 3 }, interviews: { started_30d: 4, scored_30d: 3, failed_30d: { model_error: 1 }, stuck: 2, without_coaching: 1, not_emailed: 0 },
  money: { by_plan: [{ plan: 'essential90', sold: 1, cents: 9900, refunded: 0, free_code: 1, upgrades: 0 }, { plan: 'pass30', sold: 0, cents: 0, refunded: 1, free_code: 0, upgrades: 0 }], cents_30d: 9900, disputes_open: 0, sessions_owed: 0 }, cost: { call_minutes_30d: 100, calls_without_length_30d: 0, scoring_usd_30d: 0.33 }, attention: { ending_14d: 0, quiet_pass: 0, emails_failed_7d: 0 } };
const srv = http.createServer((q, r) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html'; const f = path.join(ROOT, p); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
srv.listen(0, async () => {
  const at = `http://127.0.0.1:${srv.address().port}`, b = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
  for (const live of [true, false]) {
    const p = await b.newPage({ viewport: { width: 1280, height: 900 } }), errors = []; p.on('pageerror', e => errors.push(e.message));
    await p.addInitScript(() => { const s = { restore: () => Promise.resolve({ token: 't', email: 'a@example.com' }), clear() {}, save() {}, recover: () => Promise.resolve(false) }; Object.defineProperty(window, 'MadaSession', { get: () => s, set() {}, configurable: false }); });
    await p.route('**/*', r => r.request().url().startsWith(at) ? r.continue() : r.abort());
    const js = o => r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(o) });
    await p.route('**/rpc/admin_dashboard', js(DASH)); await p.route('**/rpc/admin_funnel', r => r.fulfill({ status: 500, body: '{}' })); await p.route('**/rpc/admin_overview', live ? js(OV) : r => r.fulfill({ status: 404, body: '{}' }));
    await p.goto(at + '/ai/admin/', { waitUntil: 'load' }); await p.waitForTimeout(900);
    const g = await p.evaluate(() => { const o = document.querySelector('.ov'); return { shown: !!o, old: /Accounts/.test(document.getElementById('admin-app').innerText), look: o ? [...o.querySelectorAll('.ov-todo li')].map(x => x.textContent) : null, paying: o ? /1 of 10/.test(o.innerText) : null, after: o ? /About \$83.1\d after/.test(o.innerText) : null }; });
    check(live ? 'live: the overview, with only what needs a look, and sales after fees and AI' : 'not live yet: the dashboard as it was', g,
      live ? { shown: true, old: true, look: ['2 interviews stuck for two hours or more', '1 case reports sent without their coaching, last 30 days'], paying: true, after: true } : { shown: false, old: true, look: null, paying: null, after: null });
    check('no script error', errors, []); if (live && process.env.SHOT) await p.screenshot({ path: process.env.SHOT + '/founder.png', fullPage: true }); await p.close();
  }
  await b.close(); srv.close(); console.log(fail.length ? 'founder_overview: failed' : 'founder_overview: passed'); process.exit(fail.length ? 1 : 0);
});
