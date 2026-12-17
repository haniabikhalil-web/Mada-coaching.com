// Mada AI and Pricing pages. Click tracking is site-wide, in track.js. No sign-in wall and no network call.
// Stripe sends someone who backs out of a pass checkout to /pricing/?canceled=1: tell them nothing was charged.
(function () {
  if (!/[?&]canceled=1\b/.test(location.search)) return;
  var note = document.querySelector('.plan-cancel');
  if (note) note.hidden = false;
})();
