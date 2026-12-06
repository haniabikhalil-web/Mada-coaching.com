// Homepage: the continuous improvement cycle and the "where are you in your journey" picker.
// Both work without JavaScript as plain content; this adds the selection. Nothing here fetches or stores anything;
// a chosen stage or starting point is reported to analytics as a label only, through track.js.
(function () {
  'use strict';

  // ---------------------------------------------------------------- the improvement cycle
  var ring = document.querySelector('.cy-ring');
  var panel = document.getElementById('cy-panel');
  if (ring && panel) {
    var tabs = [].slice.call(ring.querySelectorAll('.cy-node'));
    var bodies = [].slice.call(panel.querySelectorAll('.cy-body'));
    var show = function (stage, focus) {
      tabs.forEach(function (t) {
        var on = t.getAttribute('data-stage') === stage;
        t.setAttribute('aria-selected', on ? 'true' : 'false');
        t.tabIndex = on ? 0 : -1;
        t.classList.toggle('is-on', on);
        if (on && focus) t.focus();
      });
      bodies.forEach(function (b) { b.hidden = b.getAttribute('data-stage') !== stage; });
    };
    tabs.forEach(function (t, i) {
      t.addEventListener('click', function () {
        ring.classList.add('is-touched');
        show(t.getAttribute('data-stage'));
        if (window.MadaTrack) window.MadaTrack('cycle_stage', { value_label: t.getAttribute('data-stage') });
      });
      t.addEventListener('keydown', function (e) {
        var k = e.key, n = null;
        if (k === 'ArrowRight' || k === 'ArrowDown') n = (i + 1) % tabs.length;
        else if (k === 'ArrowLeft' || k === 'ArrowUp') n = (i - 1 + tabs.length) % tabs.length;
        else if (k === 'Home') n = 0;
        else if (k === 'End') n = tabs.length - 1;
        if (n === null) return;
        e.preventDefault();
        ring.classList.add('is-touched');
        show(tabs[n].getAttribute('data-stage'), true);
        if (window.MadaTrack) window.MadaTrack('cycle_stage', { value_label: tabs[n].getAttribute('data-stage') });
      });
    });
    // A gentle walk round the cycle until someone takes it over, and never when the visitor asks for less motion.
    var calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!calm && window.IntersectionObserver) {
      var at = 0, timer = null;
      var stop = function () { if (timer) { clearInterval(timer); timer = null; } };
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          if (en.isIntersecting && !timer) {
            timer = setInterval(function () { at = (at + 1) % tabs.length; show(tabs[at].getAttribute('data-stage')); }, 4200);
          } else if (!en.isIntersecting) stop();
        });
      }, { threshold: 0.4 });
      io.observe(ring);
      ring.addEventListener('click', stop);
      ring.addEventListener('keydown', stop);
      ring.addEventListener('mouseenter', stop);
    }
  }

  // ---------------------------------------------------------------- where are you in your journey
  var sp = document.querySelector('.sp-wrap');
  if (sp) {
    var opts = [].slice.call(sp.querySelectorAll('.sp-opt'));
    var recs = [].slice.call(sp.querySelectorAll('.sp-rec[data-start]'));
    var empty = sp.querySelector('.sp-empty');
    opts.forEach(function (o) {
      o.addEventListener('click', function () {
        var key = o.getAttribute('data-start');
        var already = o.getAttribute('aria-pressed') === 'true';
        opts.forEach(function (x) { x.setAttribute('aria-pressed', 'false'); });
        recs.forEach(function (r) { r.hidden = true; });
        if (already) { if (empty) empty.hidden = false; return; }
        if (window.MadaTrack) window.MadaTrack('starting_point', { value_label: key });
        o.setAttribute('aria-pressed', 'true');
        if (empty) empty.hidden = true;
        recs.forEach(function (r) { if (r.getAttribute('data-start') === key) r.hidden = false; });
      });
    });
  }
})();
