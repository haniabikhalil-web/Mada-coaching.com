// Mada Experts: the scrolling row of coaching services.
// The row is a normal horizontally scrolling region, so it works by swipe, trackpad, keyboard and without this file.
// This adds the step tabs (jump to the first service of a step, and show which step you are on) and the previous / next arrows.
(function () {
  'use strict';

  var root = document.querySelector('[data-sv]');
  if (!root) return;
  var track = root.querySelector('.sv-track');
  var tabs = [].slice.call(root.querySelectorAll('.sv-tab'));
  var arrows = [].slice.call(root.querySelectorAll('.sv-arrow'));
  var cards = [].slice.call(track.querySelectorAll('.sv-card'));
  if (!track || !cards.length) return;

  var calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var behaviour = calm ? 'auto' : 'smooth';

  // Where a card sits inside the scrolling row, whatever it is offset from.
  var left = function (card) {
    return card.getBoundingClientRect().left - track.getBoundingClientRect().left + track.scrollLeft;
  };
  var scrollToCard = function (card) {
    track.scrollTo({ left: Math.max(0, left(card) - parseFloat(getComputedStyle(track).paddingLeft || 0)), behavior: behaviour });
  };
  var firstOf = function (stage) {
    for (var i = 0; i < cards.length; i++) if (cards[i].getAttribute('data-stage') === stage) return cards[i];
    return null;
  };

  // Which step is showing: the step of the card nearest the left edge.
  var current = function () {
    var x = track.scrollLeft + parseFloat(getComputedStyle(track).paddingLeft || 0) + 8, best = cards[0];
    cards.forEach(function (c) { if (left(c) <= x) best = c; });
    // At the very end of the row the last card is the one in view, even if a short card never reaches the left edge.
    if (track.scrollLeft + track.clientWidth >= track.scrollWidth - 4) best = cards[cards.length - 1];
    return best;
  };
  var mark = function () {
    var stage = current().getAttribute('data-stage');
    tabs.forEach(function (t) {
      var on = t.getAttribute('data-stage') === stage;
      t.classList.toggle('is-on', on);
      t.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    var atStart = track.scrollLeft <= 4;
    var atEnd = track.scrollLeft + track.clientWidth >= track.scrollWidth - 4;
    arrows.forEach(function (a) {
      var dir = Number(a.getAttribute('data-dir'));
      a.disabled = (dir < 0 && atStart) || (dir > 0 && atEnd);
    });
  };

  var ticking = false;
  track.addEventListener('scroll', function () {
    if (ticking) return;
    ticking = true;
    window.requestAnimationFrame(function () { ticking = false; mark(); });
  }, { passive: true });
  window.addEventListener('resize', mark);

  tabs.forEach(function (t) {
    t.addEventListener('click', function () {
      var card = firstOf(t.getAttribute('data-stage'));
      if (card) scrollToCard(card);
      if (window.MadaTrack) window.MadaTrack('services_step', { value_label: t.getAttribute('data-stage') });
    });
  });
  arrows.forEach(function (a) {
    a.addEventListener('click', function () {
      var dir = Number(a.getAttribute('data-dir'));
      var here = cards.indexOf(current());
      var to = cards[Math.max(0, Math.min(cards.length - 1, here + dir))];
      // If the card in view is only partly scrolled in, the first press settles it before moving on.
      if (dir > 0 && here === cards.indexOf(to)) to = cards[Math.min(cards.length - 1, here + 1)];
      scrollToCard(to);
    });
  });

  // A link such as /expert/#land or /expert/#mock opens the row at that service.
  var fromHash = function () {
    var id = (location.hash || '').slice(1);
    if (!id) return;
    var card = cards.filter(function (c) { return c.id === id; })[0] || firstOf(id);
    if (card) { track.scrollLeft = Math.max(0, left(card) - parseFloat(getComputedStyle(track).paddingLeft || 0)); mark(); }
  };
  window.addEventListener('hashchange', fromHash);
  fromHash();
  mark();
})();
