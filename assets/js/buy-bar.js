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
  if (!bar || !hero || !('IntersectionObserver' in window)) return;
  var zones = [].slice.call(document.querySelectorAll('[data-buy-zone], .site-footer')), seen = [], past = false;
  function draw() {
    var on = past && !seen.length;
    bar.hidden = !on;
    document.body.classList.toggle('has-buy-bar', on);
  }
  new IntersectionObserver(function (es) {
    es.forEach(function (e) { past = !e.isIntersecting && e.boundingClientRect.top < 0; });
    draw();
  }).observe(hero);
  var ob = new IntersectionObserver(function (es) {
    es.forEach(function (e) {
      var i = seen.indexOf(e.target);
      if (e.isIntersecting && i < 0) seen.push(e.target);
      if (!e.isIntersecting && i >= 0) seen.splice(i, 1);
    });
    draw();
  }, { rootMargin: '0px 0px -72px 0px' });
  zones.forEach(function (z) { ob.observe(z); });
})();
