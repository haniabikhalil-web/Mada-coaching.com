// The fit interview report card. MadaReport.render hands any report of kind "fit_v1" to this. Every string from the report
// is written with textContent, never innerHTML. Links are relative to pages one level under /ai/.
(function () {
  // The database is in Frankfurt. Without this, someone in the Gulf gets a server in Mumbai and every read crosses the world twice.
  function near(p) { return p.indexOf('/functions/') === 0 ? p + '?forceFunctionRegion=eu-central-1' : p; }
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = text;
    return n;
  }
  function add(p) { for (var i = 1; i < arguments.length; i++) if (arguments[i]) p.appendChild(arguments[i]); return p; }
  function list(items, cls) { var ul = el('ul', cls); (items || []).forEach(function (x) { ul.appendChild(el('li', null, x)); }); return ul; }
  function block(title, items) { return items && items.length ? add(el('div', 'fit-block'), el('span', 'rp-clabel', title), list(items)) : null; }
  function para(title, text) { return text ? add(el('div', 'fit-block'), el('span', 'rp-clabel', title), el('p', null, text)) : null; }
  function bar(score, label) {
    var b = el('div', 'fit-meter-bar ' + tone(score)); b.setAttribute('role', 'img');
    b.setAttribute('aria-label', label + ': ' + (score === null ? 'not scored' : score + ' out of 100'));
    var i = el('i'); i.style.width = (score || 0) + '%'; b.appendChild(i);
    return b;
  }
  function tone(s) { return s === null ? 'is-none' : s >= 75 ? 'is-good' : s >= 60 ? 'is-mid' : 'is-low'; }
  function num(s) { return s === null ? 'Not scored' : s + ' / 100'; }
  var BANDS = [[90, 'Exceptional preparation'], [75, 'Strong'], [60, 'Developing'], [40, 'Needs improvement'], [0, 'Significant development required']];
  var COMPETENCY = { strong: 'Strong', adequate: 'Adequate', needs_improvement: 'Needs improvement', not_assessed: 'Not assessed' };
  function tag(text, cls) { return el('span', 'fit-pill' + (cls ? ' ' + cls : ''), text); }
  function duration(secs) { if (!secs) return null; var m = Math.floor(secs / 60); return m ? m + ' min ' + (secs % 60) + ' s' : secs + ' s'; }
  function fold(title, open) {
    var d = el('details', 'card fit-fold'); d.open = !!open;
    d.appendChild(el('summary', null, title));
    var body = el('div', 'fit-fold-body'); d.appendChild(body);
    return { node: d, body: body };
  }
  function table(head, rows) {
    var t = el('table', 'fit-table'), h = el('thead'), tr = el('tr');
    head.forEach(function (x) { var th = el('th', null, x); th.scope = 'col'; tr.appendChild(th); });
    h.appendChild(tr); t.appendChild(h);
    var b = el('tbody');
    rows.forEach(function (r) { var row = el('tr'); r.forEach(function (v) { row.appendChild(v && v.nodeType ? add(el('td'), v) : el('td', null, v === null || v === undefined ? '–' : String(v))); }); b.appendChild(row); });
    t.appendChild(b);
    return add(el('div', 'fit-scroll'), t);
  }

  function href(a, reportId) {
    var q = [];
    if (a.kind === 'expert') return '../../expert/';
    if (a.kind === 'nour' || a.kind === 'guide') {
      if (a.question_id) q.push((a.kind === 'guide' ? 'guide=' : 'q=') + encodeURIComponent(a.question_id));
      if (reportId && a.kind === 'nour') q.push('report=' + encodeURIComponent(reportId));
      return '../stories/' + (q.length ? '?' + q.join('&') : '');
    }
    q.push('mode=' + (a.kind === 'practice' ? 'quick' : 'targeted'));
    if (a.question_id) q.push('q=' + encodeURIComponent(a.question_id));
    if (a.competency) q.push('competency=' + encodeURIComponent(a.competency));
    if (reportId) q.push('report=' + encodeURIComponent(reportId));
    return '../fit-interview/?' + q.join('&');
  }
  function actions(items, reportId) {
    var row = el('div', 'fit-actions');
    items.forEach(function (a, i) { var x = el('a', 'btn btn-sm ' + (i === 0 ? 'btn-primary' : 'btn-ghost'), a.label); x.href = href(a, reportId); row.appendChild(x); });
    return row;
  }

  function question(q, reportId) {
    var d = el('details', 'card fit-rq');
    var s = el('summary');
    add(s, add(el('span', 'fit-rq-t', q.index + '. ' + q.label), el('small', 'fit-rq-a', q.asked)), el('span', 'fit-rq-s ' + tone(q.score), q.status === 'skipped' ? 'Skipped · 0 / 100' : num(q.score)));
    d.appendChild(s);
    var body = el('div', 'fit-rq-body');
    add(body, para('The question', q.asked), para('What you said', q.response));
    if (q.follow_ups.length) {
      var fu = add(el('div', 'fit-block'), el('span', 'rp-clabel', 'Follow-ups and your answers'));
      q.follow_ups.forEach(function (f) { add(fu, el('p', 'fit-fu-q', f.question), el('p', null, f.answer || 'No answer.')); });
      body.appendChild(fu);
    }
    q.criteria.forEach(function (c) {
      var head = add(el('div', 'fit-row'), el('strong', null, c.label), el('span', 'small muted',
        (c.rating === null ? 'not rated' : c.rating + ' / 5') + ' · weight ' + c.weight + '%' + (c.points === null ? '' : ' · ' + c.points + ' points')));
      body.appendChild(add(el('div', 'fit-crit2'), head, el('p', 'small', c.note || c.standard)));
    });
    add(body, block('What worked', q.worked), block('What to improve', q.improve), block('What was missing', q.missing));
    if (q.evidence.length) {
      var ev = add(el('div', 'fit-block'), el('span', 'rp-clabel', 'From your answer'));
      q.evidence.forEach(function (x) { ev.appendChild(el('blockquote', 'rp-quote', '“' + x + '”')); });
      body.appendChild(ev);
    }
    add(body, block('A stronger structure', q.structure));
    if (q.stronger_answer) add(body, add(el('div', 'fit-block rp-example'), el('span', 'rp-clabel', 'A stronger version, built only from what you said. [Brackets] are for you to fill with true details.'), el('p', null, q.stronger_answer)));
    add(body, block('Follow-ups to rehearse', q.practise_follow_ups));
    var acts = [];
    if (q.topic) acts.push({ kind: 'nour', label: 'Refine this with Nour', question_id: q.topic });
    if (q.question_id) acts.push({ kind: 'practice', label: 'Practise this question again', question_id: q.question_id });
    if (acts.length) body.appendChild(actions(acts, reportId));
    d.appendChild(body);
    return d;
  }

  // The report does not carry the candidate's name. The page reads it from their own profile, which only they can read.
  function showName(mount, slot) {
    var host = !mount.getAttribute('data-coach') && mount.closest && mount.closest('[data-api]');
    var S = window.MadaSession, saved = S && S.load && S.load();
    if (!host || !saved || !window.fetch) return;
    var api = host.getAttribute('data-api').replace(/\/+$/, '');
    fetch(api + '/rest/v1/candidate_profiles?select=full_name&limit=1', { headers: { apikey: host.getAttribute('data-key'), authorization: 'Bearer ' + saved.token } })
      .then(function (x) { return x.ok ? x.json() : []; })
      .then(function (rows) { if (rows && rows[0] && rows[0].full_name) slot.textContent = rows[0].full_name + ' · '; }, function () {});
  }

  // Nothing reaches Nour until the candidate asks for it here.
  function nourCard(mount, reportId) {
    var host = !mount.getAttribute('data-coach') && mount.closest && mount.closest('[data-api]');
    if (!host || !reportId || !window.fetch) return null;
    var card = el('div', 'card fit-send');
    var msg = el('p', 'small'); msg.setAttribute('role', 'status');
    var b = el('button', 'btn btn-primary btn-sm', 'Send my development areas to Nour'); b.type = 'button';
    b.addEventListener('click', function () {
      var S = window.MadaSession, saved = S && S.load && S.load();
      if (!saved) { msg.textContent = 'Your sign-in expired. Reload this page and sign in again.'; return; }
      b.disabled = true; msg.textContent = 'Sending…';
      function fail(text) { b.disabled = false; msg.textContent = text || 'That did not work. Please try again.'; }
      fetch(host.getAttribute('data-api').replace(/\/+$/, '') + near('/functions/v1/stories'), {
        method: 'POST', headers: { 'content-type': 'application/json', apikey: host.getAttribute('data-key'), authorization: 'Bearer ' + saved.token },
        body: JSON.stringify({ action: 'send_report', report_id: reportId })
      }).then(function (x) {
        return x.json().catch(function () { return {}; }).then(function (j) {
          if (x.status === 401) return fail('Your sign-in expired. Reload this page and sign in again.');
          if (!x.ok) return fail(j && j.error && j.error.message);
          if (!j.sent || !j.sent.length) { msg.textContent = 'There was nothing new to send.'; return; }
          msg.textContent = 'Nour has them. Open a story to work on it:';
          var ul = el('ul');
          j.sent.forEach(function (x) { var a = el('a', 'fit-textlink', x.question); a.href = '../stories/?story=' + encodeURIComponent(x.story_id); ul.appendChild(add(el('li'), a)); });
          card.appendChild(ul);
        });
      }, function () { fail('Could not reach the service. Check your connection and try again.'); });
    });
    return add(card, el('h3', null, 'Refine your answers with Nour'),
      el('p', 'muted', 'This sends Nour the questions to work on, what you answered in this interview and the feedback. Stories you have approved are not changed.'), b, msg);
  }

  function render(r, mount, opts) {
    opts = opts || {};
    var reportId = opts.reportId || mount.getAttribute('data-report-id') || new URLSearchParams(location.search).get('id') || '';
    var root = el('div', 'rp fit-report');
    var o = r.overview;
    var name = el('span');
    var meta = add(el('p', 'muted small'), name, document.createTextNode([
      o.date ? new Date(o.date).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : null,
      r.mode_label, r.firm_label ? r.firm_label + ' practice setting' : null, o.geography, o.level, o.style,
      duration(o.duration_secs)
    ].filter(Boolean).join(' · ')));
    add(root, el('p', 'rp-disclaimer', r.disclaimer), el('h2', null, r.title), meta);

    var sum = el('div', 'card fit-sum');
    var score = el('div', 'fit-score ' + tone(r.overall));
    add(score, el('b', null, r.overall === null ? '–' : String(r.overall)), el('span', null, 'out of 100'));
    var text = el('div');
    add(text, el('p', 'fit-ready', r.readiness || 'Not scored'), el('p', null, r.summary),
      el('p', 'muted small', o.answered + ' of ' + o.planned + ' main questions answered · ' + o.follow_ups_answered + (o.follow_ups_answered === 1 ? ' follow-up answered' : ' follow-ups answered') +
        (o.skipped ? ' · ' + o.skipped + ' skipped' : '') + (o.not_reached ? ' · ' + o.not_reached + ' not reached' : '')),
      el('p', 'muted small', 'Bands: ' + BANDS.map(function (x, i) { return x[1] + ' ' + x[0] + (i ? ' to ' + (BANDS[i - 1][0] - 1) : ' to 100'); }).reverse().join(' · ')));
    add(sum, score, text);
    root.appendChild(sum);
    (r.notices || []).forEach(function (n) { root.appendChild(el('p', 'fit-note', n)); });

    var two = el('div', 'fit-two');
    var areas = el('ul', 'fit-areas');
    r.development_areas.forEach(function (x) {
      areas.appendChild(add(el('li'), el('strong', null, x.title), tag(x.kind === 'experience' ? 'Experience' : 'Communication'), el('p', null, x.detail)));
    });
    add(two, add(el('div', 'card'), el('h3', null, 'Top strengths'), r.strengths.length ? list(r.strengths) : el('p', 'muted', 'Not enough evidence to name one yet.')),
      add(el('div', 'card'), el('h3', null, 'Improve first'), r.development_areas.length ? areas : el('p', 'muted', 'No development area stood out.')));
    root.appendChild(two);
    if (r.next_step) root.appendChild(add(el('div', 'card'), el('h3', null, 'Your next step'), el('p', null, r.next_step)));

    root.appendChild(el('h3', 'fit-h', 'Scorecard'));
    var cards = el('div', 'fit-scorecard');
    r.scorecard.forEach(function (c) {
      var card = el('div', 'card');
      var head = el('div', 'fit-row'); add(head, el('strong', null, c.label), el('span', 'rp-score', num(c.score)));
      add(card, head, bar(c.score, c.label), el('p', 'small muted', (c.rating === null ? 'Not rated' : 'Average rating ' + c.rating + ' / 5') +
        ' · weight ' + c.weight + '%' + (c.contribution === null ? '' : ' · ' + c.contribution + ' points of the total')), el('p', 'small muted', c.band));
      var more = el('details', 'fit-sub'); more.appendChild(el('summary', null, 'Why, and what to try'));
      add(more, c.explanation ? el('p', null, c.explanation) : null);
      (c.evidence || []).forEach(function (e) { more.appendChild(el('blockquote', 'rp-quote', 'Question ' + e.question_index + ': “' + e.quote + '”')); });
      if (c.recommendation) more.appendChild(add(el('p', 'fit-rec'), el('strong', null, 'Try this: '), document.createTextNode(c.recommendation)));
      card.appendChild(more);
      cards.appendChild(card);
    });
    root.appendChild(cards);

    root.appendChild(el('h3', 'fit-h', 'Question by question'));
    r.questions.forEach(function (q) { root.appendChild(question(q, reportId)); });

    if (r.follow_up_performance.length) {
      var fp = fold('How you handled follow-ups');
      fp.body.appendChild(table(['Asked to', 'Question', 'What happened'], r.follow_up_performance.map(function (f) { return [f.label, f.question_index, f.observation]; })));
      root.appendChild(fp.node);
    }

    var cc = fold('Competency coverage');
    cc.body.appendChild(table(['Competency', 'Result', 'Score', 'Asked'], r.competencies.map(function (c) {
      return [c.label, tag(COMPETENCY[c.status] || c.status, 'is-c-' + c.status), c.score, c.questions];
    })));
    root.appendChild(cc.node);

    var dl = fold('Communication and delivery');
    var m = r.delivery.measures, stats = el('div', 'fit-stats');
    [[m.answers, 'answers'], [duration(m.average_answer_secs), 'average answer'], [m.average_answer_words, 'words per answer'],
      [m.long_answers.length, 'long answers'], [m.short_answers.length, 'short answers'], [m.fillers_per_100_words, 'filler words per 100'],
      [m.words_per_minute, 'words per minute']].forEach(function (x) {
      if (x[0] !== null && x[0] !== undefined) stats.appendChild(add(el('div', 'fit-stat'), el('b', null, String(x[0])), el('span', 'muted small', x[1])));
    });
    dl.body.appendChild(stats);
    if (m.repeated.length) dl.body.appendChild(para('Phrases you repeated', m.repeated.map(function (x) { return '“' + x.phrase + '” (' + x.count + ')'; }).join(', ')));
    var n = r.delivery.notes;
    if (n) [['Clarity', n.clarity], ['Conciseness', n.conciseness], ['Transitions', n.transitions], ['Repetition', n.repetition], ['Directness', n.directness]]
      .forEach(function (x) { var p = para(x[0], x[1]); if (p) dl.body.appendChild(p); });
    dl.body.appendChild(el('p', 'muted small', r.delivery.caveat));
    root.appendChild(dl.node);

    if (r.plan.length) {
      root.appendChild(el('h3', 'fit-h', r.plan.length > 1 ? 'Your improvement plan' : 'What to work on next'));
      r.plan.forEach(function (p, i) {
        root.appendChild(add(el('div', 'card fit-plan'), r.plan.length > 1 ? el('span', 'tag', 'Priority ' + (i + 1)) : null, el('h3', null, p.title), el('p', null, p.why), actions(p.actions, reportId)));
      });
    }
    var send = nourCard(mount, reportId);
    if (send) root.appendChild(send);

    var how = el('details', 'fit-sub');
    add(how, el('summary', null, 'How this was scored'), el('p', 'muted small', r.method));
    root.appendChild(how);
    if (window.print) {
      var pb = el('button', 'btn btn-outline rp-print', 'Save or print as PDF'); pb.type = 'button';
      pb.addEventListener('click', function () { window.print(); });
      root.appendChild(pb);
    }

    while (mount.firstChild) mount.removeChild(mount.firstChild);
    mount.appendChild(root);
    showName(mount, name);
  }

  window.addEventListener('beforeprint', function () {
    Array.prototype.forEach.call(document.querySelectorAll('.fit-report details'), function (d) { d.open = true; });
  });

  window.MadaFitReport = { render: render };
})();
