// Mada AI Interviews and Pricing pages. Click tracking is site-wide, in track.js. No sign-in wall. The only network calls are for a candidate
// who is already signed in on this browser (AI Interviews page): a quiet session refresh if needed, and their pass status.
// Stripe sends someone who backs out of a pass checkout to /pricing/?canceled=1: tell them nothing was charged.
(function () {
  // The database is in Frankfurt. Without this, someone in the Gulf gets a server in Mumbai and every read crosses the world twice.
  function near(p) { return p.indexOf('/functions/') === 0 ? p + '?forceFunctionRegion=eu-central-1' : p; }
  if (!/[?&]canceled=1\b/.test(location.search)) return;
  var note = document.querySelector('.plan-cancel');
  if (!note) return;
  note.hidden = false;
  var id = '';
  try { id = sessionStorage.getItem('mada_checkout') || ''; } catch (e) {}
  var p = ((window.MadaPricing || {}).passes || {})[id], to = note.getAttribute('data-checkout');
  if (!p || !p.onSale || !to) return;
  var a = document.createElement('a');
  a.href = to + '?plan=' + id; a.textContent = 'Go back to ' + (/^Mada /.test(p.name) ? '' : 'the ') + p.name + ', $' + p.price; a.setAttribute('data-lp', 'resume_checkout');
  note.appendChild(document.createTextNode(' ')); note.appendChild(a);
})();

// Analytics: each pricing section that comes into view, once per page view. Fixed ids only: bundles, essential90, academy90, mada_experts, faq.
(function () {
  var secs = document.querySelectorAll('[data-pricing-section]');
  if (!secs.length || !('IntersectionObserver' in window)) return;
  var ob = new IntersectionObserver(function (es) {
    es.forEach(function (e) {
      if (!e.isIntersecting) return;
      ob.unobserve(e.target);
      try { if (window.MadaEvent) window.MadaEvent('pricing_section_viewed', { source: document.body.getAttribute('data-track-page') || '', kind: e.target.getAttribute('data-pricing-section') }); } catch (x) {}
    });
  }, { threshold: 0.2 });
  Array.prototype.forEach.call(secs, function (n) { ob.observe(n); });
})();

// A candidate who is already signed in gets a way back to their own preparation at the top of the AI Interviews page.
(function () {
  var box = document.getElementById('mai-return'), S = window.MadaSession;
  if (!box || !S) return;
  var api = box.getAttribute('data-api'), key = box.getAttribute('data-key');
  if (!api || !key) return;
  S.restore(api, key).then(function (session) {
    if (!session) return;
    var actions = document.getElementById('mai-actions');
    if (actions) { actions.children[1].textContent = 'Start an interview'; actions.children[1].setAttribute('data-lp', 'return_interview'); }
    box.querySelector('.mai-who').textContent = 'Welcome back. Signed in as ' + session.email;
    box.hidden = false;
    return fetch(api.replace(/\/+$/, '') + near('/functions/v1/prep-access'), {
      method: 'POST', headers: { 'content-type': 'application/json', apikey: key, authorization: 'Bearer ' + session.token },
      body: JSON.stringify({ action: 'status' })
    }).then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
      if (!d || !d.active) return;
      var days = Math.ceil((new Date(d.expiresAt) - Date.now()) / 86400000);
      if (!(days > 0)) return;
      var line = box.querySelector('.mai-pass');
      if (d.open && !d.open.mocks) return;   // Academy alone: nothing to say about interviews here, and passes are still worth showing
      if (actions) { var main = actions.children[0]; main.textContent = 'Continue in My Mada'; main.href = box.getAttribute('data-account'); main.setAttribute('data-lp', 'return_account'); }
      line.textContent = 'Your access: ' + days + (days === 1 ? ' day' : ' days') + ' left, '
        + (d.unlimited ? 'unlimited interviews.' : typeof d.interviewsLeft === 'number' ? d.interviewsLeft + (d.interviewsLeft === 1 ? ' interview left.' : ' interviews left.')
          : Math.max(0, Math.floor(d.minutesLeft || 0)) + ' voice minutes.');
      line.hidden = false;
    });
  }).catch(function () {}); // the page works the same without it
})();
