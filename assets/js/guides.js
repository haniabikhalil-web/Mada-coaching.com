// Guides used to open in place on /resources/. Links to those places (#guide-...) are in emails and messages, so each goes to the guide's own page.
(function () {
  'use strict';
  var box = document.getElementById('guides');
  if (!box) return;
  var map = {};
  try { map = JSON.parse(box.getAttribute('data-forward') || '{}'); } catch (e) { return; }
  function go() { var s = map[location.hash.slice(1)]; if (s) location.replace('./' + s + '/' + location.search); }
  go(); window.addEventListener('hashchange', go);
})();
