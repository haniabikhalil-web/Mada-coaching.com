// Conversion events, site-wide. One listener, no network call of its own: it hands the event to Google Analytics if that is
// loaded and does nothing otherwise. Nothing here records who the visitor is; the event carries the name of the thing clicked
// and where it goes, and nothing else.
//
// Mark anything worth measuring with data-lp="<name>". The event is "<page>_<name>", where page comes from data-track-page on
// <body>, set by the build. Pages that already had their own listener keep their event names, so existing reports still line up.
(function () {
  'use strict';
  var page = (document.body && document.body.getAttribute('data-track-page')) || 'page';

  function send(name, params) {
    try { if (window.gtag) window.gtag('event', name, params || {}); } catch (e) { /* analytics never blocks a click */ }
  }

  document.addEventListener('click', function (e) {
    var t = e.target && e.target.closest ? e.target.closest('[data-lp]') : null;
    if (!t) return;
    var p = { };
    var href = t.getAttribute('href');
    if (href) p.destination = href;
    var extra = t.getAttribute('data-lp-value');
    if (extra) p.value_label = extra;
    send(page + '_' + t.getAttribute('data-lp'), p);
  });

  // Product events with fixed names (upgrade_modal_displayed, checkout_started, ...), not prefixed by page, so one report covers every page.
  // Only these small ids are ever sent: never free text, a transcript, a story, an email address or anything about a payment.
  var ALLOWED = { context: 1, plan: 1, addon: 1, kind: 1, how: 1, source: 1, stage: 1 };
  window.MadaEvent = function (name, params) {
    var p = {};
    for (var k in (params || {})) if (ALLOWED[k] && typeof params[k] === 'string' && params[k].length <= 40) p[k] = params[k];
    send(name, p);
  };

  // Let a page send its own event without repeating the guard: window.MadaTrack('cycle_stage', {...}).
  window.MadaTrack = function (name, params) { send(page + '_' + name, params); };
})();
