// The net under every signed-in and checkout page: nobody is left looking at a blank or dead screen.
//
// Those pages draw themselves into one element (id ends "-app"). If a script fails to load, throws, or draws a checkout page with
// nothing to press, this replaces the empty space with a plain message, a way to try again and an email address, and tells the
// team. It looks only at whether there is something to read or press; it never reads what a person typed.
//
//   MadaSafety.problem('checkout_failed')   record a failure the page has already explained to the visitor
//   data-paying="1" on a button             a button switched off while Stripe opens; switched back on if they press Back
//
// The report carries a fixed stage name and the page path, nothing else. The server emails the team at most once per stage every six hours.
(function () {
  // The database is in Frankfurt. Without this, someone in the Gulf gets a server in Mumbai and every read crosses the world twice.
  function near(p) { return p.indexOf('/functions/') === 0 ? p + '?forceFunctionRegion=eu-central-1' : p; }
  var app = document.querySelector('[data-api][data-key][id$="-app"]');
  var told = {}, shown = false, timer = null;

  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; }
  function visible(n) { var r = n.getBoundingClientRect(); return r.width > 0 && r.height > 0; }

  function problem(stage) {
    if (told[stage]) return;
    told[stage] = true;
    try { if (window.MadaEvent) window.MadaEvent('page_problem', { stage: stage, context: location.pathname.slice(0, 40) }); } catch (e) {}
    try {
      var s = window.MadaSession && window.MadaSession.load();
      if (!app || !s) return;
      fetch(app.getAttribute('data-api').replace(/\/+$/, '') + near('/functions/v1/prep-access'), {
        method: 'POST', keepalive: true,
        headers: { 'content-type': 'application/json', apikey: app.getAttribute('data-key'), authorization: 'Bearer ' + s.token },
        body: JSON.stringify({ action: 'report_problem', stage: stage, page: location.pathname })
      }).then(null, function () {});
    } catch (e) {}
  }

  // What is wrong with the page right now, or null. "blank": nothing to read or press. "checkout_empty": a checkout page with no buy button.
  function wrong() {
    if (!app || !visible(app) && app.offsetParent === null && app.hidden) return null;
    var pay = app.querySelector('.call-pay');
    if (pay && ![].some.call(pay.querySelectorAll('button,a.btn'), visible)) return 'checkout_empty';
    if (app.innerText.trim() === '' && !app.querySelector('button,input,textarea,video,audio,canvas,iframe,svg,img,.mada-loader')) return 'blank';
    return null;
  }

  function rescue(stage) {
    if (shown || !app) return;
    shown = true;
    problem(stage);
    while (app.firstChild) app.removeChild(app.firstChild);
    var box = el('div', 'mada-loader'); box.setAttribute('role', 'alert'); box.setAttribute('data-rescue', stage);
    box.appendChild(el('h2', null, 'This page did not load properly'));
    // Stripe sends people back here after paying (?paid=1, ?pass=1, ?addon=...). They may have been charged, so they are never told they have not.
    box.appendChild(el('p', null, /[?&](paid=1|pass=1|addon=)/.test(location.search) ? 'We cannot confirm your payment here yet. Please do not pay again. Wait a minute and try again, or email us and we will check it for you.'
      : 'You have not been charged for anything on this page. Try again, or email us and we will help you straight away.'));
    var row = el('div', 'btn-row'); row.style.justifyContent = 'center';
    var again = el('button', 'btn btn-primary', 'Try again'); again.type = 'button';
    again.addEventListener('click', function () { location.reload(); });
    var mail = el('a', 'btn btn-ghost', 'Email us'); mail.href = 'mailto:hello@mada-coaching.com?subject=' + encodeURIComponent('Problem on ' + location.pathname);
    row.appendChild(again); row.appendChild(mail); box.appendChild(row);
    app.appendChild(box);
  }

  // Looked at a moment after things settle, and twice, so a page caught between two screens is left alone.
  function look(wait) {
    if (timer) clearTimeout(timer);
    timer = setTimeout(function () { if (wrong()) timer = setTimeout(function () { var w = wrong(); if (w) rescue(w); }, 700); }, wait || 800);
  }

  window.MadaSafety = { problem: problem, check: look };

  // Back from Stripe, some browsers show the page exactly as it was left, with its button still switched off.
  window.addEventListener('pageshow', function (e) {
    if (!e.persisted) return;
    [].forEach.call(document.querySelectorAll('[data-paying]'), function (b) { b.disabled = false; b.removeAttribute('data-paying'); });
  });

  if (!app) return;
  // A script of ours that did not load or threw. Other people's scripts (analytics, extensions) are not our problem.
  window.addEventListener('error', function (e) {
    var src = (e.target && e.target.src) || e.filename || '';
    if (src.indexOf(location.origin + '/assets/js/') !== 0) return;
    problem(e.target && e.target.src ? 'script_missing' : 'script_error');
    look();
  }, true);
  if (window.MutationObserver) new MutationObserver(function () { look(); }).observe(app, { childList: true, subtree: true });
  // Still on the "Loading" line the page was built with: the script that should have replaced it never ran.
  window.addEventListener('load', function () {
    setTimeout(function () {
      var kids = [].filter.call(app.children, function (n) { return n.tagName !== 'NOSCRIPT'; });
      if (kids.length === 1 && /^Loading/.test(kids[0].textContent.trim()) && !kids[0].className.match(/mada-loader/)) rescue('never_started');
      else look(10);
    }, 6000);
  });
})();
