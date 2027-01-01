// My Mada, the preparation hub: one next step, then where the candidate stands at each stage of Assess, Learn, Practise, Review, Improve.
//
// It builds nothing new on the server. It reads what five existing functions already return (learn-state, readiness, stories, interview-insights
// and the reports My Mada has loaded) and puts them in one place. It loads after the pass and the purchases are on screen, so a slow or failing
// answer here never holds those up: that line says it could not be read, and the rest stands.
//
// summarise() and next() are plain functions of their input, so tests/my_hub.test.js checks the advice without a browser.
(function (root) {
  'use strict';

  function num(x) { return typeof x === 'number' && isFinite(x); }
  function byDate(a, b) { return String(b.released_at || '').localeCompare(String(a.released_at || '')); }
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : many); }

  // ---------------------------------------------------------------- the facts
  // raw: { prep, balance, reports, maths, learn, readiness, stories, insights }. Each is the function's own answer, or null when it could not be read.
  function summarise(raw) {
    var s = {}, p = raw.prep || {}, on = !!p.active, open = on ? (p.open || { academy: 1, mocks: 1, stories: 1 }) : {};
    var bal = raw.balance || {};
    s.pass = { on: on, academy: !!open.academy, mocks: !!open.mocks, left: on && num(p.interviewsLeft) ? p.interviewsLeft : null, unlimited: on && !!p.unlimited,
      days: on && p.expiresAt ? Math.max(0, Math.ceil((new Date(p.expiresAt) - (raw.now || Date.now())) / 86400000)) : null, depth: p.depth || null,
      coach: (p.coach && p.coach.left) || 0, coachTaken: (p.coach && p.coach.taken) || 0 };
    s.canInterview = s.pass.unlimited || (s.pass.mocks && (s.pass.left === null || s.pass.left > 0)) || bal.credits > 0 || !!bal.free_first || !!raw.subscriber;
    s.credits = s.pass.mocks ? 0 : bal.credits || 0;
    s.free = !!bal.free_first && !s.pass.mocks && !(bal.credits > 0);

    var reps = raw.reports === null || raw.reports === undefined ? null : raw.reports.filter(function (r) { return r && r.report; }).slice().sort(byDate);
    s.reportsKnown = reps !== null; reps = reps || [];
    var isFit = function (r) { return r.report.kind === 'fit_v1' || r.report.product === 'fit'; };
    var cases = reps.filter(function (r) { return !isFit(r); }), fits = reps.filter(isFit), last = reps[0] || null;
    s.cases = cases.length; s.fits = fits.length; s.total = reps.length;
    s.trend = cases.slice().reverse().map(function (r) { return r.report.overall; }).filter(num);
    s.lastCase = cases[0] && num(cases[0].report.overall) ? cases[0].report.overall : null;
    s.lastFit = fits[0] && num(fits[0].report.overall) ? fits[0].report.overall : null;
    s.last = last && { id: last.id, at: last.released_at, title: String(last.report.title || 'Your report').replace(/^(Case|Fit) interview report: /, ''), fit: isFit(last),
      todo: last.report.next_practice_action || (last.report.plan && last.report.plan[0] && (last.report.plan[0].focus || last.report.plan[0].title)) || '' };
    var study = (cases[0] && cases[0].study) || [];
    s.study = study.filter(function (x) { return x && x.lessons && x.lessons.length; }).map(function (x) { return { skill: x.label, score: x.score, lesson: x.lessons[0] }; });
    s.lastCaseAt = cases[0] ? cases[0].released_at : null;

    var L = raw.learn;
    s.learnKnown = !!(L && L.modules);
    if (s.learnKnown) {
      var all = (L.modules || []).concat(L.extraLessons || []);
      s.lessons = all.length; s.lessonsDone = all.filter(function (m) { return m.completed; }).length;
      var nx = all.filter(function (m) { return !m.completed && !m.locked; })[0];
      s.nextLesson = nx ? { key: nx.key, title: nx.title, minutes: nx.minutes } : null;
      s.full = !!(L.entitlement && L.entitlement.full);
    }
    var M = raw.maths && Array.isArray(raw.maths.attempts) ? raw.maths.attempts : null;
    s.maths = M ? { n: M.length, pct: M.length ? Math.round(100 * M.filter(function (x) { return x.ok; }).length / M.length) : null } : null;

    var R = raw.readiness;
    s.readinessKnown = !!R;
    s.readiness = R && R.latest && R.latest.scores ? { at: R.latest.completedAt, interview: R.latest.scores.headline.interview.score, application: R.latest.scores.headline.application.score,
      first: (R.latest.roadmap && R.latest.roadmap.priorities && R.latest.roadmap.priorities[0] || {}).label || '' } : null;
    s.readinessOpen = !!(R && R.inProgress);

    var S = raw.stories;
    s.storiesKnown = !!(S && Array.isArray(S.stories));
    var st = s.storiesKnown ? S.stories.filter(function (x) { return !x.archived; }) : [];
    s.stories = st.length; s.storiesReady = st.filter(function (x) { return x.approved; }).length;
    s.storiesFree = S && S.access && !S.access.full ? S.access.free_stories_left || 0 : null;

    var I = raw.insights, bc = I && I.me && I.me.by_competency || [];
    s.skills = bc.filter(function (c) { return num(c.latest); }).map(function (c) { return { label: c.label, first: c.first, latest: c.latest }; });
    s.focus = I && I.next_focus ? I.next_focus : null;
    s.change = I && I.me && num(I.me.improvement) ? I.me.improvement : null;
    return s;
  }

  // ---------------------------------------------------------------- the next step
  // In order: know where you stand, take a first interview, fix what the last report named, then practise again. The first that applies is the step;
  // the next two are offered under it. Nothing is ever suggested that this person cannot open without paying, except when nothing else is left.
  function next(s, url) {
    var out = [];
    function add(id, title, why, cta, href) { if (!out.some(function (x) { return x.id === id; })) out.push({ id: id, title: title, why: why, cta: cta, href: href }); }
    var fix = s.study && s.study[0], lesson = function (k) { return url.learn + '?lesson=' + encodeURIComponent(k); };
    var ending = s.pass.on && s.pass.days !== null && s.pass.days <= 14;

    if (s.readinessOpen) add('readiness', 'Finish your readiness check', 'You have started it. Your answers are saved, and the report says what to work on first.', 'Carry on', url.readiness);
    if (s.reportsKnown && !s.total && s.readinessKnown && !s.readiness && !s.readinessOpen) add('readiness', 'Find out where you stand', 'Ten minutes on your applications, cases and fit. It tells you what to work on first, so the rest of your time goes to the right place.', 'Take the readiness check', url.readiness);
    if (s.reportsKnown && !s.cases && s.canInterview) add('first', s.free ? 'Take your free interview' : 'Take your first interview', (s.readiness ? 'Your readiness scores come from your own answers. ' : '') + 'One scored case shows how you really perform, and everything after can be measured against it.', s.free ? 'Start the free interview' : 'Start an interview', url.start);
    if (fix && fix.lesson && fix.lesson.open !== false) add('study', 'Study ' + fix.lesson.title, fix.skill + ' scored ' + fix.score + ' out of 5 in your last case. This lesson covers it' + (fix.lesson.minutes ? ', in about ' + fix.lesson.minutes + ' minutes' : '') + '.', 'Open the lesson', lesson(fix.lesson.key));
    if (ending && s.canInterview && s.pass.left > 0) add('ending', 'Use your last interviews', 'Your pass ends in ' + plural(s.pass.days, 'day', 'days') + ' and you have ' + plural(s.pass.left, 'interview', 'interviews') + ' left.', 'Start an interview', url.start);
    if (s.pass.coach > 0 && s.cases >= 2) add('coach', 'Ask for an expert session', 'You have ' + plural(s.pass.coach, 'session', 'sessions') + ' in your pass, and enough reports for a coach to work from.', 'Go to your sessions', '#mm-plan-h');
    if (s.cases && s.canInterview) add('again', s.focus ? 'Take a ' + String(s.focus.label).toLowerCase() + ' case' : 'Take another case', s.focus ? s.focus.reason : 'See whether what you have worked on since your last report holds up under pressure.', 'Start an interview', url.start);
    if (s.storiesKnown && !s.storiesReady && (s.storiesFree === null || s.storiesFree > 0 || s.stories)) add('stories', s.stories ? 'Finish your story' : 'Build your first story', 'Fit questions come up in every process. Nour helps you turn one experience into an answer you can use.', s.stories ? 'Open My Stories' : 'Build a story', url.stories);
    if (s.learnKnown && s.nextLesson) add('lesson', (s.lessonsDone ? 'Next lesson: ' : 'Start with ') + s.nextLesson.title, s.lessonsDone ? 'You have finished ' + plural(s.lessonsDone, 'lesson', 'lessons') + '. Carry on where you left off.' : 'The first lessons are free and show how a case works.', 'Open the lesson', lesson(s.nextLesson.key));
    if (s.pass.on && s.pass.mocks && !s.canInterview) add('more', 'Add interviews', 'You have used the interviews in your pass. Five or ten more can be added below, and your lessons and reports stay open.', 'See the options', '#mm-plan-h');
    if (!out.length || (!s.pass.on && !s.canInterview && !(s.nextLesson))) add('pass', 'Keep going with a pass', 'You have used what is free. A pass opens every lesson, and the larger ones add interviews and your stories.', 'See prices', url.pricing);
    return out.slice(0, 3);
  }

  var api = { summarise: summarise, next: next };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }

  // ---------------------------------------------------------------- drawing
  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined && text !== null) n.textContent = text; return n; }
  function link(text, href, cls, id) { var a = el('a', cls, text); a.href = href; if (id) a.addEventListener('click', function () { if (root.MadaEvent) root.MadaEvent('hub_step_opened', { context: 'my_mada', kind: id }); }); return a; }
  function date(iso) { var d = new Date(iso); return isNaN(d) ? '' : d.toLocaleDateString(undefined, { day: 'numeric', month: 'long' }); }

  function spark(vals) {
    var NS = 'http://www.w3.org/2000/svg', w = 132, h = 36, n = vals.length, s = document.createElementNS(NS, 'svg');
    s.setAttribute('viewBox', '0 0 ' + w + ' ' + h); s.setAttribute('class', 'hb-spark'); s.setAttribute('role', 'img');
    s.setAttribute('aria-label', 'Case scores out of 5, oldest first: ' + vals.join(', '));
    var pts = vals.map(function (v, i) { return [n === 1 ? w / 2 : 5 + i * (w - 10) / (n - 1), h - 5 - (v - 1) / 4 * (h - 10)]; });
    var l = document.createElementNS(NS, 'polyline'); l.setAttribute('points', pts.map(function (p) { return p.join(','); }).join(' ')); s.appendChild(l);
    var c = document.createElementNS(NS, 'circle'), e = pts[n - 1]; c.setAttribute('cx', e[0]); c.setAttribute('cy', e[1]); c.setAttribute('r', 4); s.appendChild(c);
    return s;
  }
  function bar(done, all, label) {
    var b = el('div', 'mm-bar hb-bar'); b.setAttribute('role', 'progressbar'); b.setAttribute('aria-label', label); b.setAttribute('aria-valuemin', '0'); b.setAttribute('aria-valuemax', String(all)); b.setAttribute('aria-valuenow', String(done));
    var i = el('i'); i.style.width = (all ? Math.round(100 * done / all) : 0) + '%'; b.appendChild(i); return b;
  }
  function row(stage, fact, more, visual, cta) {
    var li = el('li', 'hb-row'); li.appendChild(el('p', 'hb-stage', stage));
    var d = el('div', 'hb-fact'); d.appendChild(el('b', null, fact)); if (more) d.appendChild(typeof more === 'string' ? el('span', null, more) : more); li.appendChild(d);
    var v = el('div', 'hb-vis'); if (visual) v.appendChild(visual); li.appendChild(v);
    var c = el('div', 'hb-act'); if (cta) c.appendChild(cta); li.appendChild(c); return li;
  }

  function stepPanel(steps) {
    var s = steps[0], box = el('section', 'hb-next'); box.setAttribute('aria-labelledby', 'hb-next-h');
    var t = el('div'); t.appendChild(el('p', 'hb-k', 'Your next step')); var h = el('h2', null, s.title); h.id = 'hb-next-h'; t.appendChild(h); t.appendChild(el('p', null, s.why)); box.appendChild(t);
    var a = el('div', 'hb-next-a'); a.appendChild(link(s.cta, s.href, 'btn btn-light', s.id)); box.appendChild(a);
    if (steps.length > 1) {
      var or = el('p', 'hb-or'); or.appendChild(document.createTextNode('Or: '));
      steps.slice(1).forEach(function (x, i) { if (i) or.appendChild(document.createTextNode(' \u00b7 ')); or.appendChild(link(x.title, x.href, null, x.id)); }); box.appendChild(or);
    }
    return box;
  }

  // What is left, in one line under the step. The whole of it, with the ways to add more, is the pass panel further down.
  function left(p) {
    if (!p || !p.active) return null;
    var MP = (root.MadaPricing || {}).passes || {}, d = Math.max(1, Math.ceil((new Date(p.expiresAt) - Date.now()) / 86400000)), bits = [plural(d, 'day', 'days') + ' left, until ' + date(p.expiresAt)];
    if (p.unlimited) bits.push('interviews within fair use'); else if (num(p.interviewsLeft) && (!p.open || p.open.mocks)) bits.push(plural(p.interviewsLeft, 'interview', 'interviews') + ' left');
    if (p.minutesTotal > 0) { var m = Math.max(0, Math.floor(p.minutesLeft || 0)), h = Math.floor(m / 60); bits.push((h ? h + ' h ' : '') + (m % 60) + ' min with Nour left'); }
    if (p.coach && p.coach.left > 0) bits.push(plural(p.coach.left, 'expert session', 'expert sessions') + ' left');
    var el_ = el('p', 'hb-have'); el_.appendChild(el('b', null, (MP[p.plan] || {}).name || p.planName || 'Your pass')); bits.forEach(function (b) { el_.appendChild(el('span', null, b)); }); el_.appendChild(link('Details and extras', '#mm-plan-h', null, 'plan'));
    return el_;
  }

  function progress(s, url) {
    var sec = el('section', 'hb'); sec.setAttribute('aria-labelledby', 'hb-h');
    var h = el('h2', null, 'Where you are'); h.id = 'hb-h'; sec.appendChild(h);
    var ul = el('ul', 'hb-rows'), no = 'We could not read this just now. Refresh in a minute.';
    var go = function (t, href, id) { return link(t, href, 'link-more', id); };

    var r = s.readiness;
    ul.appendChild(!s.readinessKnown ? row('Assess', 'Readiness check', no)
      : r ? row('Assess', 'Interviews ' + (r.interview === null ? 'not scored' : r.interview + ' of 100') + ', applications ' + (r.application === null ? 'not scored' : r.application + ' of 100'), 'Checked on ' + date(r.at) + (r.first ? '. First priority: ' + r.first.toLowerCase() : '') + '.', null, go('See my results', url.readiness, 'readiness'))
      : row('Assess', s.readinessOpen ? 'Readiness check started' : 'Readiness check not taken', 'Ten minutes, free.', null, go(s.readinessOpen ? 'Carry on' : 'Take it', url.readiness, 'readiness')));

    var m = s.maths && s.maths.n ? plural(s.maths.n, 'maths question', 'maths questions') + ' answered, ' + s.maths.pct + '% right.' : 'No case maths yet.';
    ul.appendChild(!s.learnKnown ? row('Learn', 'Mada Academy', no)
      : row('Learn', s.lessonsDone + ' of ' + plural(s.lessons, 'lesson', 'lessons') + ' finished', (s.nextLesson ? 'Next: ' + s.nextLesson.title + '. ' : s.full ? '' : 'You have read the free lessons. ') + m, bar(s.lessonsDone, s.lessons, 'Lessons finished'), go('Open the Academy', url.learn, 'academy')));
    if (s.learnKnown) ul.lastChild.querySelector('.hb-act').appendChild(go('Case maths', url.maths, 'maths'));

    if (!s.reportsKnown) ul.appendChild(row('Practise', 'Interviews', no));
    else {
      var bits = []; if (s.cases) bits.push(plural(s.cases, 'case', 'cases')); if (s.fits) bits.push(plural(s.fits, 'fit interview', 'fit interviews'));
      var sc = []; if (s.lastCase !== null) sc.push('Last case ' + s.lastCase.toFixed(1) + ' of 5' + (s.change ? ', ' + (s.change > 0 ? 'up ' : 'down ') + Math.abs(s.change).toFixed(1) + ' since your first' : '')); if (s.lastFit !== null) sc.push('last fit ' + Math.round(s.lastFit) + ' of 100');
      if (s.credits) sc.push(plural(s.credits, 'interview', 'interviews') + ' ready to use');
      ul.appendChild(row('Practise', bits.length ? bits.join(' and ') : 'No interviews yet', sc.length ? sc.join('; ') + '.' : s.free ? 'Your first one is free.' : 'Your scores will show here.', s.trend.length > 1 ? spark(s.trend.slice(-12)) : null, go(s.canInterview ? 'Start an interview' : 'See options', s.canInterview ? url.start : url.pricing, 'interview')));
      if (s.canInterview && !s.free && url.fit) ul.lastChild.querySelector('.hb-act').appendChild(go('Fit interview', url.fit, 'fit'));
      ul.appendChild(s.last ? row('Review', s.last.title, s.last.todo ? 'To work on: ' + (s.last.todo.length > 170 ? s.last.todo.slice(0, 167).replace(/\s+\S*$/, '') + '\u2026' : s.last.todo) : 'Your latest report, from ' + date(s.last.at) + '.', null, go('Read the report', url.report + '?id=' + encodeURIComponent(s.last.id), 'report'))
        : row('Review', 'No report yet', 'You get one after each interview you finish.', null, go('See a sample', url.sample, 'sample')));
      if (s.total > 1) ul.lastChild.querySelector('.hb-act').appendChild(go('All reports', url.reports, 'reports'));
    }

    if (s.skills.length) {
      var g = el('ul', 'hb-skills');
      s.skills.forEach(function (k) { var li = el('li'); li.appendChild(el('span', null, k.label)); li.appendChild(bar(k.latest, 5, k.label + ', out of 5')); li.appendChild(el('b', null, k.latest + (num(k.first) && k.first !== k.latest ? ' (was ' + k.first + ')' : ''))); g.appendChild(li); });
      var im = row('Improve', 'Your skills, out of 5', g, null, go('See progress', url.reports, 'skills')); im.className += ' hb-wide'; ul.appendChild(im);
    } else if (s.study.length) {
      ul.appendChild(row('Improve', 'Lessons from your last report', s.study.map(function (x) { return x.lesson.title + ' (' + x.skill.toLowerCase() + ')'; }).join(', ') + '.', null, go('Open the first', url.learn + '?lesson=' + encodeURIComponent(s.study[0].lesson.key), 'study')));
    }
    ul.appendChild(!s.storiesKnown ? row('Fit stories', 'My Stories', no)
      : row('Fit stories', s.stories ? s.storiesReady + ' ready, ' + (s.stories - s.storiesReady) + ' in progress' : 'No stories yet', 'Answers built from your own experience, with Nour.', null, go(s.stories ? 'Open My Stories' : 'Build one', url.stories, 'stories')));
    ul.appendChild(row('Mada Experts', s.pass.coach ? plural(s.pass.coach, 'session', 'sessions') + ' to use' : 'A person, when you want one', s.pass.coach ? 'Ask for a time under your pass, below.' : 'For your CV, a live mock, or an offer. Booked sessions are confirmed by email and are not shown here.', null, s.pass.coach ? go('Ask for a session', '#mm-plan-h', 'coach') : go('Book a session', url.expert, 'expert')));
    sec.appendChild(ul); return sec;
  }

  // o: { host, url, call(function name, body) -> promise of {ok, data}, have: {prep, balance, reports, maths, subscriber} }
  api.mount = function (o) {
    var body = function (r) { return r && r.ok ? r.data : null; };
    var wait = el('p', 'muted hb-wait', 'Working out your next step\u2026'); wait.setAttribute('role', 'status'); o.host.appendChild(wait);
    Promise.all([
      o.call('learn-state', { action: 'get' }), o.call('readiness', { action: 'state' }), o.call('stories', { action: 'overview' }), o.call('interview-insights', {})
    ]).then(function (r) {
      var raw = o.have; raw.learn = body(r[0]); raw.readiness = body(r[1]); raw.stories = body(r[2]); raw.insights = body(r[3]);
      var s = summarise(raw), steps = next(s, o.url);
      while (o.host.firstChild) o.host.removeChild(o.host.firstChild);
      o.host.appendChild(stepPanel(steps)); var lf = left(raw.prep); if (lf) o.host.appendChild(lf); o.host.appendChild(progress(s, o.url));
      if (root.MadaEvent) root.MadaEvent('hub_step_shown', { context: 'my_mada', kind: steps[0].id });
    }).then(null, function (e) {
      if (root.console) console.error('My Mada hub', e);
      wait.textContent = 'We could not work out your next step just now. Everything you have is still here.';
      while (o.host.firstChild) o.host.removeChild(o.host.firstChild);
      o.host.appendChild(wait);
      // The ways in that only the hub offers, so nobody loses their reports to an error here.
      var b = el('div', 'btn-row hb-fallback');
      [['My reports', o.url.reports], ['Mada Academy', o.url.learn], ['My Stories', o.url.stories], ['Readiness check', o.url.readiness], ['Mada Experts', o.url.expert], ['Start an interview', o.url.start]].forEach(function (x) { b.appendChild(link(x[0], x[1], 'btn btn-ghost btn-sm')); });
      o.host.appendChild(b);
      if (root.MadaEvent) root.MadaEvent('page_problem', { stage: 'hub_failed', context: 'my_mada' });
    });
  };
  root.MadaHub = api;
})(typeof window !== 'undefined' ? window : globalThis);
