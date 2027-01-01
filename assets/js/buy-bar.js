// Phones: the slim purchase bar at the bottom of a product page. It appears once the hero's own buttons have scrolled away, and steps aside
// wherever a price and a button are already on screen ([data-buy-zone]) and at the footer, so it never covers either. The page works without it.
(function () {
  'use strict';

  // "What is free, and what opens the rest" is for visitors. Someone signed in on this browser sees their own allowance on the page instead.
  try {
    if (localStorage.getItem('mada_ai_session')) {
      [].forEach.call(document.querySelectorAll('[data-signed-out]'), function (n) { n.hidden = true; });
    }
  } catch (e) { /* storage blocked: the note stays, which is right for a visitor */ }

  var bar = document.querySelector('[data-buy-bar]'), hero = document.querySelector('[data-hero-cta]');
  if (!bar || !hero) return;
  var zones = [].slice.call(document.querySelectorAll('[data-buy-zone], .site-footer'));
  // Worked out from where things are now, not from "entered" and "left" signals: after a fast scroll, or when a picture loads and moves the
  // page, Safari can deliver those late or not at all, and the bar would stay over a section that already has a button.
  function draw() {
    var h = window.innerHeight, on = hero.getBoundingClientRect().bottom < 0 && !zones.some(function (z) {
      var r = z.getBoundingClientRect();
      return r.top < h - 72 && r.bottom > 0;
    });
    if (bar.hidden === on) { bar.hidden = !on; document.body.classList.toggle('has-buy-bar', on); }
  }
  window.addEventListener('scroll', draw, { passive: true });
  window.addEventListener('resize', draw);
  window.addEventListener('load', draw);
  // The last word, on phones only (the bar is never shown wider). Safari holds back scroll events and drawing callbacks when it saves power,
  // which left the bar up at the end of a scroll. A handful of positions read four times a second costs nothing noticeable.
  var phone = window.matchMedia('(max-width:760px)');
  setInterval(function () { if (phone.matches && !document.hidden) draw(); }, 250);
  draw();
})();
