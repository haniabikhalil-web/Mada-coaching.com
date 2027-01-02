// One case maths question to try without an account (/see-mada/). The questions come from the drills' own engine (maths-engine.js), which is
// loaded only when this card comes into view. Until then, and without JavaScript, the page shows a worked example. Nothing is stored or sent.
(function () {
  'use strict';
  var box = document.getElementById('sample-question');
  if (!box) return;
  var me = document.currentScript || document.querySelector('script[src*="sample-question.js"]');
  // Fixed questions, one per topic, at the easiest level: the same seeds always give the same questions.
  var SET = [['breakeven', 1, 7], ['market', 1, 21], ['mix', 1, 7]], at = 0;

  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  function event(name) { if (window.MadaEvent) window.MadaEvent(name, { context: 'see_mada' }); }

  function show() {
    var M = window.MadaMaths, set = SET.filter(function (s) { return M.TOPICS[s[0]]; }), s = set[at % set.length], q = M.make(s[0], s[1], s[2]);
    while (box.firstChild) box.removeChild(box.firstChild);
    box.appendChild(el('p', 'sm-k', 'Case maths drill \u00b7 ' + q.topicLabel));
    box.appendChild(el('h3', null, q.prompt));
    var form = el('form', 'sm-form'), said = el('p', 'sm-said'); said.setAttribute('role', 'status');
    var input = el('input'); input.type = 'text'; input.inputMode = 'decimal'; input.autocomplete = 'off'; input.id = 'sm-answer';
    var lab = el('label', null, 'Your answer' + (q.unit ? ' (' + q.unit + ')' : '')); lab.htmlFor = 'sm-answer';
    var go = el('button', 'btn btn-primary btn-sm', 'Check'); go.type = 'submit';
    var see = el('button', 'btn btn-ghost btn-sm', 'Show me'); see.type = 'button';
    var row = el('div', 'sm-form-row'); row.appendChild(input); row.appendChild(go); row.appendChild(see);
    form.appendChild(lab); form.appendChild(row); form.appendChild(said); box.appendChild(form);

    function solve(title) {
      input.disabled = true; row.hidden = true; lab.hidden = true; said.textContent = title; said.className = 'sm-said sm-done';
      var ol = el('ol', 'sm-sol'); q.steps.forEach(function (t) { ol.appendChild(el('li', null, t)); }); form.appendChild(ol);
      if (q.tip) form.appendChild(el('p', 'muted small', q.tip));
      at++;
      if (at < set.length) { var nx = el('button', 'btn btn-ghost btn-sm', 'Another question'); nx.type = 'button'; nx.addEventListener('click', function () { show(); document.getElementById('sm-answer').focus(); }); form.appendChild(nx); }
      else form.appendChild(el('p', 'muted small', 'That was the sample. The full set, timed and at three levels, comes with Mada Academy.'));
    }
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var r = M.check(q, input.value);
      if (r.invalid) { said.textContent = 'Enter a number, for example 1,500.'; input.focus(); return; }
      event('sample_question_answered');
      solve(r.ok ? 'Correct.' : 'Not quite. Here is how it works out.');
    });
    see.addEventListener('click', function () { event('sample_question_revealed'); solve('Here is how it works out.'); });
  }
  function load() {
    if (window.MadaMaths) return show();
    var s = document.createElement('script');
    s.src = me.src.replace('sample-question.js', 'maths-engine.js');
    s.onload = function () { try { show(); } catch (e) { if (window.console) console.error('sample question', e); } };   // the worked example stays if it cannot
    document.head.appendChild(s);
  }
  if (!window.IntersectionObserver) return load();
  var io = new IntersectionObserver(function (en) { if (en.some(function (x) { return x.isIntersecting; })) { io.disconnect(); load(); } }, { rootMargin: '300px' });
  io.observe(box);
})();
