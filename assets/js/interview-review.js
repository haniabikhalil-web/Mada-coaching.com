// The interview review on a report (Pro and Complete): the call as a few moments, in order, and a second try at the answers that cost points.
// The server decides who can open it (interview-review); this only draws what it sends. Every string goes in with textContent.
(function () {
  var MIN = 40, MAX = 1500, WAIT = 4000, TRIES = 45;   // 45 looks, 4 seconds apart: three minutes

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = text;
    return n;
  }
  function clock(s) { s = Math.round(s); return Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2); }
  function part(label, text, cls) {
    var b = el('div', 'rp-cpart' + (cls ? ' ' + cls : ''));
    b.appendChild(el('span', 'rp-clabel', label));
    b.appendChild(el('p', null, text));
    return b;
  }

  var VERDICT = { stronger: ['Stronger than before', 'rp-good'], about_the_same: ['About the same', 'rp-help'], weaker: ['The first answer was stronger', 'rp-work'] };
  function outcome(r) {
    var v = VERDICT[r.result && r.result.verdict];
    if (!v) return null;
    var b = el('div', 'iv-try');
    b.appendChild(el('span', 'rp-badge ' + v[1], v[0]));
    b.appendChild(el('blockquote', 'rp-quote', '\u201c' + r.answer + '\u201d'));
    if (r.result.better_now) b.appendChild(part('What improved', r.result.better_now));
    if (r.result.still_missing) b.appendChild(part('What to work on', r.result.still_missing));
    return b;
  }

  // ask(body) -> Promise of { status, body }. Returned once and kept by the page, because the report around it is drawn twice.
  function create(id, ask) {
    var box = el('section', 'card iv'), body = el('div');
    box.setAttribute('aria-labelledby', 'iv-h');
    var h = el('h3', null, 'Your interview, moment by moment'); h.id = 'iv-h';
    box.appendChild(h);
    box.appendChild(body);
    closed();
    return box;

    function show() { while (body.firstChild) body.removeChild(body.firstChild); for (var i = 0; i < arguments.length; i++) if (arguments[i]) body.appendChild(arguments[i]); }
    function status(text) { var p = el('p', 'muted', text); p.setAttribute('role', 'status'); return p; }

    function closed(msg) {
      var b = el('button', 'btn btn-primary', msg ? 'Try again' : 'Open the interview review'); b.type = 'button';
      b.addEventListener('click', function () { waiting(); look(0); });
      show(el('p', null, 'The answers that decided this interview: what you said, what it cost you and what to say instead. Then try them again.'), msg ? status(msg) : null, b);
    }
    function waiting() {
      var w = el('div', 'mada-loader'), ring = el('div', 'mada-loader-ring'); ring.setAttribute('aria-hidden', 'true');
      w.appendChild(ring); w.appendChild(status('Going back through your interview. The first time takes about a minute.'));
      show(w);
    }
    function look(n) {
      ask({ action: 'open', id: id }).then(function (r) {
        if (r.status === 200 && r.body && r.body.review) return draw(r.body);
        if (r.status === 202 && n < TRIES) return setTimeout(function () { look(n + 1); }, WAIT);
        var code = r.body && r.body.error && r.body.error.code;
        if (code === 'too_old' || code === 'not_a_case' || code === 'not_in_pass') return show(status(r.body.error.message));
        closed(r.status === 202 ? 'This is taking longer than usual. Try again in a few minutes.' : 'We could not open the review. Your report is not affected.');
      }, function () { closed('We could not reach the review. Check your connection and try again.'); });
    }

    function draw(d) {
      var ol = el('ol', 'iv-line');
      d.review.moments.forEach(function (m, n) {
        try { ol.appendChild(moment(m, n, d)); } catch (e) { if (window.console) console.error('a moment could not be drawn', e); }
      });
      show(el('p', 'iv-sum', d.review.summary), ol);
    }

    function moment(m, n, d) {
      var li = el('li', 'iv-m iv-' + (m.kind === 'strong' ? 'strong' : 'costly')), head = el('div', 'iv-head');
      head.appendChild(el('span', 'rp-badge ' + (m.kind === 'strong' ? 'rp-good' : 'rp-help'), m.kind === 'strong' ? 'Strong moment' : 'Cost you'));
      head.appendChild(el('span', 'iv-meta', (typeof m.at === 'number' ? clock(m.at) + ' \u00b7 ' : '') + m.skill));
      li.appendChild(head);
      li.appendChild(el('h4', null, m.title));
      if (m.asked) li.appendChild(part('You were asked', m.asked));
      var said = el('div', 'rp-cpart'); said.appendChild(el('span', 'rp-clabel', 'You said')); said.appendChild(el('blockquote', 'rp-quote', '\u201c' + m.said + '\u201d'));
      li.appendChild(said);
      li.appendChild(el('p', null, m.what_happened));
      li.appendChild(part(m.kind === 'strong' ? 'What it earned you' : 'What it cost you', m.effect));
      if (m.kind === 'costly' && m.question) li.appendChild(again(m, n, d));
      if (m.better_answer) {
        var more = el('details', 'rp-coach'); more.appendChild(el('summary', null, 'See a stronger answer'));
        var inner = el('div', 'rp-coach-body'); inner.appendChild(part('For example', m.better_answer, 'rp-example')); more.appendChild(inner);
        li.appendChild(more);
      }
      return li;
    }

    // A written second answer. The stronger answer stays folded below it, so that the first try is the candidate's own.
    function again(m, n, d) {
      var wrap = el('div', 'iv-again'), done = (d.retries || []).filter(function (r) { return r.moment === n; }), left = d.tries - done.length;
      done.forEach(function (r) { var o = outcome(r); if (o) wrap.appendChild(o); });
      var foot = el('div'); wrap.appendChild(foot);
      offer();
      return wrap;

      function offer() {
        while (foot.firstChild) foot.removeChild(foot.firstChild);
        if (left <= 0) { foot.appendChild(el('p', 'muted', 'You have used both tries for this answer.')); return; }
        var b = el('button', 'btn btn-ghost', done.length ? 'Try once more' : 'Try this answer again'); b.type = 'button';
        b.addEventListener('click', form);
        foot.appendChild(b);
      }
      function form() {
        while (foot.firstChild) foot.removeChild(foot.firstChild);
        var f = el('form', 'iv-form'), lab = el('label', null, m.question), t = el('textarea'), key = 'iv-a' + n, count = el('span', 'muted', '0 / ' + MAX);
        lab.htmlFor = key; t.id = key; t.rows = 6; t.maxLength = MAX; t.placeholder = 'Write what you would say now.';
        var row = el('div', 'iv-row'), send = el('button', 'btn btn-primary', 'Check my answer'), note = el('p', 'muted'); send.type = 'submit'; note.setAttribute('role', 'status');
        t.addEventListener('input', function () { count.textContent = t.value.length + ' / ' + MAX; });
        row.appendChild(send); row.appendChild(count);
        [lab, t, row, note].forEach(function (x) { f.appendChild(x); });
        f.addEventListener('submit', function (e) {
          e.preventDefault();
          if (send.disabled) return;
          var a = t.value.trim();
          if (a.length < MIN) { note.textContent = 'Write a little more: at least ' + MIN + ' characters.'; return; }
          send.disabled = true; note.textContent = 'Comparing it with your first answer\u2026';
          ask({ action: 'retry', id: id, moment: n, answer: a }).then(function (r) {
            if (r.status !== 200 || !r.body || !r.body.result) {
              send.disabled = false;
              var code = r.body && r.body.error && r.body.error.code;
              if (code === 'no_tries_left') { left = 0; return offer(); }
              note.textContent = 'We could not check your answer. It did not use up a try.';
              return;
            }
            var mine = { moment: n, answer: a, result: r.body.result }, o = outcome(mine);
            done.push(mine); (d.retries = d.retries || []).push(mine); left = r.body.left;
            if (o) { wrap.insertBefore(o, foot); o.tabIndex = -1; o.focus(); }
            offer();
          }, function () { send.disabled = false; note.textContent = 'We could not reach Mada. Your answer is still here: try again.'; });
        });
        foot.appendChild(f);
        t.focus();
      }
    }
  }

  window.MadaReview = { create: create };
})();
