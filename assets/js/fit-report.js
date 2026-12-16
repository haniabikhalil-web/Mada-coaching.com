// The fit interview report card. MadaReport.render hands any report of kind "fit_v1" to this. Every string from the report
// is written with textContent, never innerHTML. Links are relative to pages one level under /ai/.
(function () {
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

  function href(a, reportId) {
    var q = [];
    if (a.kind === 'expert') return '../../expert/';
    if (a.kind === 'nour') {
      if (a.question_id) q.push('q=' + encodeURIComponent(a.question_id));
      if (reportId) q.push('report=' + encodeURIComponent(reportId));
      return '../stories/' + (q.length ? '?' + q.join('&') : '');
    }
    q.push('mode=targeted');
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
    add(s, el('span', 'fit-rq-t', q.index + '. ' + q.label), el('span', 'fit-rq-s ' + tone(q.score), num(q.score)));
    d.appendChild(s);
    var body = el('div', 'fit-rq-body');
    add(body, para('The question', q.asked), para('What you said', q.response));
    var table = el('div', 'fit-crit');
    q.criteria.forEach(function (c) {
      var row = el('div', 'fit-crit-r');
      add(row, el('span', null, c.label), bar(c.score, c.label), el('span', 'small muted', c.score === null ? '–' : String(c.score)));
      table.appendChild(row);
    });
    add(body, table, block('What worked', q.worked), block('What to improve', q.improve), block('What was missing', q.missing),
      para('How you handled follow-ups' + (q.follow_ups ? ' (' + q.follow_ups + ' asked)' : ''), q.follow_up_handling),
      block('A stronger structure', q.outline));
    if (q.stronger_answer) add(body, add(el('div', 'fit-block rp-example'), el('span', 'rp-clabel', 'A stronger version, built only from what you said. [Brackets] are for you to fill with true details.'), el('p', null, q.stronger_answer)));
    add(body, block('Follow-ups to rehearse', q.practise_follow_ups));
    if (q.question_id) body.appendChild(actions([{ kind: 'nour', label: 'Work on this with Nour', question_id: q.question_id }, { kind: 'practice', label: 'Practise it again', question_id: q.question_id, competency: q.competencies[0] }], reportId));
    d.appendChild(body);
    return d;
  }

  function render(r, mount, opts) {
    opts = opts || {};
    var reportId = opts.reportId || mount.getAttribute('data-report-id') || new URLSearchParams(location.search).get('id') || '';
    var root = el('div', 'rp fit-report');
    add(root, el('p', 'rp-disclaimer', r.disclaimer), el('h2', null, r.title),
      el('p', 'muted small', r.mode_label + (r.firm_label ? ' · ' + r.firm_label + ' practice setting' : '')));

    var sum = el('div', 'card fit-sum');
    var score = el('div', 'fit-score ' + tone(r.overall));
    add(score, el('b', null, r.overall === null ? '–' : String(r.overall)), el('span', null, 'out of 100'));
    var text = el('div');
    add(text, el('p', 'fit-ready', r.readiness || 'Not scored'), el('p', null, r.summary));
    add(sum, score, text);
    root.appendChild(sum);

    (r.notices || []).forEach(function (n) { root.appendChild(el('p', 'fit-note', n)); });

    var two = el('div', 'fit-two');
    add(two, add(el('div', 'card'), el('h3', null, 'Top strengths'), r.strengths.length ? list(r.strengths) : el('p', 'muted', 'Not enough evidence to name one yet.')),
      add(el('div', 'card'), el('h3', null, 'Improve first'), r.priorities.length ? list(r.priorities.map(function (p) { return p.title; })) : el('p', 'muted', 'No priority stood out.')));
    root.appendChild(two);
    if (r.next_steps.length) root.appendChild(add(el('div', 'card'), el('h3', null, 'Next steps'), list(r.next_steps)));

    root.appendChild(el('h3', 'fit-h', 'Scorecard'));
    var cards = el('div', 'fit-scorecard');
    r.scorecard.forEach(function (c) {
      var card = el('div', 'card');
      var head = el('div', 'fit-row'); add(head, el('strong', null, c.label), el('span', 'rp-score', num(c.score)));
      add(card, head, bar(c.score, c.label), el('p', 'small muted', c.band), c.explanation ? el('p', null, c.explanation) : null);
      (c.evidence || []).forEach(function (e) { card.appendChild(el('blockquote', 'rp-quote', '“' + e.quote + '”')); });
      if (c.recommendation) card.appendChild(add(el('p', 'fit-rec'), el('strong', null, 'Try this: '), document.createTextNode(c.recommendation)));
      cards.appendChild(card);
    });
    root.appendChild(cards);

    root.appendChild(el('h3', 'fit-h', 'Question by question'));
    r.questions.forEach(function (q) { root.appendChild(question(q, reportId)); });

    root.appendChild(el('h3', 'fit-h', 'Communication and delivery'));
    var dl = el('div', 'card');
    var m = r.delivery.measures, stats = el('div', 'fit-stats');
    [[m.answers, 'answers'], [m.words_per_question, 'words per question'], [m.longest_answer_words, 'words in your longest answer'],
      [m.fillers_per_100_words, 'filler words per 100'], m.words_per_minute ? [m.words_per_minute, 'words per minute'] : null].forEach(function (x) {
      if (x) stats.appendChild(add(el('div', 'fit-stat'), el('b', null, String(x[0])), el('span', 'muted small', x[1])));
    });
    dl.appendChild(stats);
    var n = r.delivery.notes;
    if (n) [['Clarity', n.clarity], ['Conciseness', n.conciseness], ['Transitions', n.transitions], ['Repetition', n.repetition], ['Directness', n.directness], ['Handling follow-ups', n.follow_up_handling]]
      .forEach(function (x) { var p = para(x[0], x[1]); if (p) dl.appendChild(p); });
    dl.appendChild(el('p', 'muted small', r.delivery.caveat));
    root.appendChild(dl);

    if (r.plan.length) {
      root.appendChild(el('h3', 'fit-h', 'Your improvement plan'));
      r.plan.forEach(function (p, i) {
        root.appendChild(add(el('div', 'card fit-plan'), el('span', 'tag', 'Priority ' + (i + 1)), el('h3', null, p.title), el('p', null, p.why), actions(p.actions, reportId)));
      });
    }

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
  }

  window.addEventListener('beforeprint', function () {
    Array.prototype.forEach.call(document.querySelectorAll('.fit-report details'), function (d) { d.open = true; });
  });

  window.MadaFitReport = { render: render };
})();
