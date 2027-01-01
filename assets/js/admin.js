// Mada team dashboard (coach accounts only). Reads one function, public.admin_dashboard(), with the signed-in user's token;
// the database refuses anyone who is not a coach. Per-person profile rows arrive only for coaches (never the date of birth). Every server string is written with textContent.
(function () {
  // The database is in Frankfurt. Without this, someone in the Gulf gets a server in Mumbai and every read crosses the world twice.
  function near(p) { return p.indexOf('/functions/') === 0 ? p + '?forceFunctionRegion=eu-central-1' : p; }
  var app = document.getElementById('admin-app');
  if (!app) return;
  var API = app.getAttribute('data-api'), KEY = app.getAttribute('data-key'), HOME = app.getAttribute('data-home') || '../account/';
  var S = window.MadaSession, token = null, data = null, tab = 'users', q = '';

  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined && text !== null) n.textContent = text; return n; }
  function clear(n) { while (n.firstChild) n.removeChild(n.firstChild); }
  function say(msg, link) {
    clear(app); var p = el('p', 'muted', msg); app.appendChild(p);
    if (link) { var a = el('a', 'btn btn-primary', link[0]); a.href = link[1]; a.style.marginTop = '16px'; a.style.display = 'inline-block'; app.appendChild(a); }
  }
  function spin(msg) {
    clear(app); var b = el('div', 'mada-loader'); b.setAttribute('role', 'status');
    var r = el('div', 'mada-loader-ring'); r.setAttribute('aria-hidden', 'true'); b.appendChild(r); b.appendChild(el('p', 'muted', msg)); app.appendChild(b);
  }
  function url(p) { return API.replace(/\/+$/, '') + near(p); }
  function usd(c) { return '$' + ((c || 0) / 100).toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 }); }
  function day(iso) { var d = new Date(iso); return isNaN(d) ? '' : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }); }
  function when(iso) { var d = new Date(iso); return isNaN(d) ? '' : d.toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); }
  var LABEL = {
    timing: { 'already-interviewing': 'Already interviewing', 'within-1-month': 'Within 1 month', '1-3-months': 'In 1–3 months', '3-6-months': 'In 3–6 months', later: 'Later than 6 months', exploring: 'Just exploring', 'not-answered': 'Not answered' },
    tool: { 'intro-case-solving': 'Intro to case solving', 'fit-interviews': 'Fit interviews', 'ai-cv-review': 'AI CV review' }
  };

  function load() {
    spin('Loading the dashboard…');
    var ctl = typeof AbortController === 'function' ? new AbortController() : null, t = ctl ? setTimeout(function () { ctl.abort(); }, 20000) : null;
    fetch(url('/rest/v1/rpc/admin_dashboard'), { method: 'POST', headers: { 'content-type': 'application/json', apikey: KEY, authorization: 'Bearer ' + token }, body: '{}', signal: ctl ? ctl.signal : undefined })
      .then(function (r) {
        if (t) clearTimeout(t);
        if (r.status === 401) return S.recover(API, KEY).then(function (ok) { if (ok) location.reload(); else { S.clear(); say('Your session expired. Sign in again.', ['Sign in at My Mada', HOME]); } });
        if (r.status === 403 || r.status === 400 || r.status === 404) return say('This page is for the Mada team. Your account does not have access.');
        if (!r.ok) return fail();
        return r.json().then(function (j) { data = j; draw(); loadFunnel(); loadOverview(); }, fail);
      }, fail);
  }
  function fail() {
    clear(app); var b = el('div', 'mada-loader'); b.appendChild(el('h2', null, 'That took longer than expected'));
    var x = el('button', 'btn btn-primary', 'Try again'); x.type = 'button'; x.addEventListener('click', load); b.appendChild(x); app.appendChild(b);
  }

  function tile(n, label, sub) { var d = el('div', 'ad-tile'); d.appendChild(el('b', null, String(n))); d.appendChild(el('span', null, label)); if (sub) d.appendChild(el('small', null, sub)); return d; }
  function bars(obj, labels, total) {
    var wrap = el('div', 'ad-bars'), keys = Object.keys(obj || {}).sort(function (a, b) { return obj[b] - obj[a]; });
    if (!keys.length) { wrap.appendChild(el('p', 'muted', 'No answers yet.')); return wrap; }
    var max = Math.max.apply(null, keys.map(function (k) { return obj[k]; }));
    keys.forEach(function (k) {
      var row = el('div', 'ad-bar'); row.appendChild(el('span', 'ad-bar-l', (labels && labels[k]) || k));
      var tr = el('span', 'ad-bar-t'), f = el('i'); f.style.width = Math.max(4, Math.round(100 * obj[k] / max)) + '%'; tr.appendChild(f); row.appendChild(tr);
      row.appendChild(el('span', 'ad-bar-n', String(obj[k]))); wrap.appendChild(row);
    });
    return wrap;
  }
  function spark(days) {
    var NS = 'http://www.w3.org/2000/svg', w = 600, h = 80, max = Math.max.apply(null, days.map(function (d) { return d.n; }).concat([1]));
    var s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', '0 0 ' + w + ' ' + h); s.setAttribute('class', 'ad-spark'); s.setAttribute('role', 'img');
    s.setAttribute('aria-label', 'New accounts per day, last 30 days');
    var bw = w / days.length;
    days.forEach(function (d, i) {
      var bh = d.n ? Math.max(3, (d.n / max) * (h - 8)) : 1.5, r = document.createElementNS(NS, 'rect');
      r.setAttribute('x', i * bw + 1); r.setAttribute('y', h - bh); r.setAttribute('width', bw - 2); r.setAttribute('height', bh); r.setAttribute('rx', 2);
      var tt = document.createElementNS(NS, 'title'); tt.textContent = day(d.day) + ': ' + d.n; r.appendChild(tt); s.appendChild(r);
    });
    return s;
  }

  var TABS = {
    users: { name: 'Accounts', cols: ['Email', 'Signed up', 'Last sign-in', 'Verified', 'Profile', 'Single', 'Practice Pass', 'Maths', 'Calls'],
      rows: function () { return (data.users || []).map(function (u) { return [u.email, day(u.created_at), u.last_sign_in_at ? day(u.last_sign_in_at) : '', u.verified ? 'Yes' : 'No', u.profile_done ? 'Yes' : '', u.single_paid || '', u.unlimited || '', u.maths || '', u.calls ? u.calls_scored + '/' + u.calls + ' scored' : '']; }); } },
    waitlist: { name: 'Waitlist', cols: ['Email', 'Tool', 'Joined'],
      rows: function () { return (data.waitlist || []).map(function (w) { return [w.email, LABEL.tool[w.tool] || w.tool, day(w.created_at)]; }); } },
    purchases: { name: 'Purchases', cols: ['Email', 'Amount', 'Status', 'Date'],
      rows: function () { return (data.purchases || []).map(function (p) { return [p.email || '', usd(p.amount_cents), p.status, when(p.created_at)]; }); } },
    profiles: { name: 'Profiles', cols: ['Email', 'Name', 'City', 'Country', 'Nationality', 'Education', 'Interviews expected', 'Target firms', 'Target offices', 'Universities', 'Experience', 'Updated'],
      rows: function () { return (data.profiles || []).map(function (p) { return [p.email || '', p.full_name, p.city, p.country, p.nationality || '', p.education || '', LABEL.timing[p.timing] || p.timing || '', (p.target_firms || []).join(', '), (p.target_offices || []).join(', '), (p.universities || []).join(', '), (p.experience || []).join(', '), day(p.updated_at)]; }); } },
    calls: { name: 'Interviews', cols: ['Email', 'Interviewer', 'Case', 'Level', 'Status', 'Why it failed', 'Date', ''],
      rows: function () { return (data.calls || []).map(function (c) { return [c.email || '', c.interviewer, c.case_id, c.difficulty, c.status, c.failure_reason ? (FAILED[c.failure_reason] || c.failure_reason) : '', when(c.created_at), c.can_rescore ? { rescore: c.id } : '']; }); } }
  };

  // Cells are text, except the Re-score action on a failed call (an object that is drawn as a button, never searched or exported).
  function txt(v) { return v && typeof v === 'object' ? '' : v; }
  var FAILED = { validation_failed: 'The report did not pass our checks', model_error: 'The scoring model errored', not_assessable: 'The call was too short to assess', pipeline_error: 'Unexpected error', transcript_unusable: 'The transcript could not be read' };
  function rescoreButton(id) {
    var wrapb = el('span'), b = el('button', 'btn btn-ghost btn-sm', 'Re-score'); b.type = 'button'; var n = el('small', 'muted'); n.setAttribute('role', 'status');
    b.addEventListener('click', function () {
      b.disabled = true; n.textContent = ' Starting…';
      fetch(url('/functions/v1/interview-rescore'), { method: 'POST', headers: { 'content-type': 'application/json', apikey: KEY, authorization: 'Bearer ' + token }, body: JSON.stringify({ session_id: id }) })
        .then(function (r) {
          if (r.status === 202) { n.textContent = ' Re-scoring. This takes about a minute; the list refreshes by itself.'; setTimeout(load, 60000); return; }
          var why = { 403: 'only coaches can do this', 404: 'it is no longer a failed call', 409: 'it was already picked up', 502: 'the transcript could not be fetched from ElevenLabs' }[r.status] || 'error ' + r.status;
          n.textContent = ' Not started: ' + why + '.'; b.disabled = r.status === 404 || r.status === 409;
        }, function () { n.textContent = ' Not started. Check your connection.'; b.disabled = false; });
    });
    wrapb.appendChild(b); wrapb.appendChild(n); return wrapb;
  }

  // The funnel (sign-up to first interview to paid). Optional: if it cannot be read, the rest of the page still works.
  var funnel = null;
  function loadFunnel() {
    fetch(url('/rest/v1/rpc/admin_funnel'), { method: 'POST', headers: { 'content-type': 'application/json', apikey: KEY, authorization: 'Bearer ' + token }, body: '{}' })
      .then(function (r) { return r.ok ? r.json() : null; }, function () { return null; })
      .then(function (j) { if (j && j.steps) { funnel = j; draw(); } });
  }
  // ---------------------------------------------------------------- the founder overview (admin_overview, mada-ai). Hidden until the function is live.
  // Rates measured on real calls: 2.80 dollars for a 25-minute case is about 11 cents a minute, scoring is the stored estimate, and a card costs about 4.4%.
  var PER_MINUTE = 0.112, CARD = 0.044, GOAL = { active: 50, paying: 10 };
  var ov = null;
  function loadOverview() {
    fetch(url('/rest/v1/rpc/admin_overview'), { method: 'POST', headers: { 'content-type': 'application/json', apikey: KEY, authorization: 'Bearer ' + token }, body: '{}' })
      .then(function (r) { return r.ok ? r.json() : null; }, function () { return null; })
      .then(function (j) { if (j && j.people) { ov = j; draw(); } });
  }
  function money(c) { return usd(Math.round(c)); }
  function overviewCard() {
    var o = ov, c = el('div', 'ad-card ov'), m = o.money, cost = o.cost, iv = o.interviews, at = o.attention;
    c.appendChild(el('h2', null, 'How Mada is doing'));
    c.appendChild(el('p', 'muted', 'The team is left out of every figure except cost. Updated ' + when(o.generated_at) + '.'));
    var ai = Math.round(100 * (cost.call_minutes_30d * PER_MINUTE + Number(cost.scoring_usd_30d))), card = Math.round(m.cents_30d * CARD), failed = Object.keys(iv.failed_30d).reduce(function (n, k) { return n + iv.failed_30d[k]; }, 0);
    var todo = [[iv.stuck, 'interviews stuck for two hours or more'], [iv.without_coaching, 'case reports sent without their coaching, last 30 days'], [iv.not_emailed, 'reports whose email did not go out, last 30 days'], [m.disputes_open, 'payments in dispute'], [m.sessions_owed, 'expert sessions paid for and not yet booked'], [at.ending_14d, 'passes ending in the next 14 days'], [at.quiet_pass, 'people with a pass and no activity for a week'], [at.emails_failed_7d, 'automated emails that failed this week']].filter(function (x) { return x[0] > 0; });
    var al = el('div', 'ov-todo' + (todo.length ? '' : ' is-clear'));
    al.appendChild(el('h3', null, todo.length ? 'Needs a look' : 'Nothing needs a look'));
    if (todo.length) { var ul = el('ul'); todo.forEach(function (x) { var li = el('li'); li.appendChild(el('b', null, String(x[0]))); li.appendChild(document.createTextNode(' ' + x[1])); ul.appendChild(li); }); al.appendChild(ul); }
    c.appendChild(al);

    var g = el('div', 'ad-tiles');
    g.appendChild(tile(o.people.ever_active + ' of ' + GOAL.active, 'Candidates who used Mada', o.people.registered + ' registered, ' + o.people.new_7d + ' this week'));
    g.appendChild(tile(o.people.paying + ' of ' + GOAL.paying, 'Paying customers', pct(o.people.paying, o.people.registered) + ' of everyone registered'));
    g.appendChild(tile(o.people.active_7d, 'Active this week', o.people.active_30d + ' in 30 days'));
    g.appendChild(tile(money(m.cents_30d), 'Sales, last 30 days', 'About ' + money(m.cents_30d - card - ai) + ' after card fees and AI, before coach pay'));
    g.appendChild(tile(pct(iv.scored_30d, iv.started_30d), 'Interviews finished and scored', iv.scored_30d + ' of ' + iv.started_30d + ' in 30 days, ' + failed + ' failed'));
    g.appendChild(tile(money(ai), 'AI cost, last 30 days', cost.call_minutes_30d + ' call minutes, scoring $' + cost.scoring_usd_30d));
    c.appendChild(g);

    c.appendChild(el('h3', null, 'Week by week'));
    c.appendChild(smallTable(['Week of', 'Registered', 'Active', 'Interviews scored', 'Sales'], (o.weeks || []).slice().reverse().map(function (w) { return [day(w.week), w.registered, w.active, w.interviews, w.sales]; })));
    var two = el('div', 'ad-grid'), a = el('div'), b = el('div');
    a.appendChild(el('h3', null, 'Free use'));
    a.appendChild(smallTable(['What', 'People'], [['Saved a readiness report', o.free.readiness_saved], ['Finished a lesson', o.free.lessons_people], ['Took the free interview', o.free.interview_people], ['Then paid', o.free.then_paid + ' (' + pct(o.free.then_paid, o.free.interview_people) + ')']]));
    b.appendChild(el('h3', null, 'Academy'));
    b.appendChild(smallTable(['What', 'Count'], [['Learners in 30 days', o.academy.learners_30d], ['Lessons finished', o.academy.lessons_done], ['Videos finished', o.academy.videos_finished], ['Exercises answered', o.academy.exercises], ['Maths questions', o.academy.maths_questions]]));
    two.appendChild(a); two.appendChild(b); c.appendChild(two);
    c.appendChild(el('h3', null, 'Sales by product'));
    var NAME = (window.MadaPricing || {}).passes || {}, ADD = (window.MadaPricing || {}).addons || {};
    c.appendChild(m.by_plan.length ? smallTable(['Product', 'Sold', 'Of which upgrades', 'Revenue', 'Refunded', 'Free code'], m.by_plan.map(function (p) { return [(NAME[p.plan] || ADD[p.plan] || {}).name || p.plan + ' (no longer sold)', p.sold, p.upgrades, usd(p.cents), p.refunded, p.free_code]; })) : el('p', 'muted', 'No sales yet.'));
    c.appendChild(el('h3', null, 'Kept elsewhere'));
    c.appendChild(smallTable(['What', 'Where'], [['Visits, sources, checkouts opened', 'Google Analytics: page views, and the events checkout_started and purchase_completed'], ['Google searches', 'Search Console'], ['Expert sessions booked directly', 'TidyCal'], ['Satisfaction', 'The beta feedback form'], ['Universities and partners', 'The implementation tracker, Partners tab']]));
    return c;
  }
  function pct(n, d) { return d ? Math.round(100 * n / d) + '%' : '-'; }
  function smallTable(cols, rows) {
    var tb = el('table'), th = el('tr'); cols.forEach(function (c) { th.appendChild(el('th', null, c)); }); var hd = el('thead'); hd.appendChild(th); tb.appendChild(hd);
    var bd = el('tbody'); rows.forEach(function (r) { var tr = el('tr'); r.forEach(function (v) { tr.appendChild(el('td', null, v == null ? '' : String(v))); }); bd.appendChild(tr); }); tb.appendChild(bd);
    var w = el('div', 'ad-table'); w.appendChild(tb); return w;
  }
  function funnelCard() {
    var f = funnel, st = f.steps, c = el('div', 'ad-card');
    c.appendChild(el('h3', null, 'Funnel: sign-up to first interview to paid'));
    c.appendChild(el('p', 'muted', 'Visits and where visitors come from are in Google Analytics. This starts at account creation. Source is where the visitor first arrived from, saved when the account is created (accounts made before 11 Nov show as unknown).'));
    var tl = el('div', 'ad-tiles');
    tl.appendChild(tile(st.signed_up, 'Signed up'));
    tl.appendChild(tile(st.started, 'Started an interview', pct(st.started, st.signed_up) + ' of sign-ups'));
    tl.appendChild(tile(st.scored, 'Got a scored report', pct(st.scored, st.started) + ' of those who started'));
    tl.appendChild(tile(st.paid, 'Paid (single or Practice Pass)', pct(st.paid, st.started) + ' of those who started'));
    tl.appendChild(tile(st.free_used, 'Used the free first interview', st.free_then_paid + ' then paid'));
    c.appendChild(tl);
    c.appendChild(el('h4', null, 'By week of sign-up'));
    c.appendChild(smallTable(['Week of', 'Signed up', 'Started', 'Scored', 'Paid'], (f.by_week || []).map(function (w) { return [day(w.week), w.signed_up, w.started, w.scored, w.paid]; })));
    c.appendChild(el('h4', null, 'By source'));
    c.appendChild(smallTable(['Source', 'Signed up', 'Started', 'Paid'], (f.by_source || []).map(function (x) { return [x.source, x.signed_up, x.started, x.paid]; })));
    c.appendChild(el('h4', null, 'Interview minutes (calls with a recorded length)'));
    c.appendChild(smallTable(['Month', 'Minutes', 'Calls'], (f.minutes_by_month || []).map(function (m) { return [m.month, m.minutes, m.calls_with_length]; })));
    if ((f.pass_minutes_30d || []).length) {
      c.appendChild(el('h4', null, 'Practice Pass minutes, last 30 days (cap 400)'));
      c.appendChild(smallTable(['Account', 'Minutes'], f.pass_minutes_30d.map(function (m) { return [m.email, m.minutes]; })));
    }
    return c;
  }

  function csv(rows, cols) {
    var esc = function (v) { v = String(v == null ? '' : v); if (/^[=+\-@]/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; };
    return [cols].concat(rows).map(function (r) { return r.map(function (v) { return esc(txt(v)); }).join(','); }).join('\n');
  }

  function welcomeBox() {
    var box = el('div', 'ad-card'); box.appendChild(el('h3', null, 'Send the welcome email'));
    box.appendChild(el('p', 'muted', 'Sends the real welcome email from hello@mada-coaching.com to one address, so you can see what new candidates receive.'));
    var row = el('div', 'ad-row'), inp = el('input'); inp.type = 'email'; inp.placeholder = 'name@example.com'; inp.setAttribute('aria-label', 'Send the welcome email to');
    var btn = el('button', 'btn btn-primary btn-sm', 'Send'); btn.type = 'button'; var note = el('p', 'muted'); note.setAttribute('role', 'status');
    btn.addEventListener('click', function () {
      var to = inp.value.trim(); if (!to) return; btn.disabled = true; note.textContent = 'Sending…';
      fetch(url('/functions/v1/admin-welcome-preview'), { method: 'POST', headers: { 'content-type': 'application/json', apikey: KEY, authorization: 'Bearer ' + token }, body: JSON.stringify({ to: to }) })
        .then(function (r) { note.textContent = r.ok ? 'Sent to ' + to + '.' : 'It could not be sent (' + r.status + ').'; btn.disabled = false; }, function () { note.textContent = 'It could not be sent. Check your connection.'; btn.disabled = false; });
    });
    row.appendChild(inp); row.appendChild(btn); box.appendChild(row); box.appendChild(note); return box;
  }

  function draw() {
    clear(app); var t = data.totals || {};
    var top = el('div', 'acct-top mm-top'); top.appendChild(el('span', 'muted', 'Updated ' + when(data.generated_at)));
    var rf = el('button', 'mm-manage', 'Refresh'); rf.type = 'button'; rf.addEventListener('click', load); top.appendChild(rf); app.appendChild(top);

    if (ov) app.appendChild(overviewCard());
    var tiles = el('div', 'ad-tiles');
    tiles.appendChild(tile(t.accounts, 'Accounts', t.new_7d + ' in the last 7 days, ' + t.new_30d + ' in 30'));
    tiles.appendChild(tile(t.verified, 'Verified emails'));
    tiles.appendChild(tile(t.with_profile, 'Profiles completed'));
    tiles.appendChild(tile(t.waitlist, 'Waitlist sign-ups'));
    tiles.appendChild(tile(t.calls, 'AI interviews', t.calls_scored + ' scored, ' + t.calls_failed + ' failed, ' + t.reports_held + ' held'));
    tiles.appendChild(tile(t.single_paid, 'Single interviews bought'));
    tiles.appendChild(tile(t.unlimited_active, 'Practice Pass subscribers'));
    tiles.appendChild(tile(t.maths_active, 'Maths subscribers'));
    tiles.appendChild(tile(usd(t.revenue_cents), 'Single-interview revenue'));
    app.appendChild(tiles);

    var c1 = el('div', 'ad-card'); c1.appendChild(el('h3', null, 'New accounts, last 30 days')); c1.appendChild(spark(data.signups_by_day || [])); app.appendChild(c1);
    if (funnel) app.appendChild(funnelCard());

    var pc = data.profile_counts || {}, ins = el('div', 'ad-card');
    ins.appendChild(el('h3', null, 'Who is applying (from completed profiles)'));
    ins.appendChild(el('p', 'muted', 'Counts from completed profiles. The Profiles tab below lists each one.'));
    var g = el('div', 'ad-grid');
    [['When they expect interviews', pc.timing, LABEL.timing], ['Countries', pc.country], ['Target firms', pc.target_firms], ['Target offices', pc.target_offices], ['Education', pc.education]].forEach(function (x) {
      var d = el('div'); d.appendChild(el('h4', null, x[0])); d.appendChild(bars(x[1], x[2])); g.appendChild(d);
    });
    ins.appendChild(g); app.appendChild(ins);

    var wb = data.waitlist_by_tool || {}, c2 = el('div', 'ad-card'); c2.appendChild(el('h3', null, 'Waitlist by tool')); c2.appendChild(bars(wb, LABEL.tool)); app.appendChild(c2);

    var tabs = el('div', 'ad-tabs'); tabs.setAttribute('role', 'tablist');
    Object.keys(TABS).forEach(function (k) {
      var b = el('button', 'ad-tab' + (k === tab ? ' is-on' : ''), TABS[k].name + ' (' + TABS[k].rows().length + ')'); b.type = 'button'; b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', k === tab ? 'true' : 'false');
      b.addEventListener('click', function () { tab = k; q = ''; draw(); }); tabs.appendChild(b);
    });
    app.appendChild(tabs);
    var def = TABS[tab], all = def.rows(), bar = el('div', 'ad-row'), sin = el('input'); sin.type = 'search'; sin.placeholder = 'Search'; sin.value = q; sin.setAttribute('aria-label', 'Search the table');
    var ex = el('button', 'btn btn-ghost btn-sm', 'Download CSV'); ex.type = 'button';
    ex.addEventListener('click', function () {
      var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv(all, def.cols)], { type: 'text/csv' })); a.download = 'mada-' + tab + '-' + new Date().toISOString().slice(0, 10) + '.csv'; document.body.appendChild(a); a.click(); a.remove();
    });
    bar.appendChild(sin); bar.appendChild(ex); app.appendChild(bar);
    var wrap = el('div', 'ad-table'); app.appendChild(wrap);
    function table() {
      clear(wrap); var rows = all.filter(function (r) { return !q || r.map(txt).join(' ').toLowerCase().indexOf(q) !== -1; });
      var tb = el('table'), th = el('tr'); def.cols.forEach(function (c) { th.appendChild(el('th', null, c)); }); var hd = el('thead'); hd.appendChild(th); tb.appendChild(hd);
      var bd = el('tbody'); rows.slice(0, 300).forEach(function (r) { var tr = el('tr'); r.forEach(function (v) { var td = el('td'); if (v && typeof v === 'object') td.appendChild(rescoreButton(v.rescore)); else td.textContent = v == null ? '' : v; tr.appendChild(td); }); bd.appendChild(tr); }); tb.appendChild(bd); wrap.appendChild(tb);
      wrap.appendChild(el('p', 'muted', rows.length ? 'Showing ' + Math.min(300, rows.length) + ' of ' + rows.length + '.' : 'Nothing matches.'));
    }
    sin.addEventListener('input', function () { q = sin.value.trim().toLowerCase(); table(); }); table();
    app.appendChild(welcomeBox());
  }

  if (!API || !KEY || !S) { say('The dashboard is not available.'); return; }
  S.restore(API, KEY).then(function (s) {
    if (!s) { say('Sign in to My Mada with your coach account, then come back to this page.', ['Sign in at My Mada', HOME]); return; }
    token = s.token; load();
  });
})();
