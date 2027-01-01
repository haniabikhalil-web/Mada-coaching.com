// Mada AI case practice: sign in, accept the recording notice, talk to Tatiana, get the report.
//
//   1. Email code sign-in (Supabase Auth). A new email creates an account.
//   2. Pay once (Stripe Checkout, a hosted page) if there is no unused call. The credit is granted only by Stripe's
//      verified webhook, never by this page.
//   3. Pick the case type and accept the notice. The CONSENT_VERSION below must match the server's
//      (mada-ai supabase/functions/_shared/interview/policy.ts); the server refuses any other.
//   4. interview-start returns a short-lived voice token. The browser connects to ElevenLabs with it.
//      No API key is ever in this file or this page.
//      The microphone is requested before interview-start (which reserves the paid call), so a blocked mic costs nothing.
//      If the call never connects (start fails, error or drop before connecting, or no connection after ~45 s),
//      the page calls interview-abort. The server checks with ElevenLabs and returns the credit only if the call never opened.
//   5. After the call, poll interview-status until the report is ready, then draw it.
//
// Every string from the server is written with textContent, never innerHTML.
// The access token lives in memory only and is gone when the tab closes.
(function () {
  // The database is in Frankfurt. Without this, someone in the Gulf gets a server in Mumbai and every read crosses the world twice.
  function near(p) { return p.indexOf('/functions/') === 0 ? p + '?forceFunctionRegion=eu-central-1' : p; }
  var app = document.getElementById('call-app');
  if (!app) return;
  // The payment return URL is the bare domain, so the saved sign-in must live there too.
  if (location.hostname === 'www.mada-coaching.com') { location.replace('https://mada-coaching.com' + location.pathname + location.search); return; }
  var API = app.getAttribute('data-api');
  var KEY = app.getAttribute('data-key');
  // Prices and allowances come from window.MadaPricing (pricing-data.js, generated from _src/pricing.py); the server charges its own figures.
  var MP = window.MadaPricing || { passes: {}, addons: {} };
  var CAP_MIN = 25, CAP_SECS = CAP_MIN * 60; // matches the Max conversation duration on every ElevenLabs interviewer
  // A buy button on the site links here with ?plan=. It survives sign-in and is used once. ?subscribe=1 is an old link.
  // An old link or email may still name a pass that is no longer sold: it leads to the one that took its place.
  var asked = (/[?&]plan=([a-z0-9_]{1,30})/.exec(location.search) || [])[1] || (/[?&]subscribe=1/.test(location.search) ? (window.MadaPricing || {}).recommended || '' : '');
  var wantsPlan = (MP.replaced || {})[asked] || asked;
  if (!MP.passes[wantsPlan]) wantsPlan = MP.order ? '' : asked;
  // What is being bought. It stays set through sign-in, the emailed code, a mistake or an expired session, so the buyer always sees it
  // (order(), below) and is never asked to choose again. Empty for someone who only came to start an interview.
  var buying = MP.passes[wantsPlan] ? wantsPlan : '';
  var goStraight = false;   // set once by a sign-in made on this page: go on to Stripe without another press
  var paidReturn = /[?&]paid=1/.test(location.search);
  var freeNow = false;   // this candidate's next interview is the free short one
  var wasFree = false;   // the interview that is running, or has just run, was the free one
  // The upgrade dialog never opens while an interview is being set up or running; it is released on every other screen.
  function hold(on) { try { if (window.MadaUpgrade) window.MadaUpgrade.hold(on); } catch (e) {} }
  function ev(name, params) { try { if (window.MadaEvent) window.MadaEvent(name, params || {}); } catch (e) {} }
  var CONSENT_VERSION = '2026-10-v1';
  // A link to one library case (?case=id) survives sign-in and the trip to Stripe.
  var wantsCase = (function () {
    var q = (/[?&]case=([a-z0-9-]+)/.exec(location.search) || [])[1];
    try { if (q) sessionStorage.setItem('mada_case', q); return q || sessionStorage.getItem('mada_case'); } catch (e) { return q || null; }
  })();
  var library = null, libraryCase = null, chosenMode = null;
  var RETENTION_DAYS = 90;
  // The sign-in survives the trip to Stripe and back in this browser (localStorage, www and non-www are folded into one host below), so the candidate
  // is not asked for their email and code twice. It expires after 50 minutes and is cleared on any 401.
  // Sign-in is shared with the other Mada AI pages through window.MadaSession (ai-session.js): an hour-long access token plus a refresh token.
  var S = window.MadaSession;
  function saveSession(refresh, expiresIn) { if (!S) return; if (token) S.save(token, email, refresh, expiresIn); else S.clear(); }
  function expire(msg) {
    // One quiet refresh before asking for a new code.
    var go = S ? S.recover(API, KEY) : Promise.resolve(false);
    return go.then(function (ok) { if (ok) { location.reload(); return; } token = null; saveSession(); signInForm(msg); });
  }
  var token = null;
  var email = '';
  var conv = null;
  var timer = null;

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = text;
    return n;
  }
  function clear() { while (app.firstChild) app.removeChild(app.firstChild); }
  function say(msg) { clear(); app.appendChild(el('p', 'muted', msg)); }
  // Signing in and paying must work even when the voice library is blocked; it is checked when a call is about to start (checkMic).
  function ready() { return API && KEY && API.indexOf('https://') === 0; }
  function trouble(stage) { try { if (window.MadaSafety) window.MadaSafety.problem(stage); } catch (e) {} }

  function post(path, body, bearer, timeoutMs) {
    var h = { 'content-type': 'application/json', apikey: KEY };
    if (bearer) h.authorization = 'Bearer ' + bearer;
    var ctl = timeoutMs && window.AbortController ? new AbortController() : null;
    var t = ctl ? setTimeout(function () { ctl.abort(); }, timeoutMs) : null;
    var done = function () { if (t) clearTimeout(t); };
    return fetch(API.replace(/\/+$/, '') + near(path), { method: 'POST', headers: h, body: JSON.stringify(body), signal: ctl ? ctl.signal : undefined })
      .then(function (r) { done(); return r; }, function (e) { done(); throw e; });
  }

  // ---------------------------------------------------------------- 1. sign in
  // What is being bought, beside every step of buying it. `up`: moving up at the difference (the server's figure).
  function order(id, up) {
    var p = MP.passes[id], box = el('aside', 'co-order');
    box.setAttribute('aria-label', 'Your order');
    box.appendChild(el('p', 'co-k', up ? 'Your upgrade' : 'Your order'));
    box.appendChild(el('h2', null, p.name));
    var price = el('p', 'co-price', up ? usd(up.priceCents) : '$' + p.price);
    price.appendChild(el('small', null, up ? ' instead of $' + p.price : ' for ' + p.days + ' days'));
    box.appendChild(price);
    box.appendChild(el('p', 'co-terms', up ? 'One payment. Your access still ends on ' + day(up.expiresAt) + '.' : 'One payment. No automatic renewal.'));
    var ul = el('ul', 'checks');
    (p.lines || []).forEach(function (t) { ul.appendChild(el('li', null, t)); });   // written once, in _src/pricing.py
    box.appendChild(ul);
    var other = el('a', 'co-other', 'Compare with the other options'); other.href = '../../../pricing/#compare-all';
    box.appendChild(other);
    return box;
  }
  // The order and the step they are on, side by side. Without an order the step stands alone, as it does for a free interview.
  function step(node, up) {
    clear();
    if (!buying) { app.appendChild(node); return; }
    heading(buying);
    var grid = el('div', 'co-grid');
    grid.appendChild(node); grid.appendChild(order(buying, up));
    app.appendChild(grid);
  }
  function heading(id) {
    var h1 = document.getElementById('cs-title'), lede = document.getElementById('cs-lede'), p = MP.passes[id];
    if (!p || !h1) return;
    h1.textContent = p.name; document.title = 'Checkout: ' + p.name + ' | Mada Coaching';
    var eb = h1.parentNode.querySelector('.eyebrow'); if (eb) eb.textContent = 'Checkout';
    if (lede) lede.textContent = token ? 'Check your order, then pay on Stripe\u2019s secure page.' : 'Sign in, then pay on Stripe\u2019s secure page.';
  }
  function usd(cents) { return '$' + (cents / 100).toFixed(cents % 100 ? 2 : 0); }
  function theName(id) { var n = MP.passes[id].name; return (/^Mada /.test(n) ? '' : 'the ') + n; }

  function sendCode() {
    return post('/auth/v1/otp', { email: email, create_user: true, data: (function () { try { var t = localStorage.getItem('mada_touch'); return t ? { src: t } : undefined; } catch (e) { return undefined; } })() });
  }
  function signInForm(msg) {
    var form = el('form', 'rp-form card');
    if (buying) form.appendChild(el('p', 'co-k', 'Step 1 of 2'));
    form.appendChild(el('h3', null, buying ? 'Create your account to access ' + theName(buying) : 'Sign in to My Mada'));
    form.appendChild(el('p', msg && buying ? 'rp-notice' : 'muted', msg || (buying ? 'We will email you a one-time code. No password needed. Already have an account? Use the same email.'
      : 'Your interviews and reports live in My Mada. Enter your email and we will send you a one-time code. New here? This creates your account.')));
    var input = el('input'); input.type = 'email'; input.required = true; input.autocomplete = 'email'; input.placeholder = 'you@example.com'; input.value = email;
    input.setAttribute('aria-label', 'Email address');
    var btn = el('button', 'btn btn-primary', 'Email me a code'); btn.type = 'submit';
    form.appendChild(input); form.appendChild(btn);
    if (buying) form.appendChild(el('p', 'co-next', 'Next: payment by card on Stripe\u2019s secure page. Nothing is charged before that.'));
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      btn.disabled = true;
      email = input.value.trim();
      sendCode().then(function (r) {
        if (r.status === 429) { signInForm('Please wait a minute before asking for another code, then try again.'); return; }
        if (!r.ok) throw new Error();
        codeForm();
      }, function () { signInForm('Could not reach the sign-in service. Try again.'); }).catch(function () { signInForm('Could not send a code. Check the email address and try again.'); });
    });
    step(form);
  }

  function codeForm(msg) {
    var form = el('form', 'rp-form card');
    if (buying) form.appendChild(el('p', 'co-k', 'Step 1 of 2'));
    form.appendChild(el('h3', null, 'Enter your code'));
    form.appendChild(el('p', msg ? 'rp-notice' : 'muted', msg || 'We emailed a code to ' + email + '. It can take a minute, so check your spam folder too.'));
    var input = el('input'); input.type = 'text'; input.inputMode = 'numeric'; input.required = true; input.autocomplete = 'one-time-code';
    input.setAttribute('aria-label', 'One-time code');
    var btn = el('button', 'btn btn-primary', buying ? 'Continue to payment' : 'Continue'); btn.type = 'submit';
    form.appendChild(input); form.appendChild(btn);
    var help = el('p', 'co-next'), again = el('button', 'um-link', 'Send a new code'), change = el('button', 'um-link', 'Use a different email');
    again.type = change.type = 'button';
    again.addEventListener('click', function () {
      again.disabled = true;
      sendCode().then(function (r) { codeForm(r.ok ? 'We sent a new code to ' + email + '. Only the newest code works.' : r.status === 429 ? 'Please wait a minute before asking for another code.' : 'Could not send a new code. Try again in a minute.'); },
        function () { codeForm('Could not reach the sign-in service. Try again.'); });
    });
    change.addEventListener('click', function () { signInForm(); });
    help.appendChild(again); help.appendChild(change); form.appendChild(help);
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      btn.disabled = true;
      post('/auth/v1/verify', { type: 'email', email: email, token: input.value.trim() }).then(function (r) {
        return r.ok ? r.json() : Promise.reject();
      }).then(function (j) { token = j.access_token; saveSession(j.refresh_token, j.expires_in); goStraight = !!buying; wantsPlan = buying || wantsPlan; gate(); },
        function () { codeForm('That code did not work. Check it, or send a new one.'); });
    });
    step(form);
    try { input.focus(); } catch (e) {}
  }

  // ---------------------------------------------------------------- 2. pay
  // Resolves to { credits, pass }, or null when the session has expired.
  function balance() {
    return post('/functions/v1/interview-checkout', { action: 'balance' }, token).then(function (r) {
      if (r.status === 401) { token = null; saveSession(); return null; }
      return r.ok ? r.json().then(function (j) { return { credits: j.credits || 0, pass: !!j.pass, free: !!j.free_first }; }) : { credits: 0, pass: false, free: null };   // null: not known
    });
  }

  // Why someone who came for the free interview sees prices. The server does not say which reason it is: they have started an interview before
  // (the free one, or one they paid for), or the day's places are gone. So this is true of each of them.
  var NO_FREE = 'Your free interview is not available right now. It is only for your first interview with us, and places are limited each day. If you have never started one, come back tomorrow. To practise today, choose a pass.';

  // After Stripe sends the candidate back, the credit or subscription arrives a few seconds later via the webhook.
  function gate(tries) {
    tries = tries || 0;
    if (!tries) loader('Checking your account\u2026'); // the shared ring stays until the next screen replaces it
    // Asked for together with the balance, so that the wait is the longer of the two and not the sum. It never rejects: unreadable is null.
    var passInfo = wantsPlan && !paidReturn
      ? post('/functions/v1/prep-access', { action: 'status' }, token, 12000).then(function (r) { return r.ok ? r.json() : null; }).then(null, function () { return null; })
      : null;
    balance().then(function (b) {
      if (!b) return signInForm('Your session expired. Sign in again.');
      freeNow = !!(b.free && !b.pass && b.credits === 0);
      if (wantsPlan && !paidReturn) {
        var chosen = wantsPlan, straight = goStraight; wantsPlan = ''; goStraight = false;
        // Someone with a pass running may move up at the difference. If that cannot be read, the ordinary price is shown: never a blocked page.
        return passInfo.then(function (st) {
          if (!MP.passes[chosen]) return payScreen(undefined, chosen);
          var up = ((st && st.upgrades) || []).filter(function (u) { return u.plan === chosen; })[0], has = b.pass || (st && st.active);
          reviewScreen(chosen, up, up ? 'You already have ' + passName(st) + '. Move up by paying the difference: your end date stays the same.'
            : has ? 'You already have an active plan, so check My Mada before you pay again. If you buy this now it starts today, and any unused days and interviews on your current pass carry over.' : undefined,
            straight && !!st && !has);   // not when their account could not be read: they might be owed the upgrade price
        });
      }
      if (freeNow && !paidReturn) return setup();
      // Paid from the fit interview page: go back there.
      if (paidReturn && (b.pass || b.credits > 0)) {
        var back = null;
        try { back = sessionStorage.getItem('mada_after_pay'); sessionStorage.removeItem('mada_after_pay'); } catch (e) {}
        if (back === 'fit') return location.replace('../../fit-interview/?paid=1');
      }
      if (b.pass || b.credits > 0) return setup(paidReturn ? 'Payment received. You are ready to start.' : undefined);
      if (paidReturn && tries < 10) { loader('Confirming your payment\u2026'); return setTimeout(function () { gate(tries + 1); }, 3000); }
      payScreen(paidReturn ? 'We have not received your payment yet. If you were charged, email us and we will sort it out.' : b.free === false && app.hasAttribute('data-free') ? NO_FREE : undefined);
    }).then(null, function (e) {
      // Offline, or a screen that could not be drawn. Either way the visitor gets a message and a way on, never an empty page.
      if (window.console) console.error('checkout: the account could not be opened', e);
      trouble('account_failed');
      // Back from Stripe they may well have paid: never tell them they have not, and never let them pay twice.
      loaderFailed(paidReturn ? 'We could not open your account, so we cannot confirm your payment yet. Please do not pay again. Wait a minute and try again, or email hello@mada-coaching.com and we will check it for you.'
        : 'We could not open your account. Check your connection and try again. You have not been charged.', function () { location.reload(); }, function () { location.href = '../../../pricing/'; });
    });
  }

  // Opens a Stripe-hosted page: one interview (interview-checkout) or a pass (prep-access).
  function pay(plan, btn, msgEl, upgrade) {
    btn.disabled = true; btn.setAttribute('data-paying', '1'); msgEl.textContent = 'Opening the secure payment page\u2026';
    function stopped(text) { btn.disabled = false; btn.removeAttribute('data-paying'); msgEl.textContent = text; trouble('checkout_failed'); }
    var path = '/functions/v1/prep-access';
    var body = { action: 'checkout', plan: plan };
    if (upgrade) body.upgrade = true;
    post(path, body, token, 25000).then(function (r) {
      if (r.status === 401) return expire('Your session expired. Sign in again.');
      return r.json().then(null, function () { return {}; }).then(function (j) {
        if (r.ok && j.url && j.url.indexOf('https://') === 0) { if (window.MadaEvent) window.MadaEvent('checkout_started', { plan: plan, context: 'checkout_page' }); try { sessionStorage.setItem('mada_checkout', plan); } catch (e) {} location.href = j.url; return; }
        var code = j && j.error && j.error.code;
        if (code === 'already_has_credit') return gate();
        stopped('We could not open the payment page. You have not been charged. Please try again, or email hello@mada-coaching.com and we will help.');
      });
    }).then(null, function () { stopped('Could not reach the payment service. You have not been charged. Please try again.'); });
  }

  function passName(st) { var p = st && MP.passes[st.plan]; return p ? (/^Mada /.test(p.name) ? '' : 'the ') + p.name : 'a pass'; }
  function day(iso) { var d = new Date(iso); return isNaN(d) ? '' : d.toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' }); }

  // One product, one button: what was chosen on the site, never a second choice. Straight after signing in (`auto`) it goes on to Stripe by
  // itself; the button is there for someone who was already signed in, who came back, or whose payment page did not open.
  function reviewScreen(id, up, msg, auto) {
    hold(false);
    buying = id;
    var box = el('div', 'card co-pay call-pay'), p = MP.passes[id];
    box.appendChild(el('p', 'co-k', auto ? 'Step 2 of 2' : 'Payment'));
    box.appendChild(el('h3', null, up ? 'Upgrade to ' + theName(id) : 'Pay for ' + theName(id)));
    if (msg) box.appendChild(el('p', 'rp-notice', msg));
    box.appendChild(el('p', 'muted', 'Signed in as ' + (email || 'your Mada account') + '. Your access opens on this account as soon as the payment is confirmed.'));
    var note = el('p', 'call-note'); note.setAttribute('role', 'status');
    var b = el('button', 'btn btn-primary', up ? 'Upgrade for ' + usd(up.priceCents) : 'Pay $' + p.price + ' securely'); b.type = 'button'; b.setAttribute('data-pay', id);
    b.addEventListener('click', function () { ev('paid_package_selected', { plan: id, context: 'checkout_page' }); pay(id, b, note, !!up); });
    box.appendChild(b);
    if (up) {
      var full = el('button', 'um-link', 'Or buy it new for $' + p.price + ' and add ' + p.days + ' days'); full.type = 'button';
      full.addEventListener('click', function () { pay(id, full, note); });
      box.appendChild(full);
    }
    box.appendChild(note);
    var noCode = up || p.coachSessions > 0;
    var fine = el('p', 'co-next', 'You pay by card on Stripe\u2019s page, and we never see your card details. ' + (noCode ? 'Discount codes do not apply here. ' : 'Have a discount code? Enter it there before you pay. '));
    var t = el('a', null, 'Terms'); t.href = app.getAttribute('data-terms') || '../../terms/'; t.target = '_blank'; t.rel = 'noopener'; fine.appendChild(t);
    box.appendChild(fine);
    step(box, up);
    if (auto) { ev('paid_package_selected', { plan: id, context: 'after_sign_in' }); pay(id, b, note, false); }
  }

  // Several passes to choose from: only for someone who came to start an interview, has none left and has not picked anything yet.
  // `chosen` is only ever passed by an old path; `ups` is what moving up to each pass costs them, if anything.
  function payScreen(msg, chosen, ups) {
    ups = ups || {};
    hold(false);
    clear();
    var wrapEl = el('div', 'call-pay');
    if (msg) wrapEl.appendChild(el('p', 'rp-notice', msg));
    var grid = el('div', 'call-pay-grid call-pay-plans');
    var note = el('p', 'call-note');
    note.setAttribute('role', 'status');
    var best = MP.passes[chosen] ? chosen : MP.recommended;

    function card(id) {
      var p = MP.passes[id];
      if (!p) return;
      var c = el('div', 'card' + (id === best ? ' call-pay-best' : ''));
      if (id === best) c.appendChild(el('span', 'badge rise', chosen ? 'Your choice' : 'Recommended'));
      c.appendChild(el('h3', null, p.name));
      var up = ups[id];
      c.appendChild(el('p', 'pp-sub', up ? 'Upgrade. Your access still ends on ' + day(up.expiresAt) + '.' : 'One payment. No renewal.'));
      var pr = el('p', 'pp-price', up ? usd(up.priceCents) : '$' + p.price); pr.appendChild(el('small', null, up ? ' instead of $' + p.price : ' for ' + p.days + ' days')); c.appendChild(pr);
      var ul = el('ul', 'checks');
      (p.lines || []).forEach(function (t) { ul.appendChild(el('li', null, t)); });   // written once, in _src/pricing.py
      c.appendChild(ul);
      var b = el('button', 'btn ' + (id === best ? 'btn-primary' : 'btn-outline'), up ? 'Upgrade for ' + usd(up.priceCents) : p.cta); b.type = 'button';
      b.addEventListener('click', function () { if (window.MadaEvent) window.MadaEvent('paid_package_selected', { plan: id, context: 'checkout_page' }); pay(id, b, note, !!up); });
      c.appendChild(b);
      if (up) {
        var full = el('button', 'um-link', 'Or buy it new for $' + p.price + ' and add ' + p.days + ' days'); full.type = 'button';
        full.addEventListener('click', function () { pay(id, full, note); });
        c.appendChild(full);
      }
      grid.appendChild(c);
    }

    // What they chose comes first, then the rest. Someone who came to start an interview is shown only what includes interviews.
    var known = MP.passes[chosen], ids = (MP.order || []).filter(function (id) { return id !== chosen && (known || MP.passes[id].interviews > 0); });
    (known ? [chosen] : []).concat(ids).forEach(card);
    if (known) heading(chosen);
    if (!grid.children.length) {
      // The price list did not load. Say so and offer a way on: a payment page with nothing to press is the one thing it must never be.
      trouble('plans_missing');
      return loaderFailed('We could not load the plans. Please try again. You have not been charged.', function () { location.reload(); }, function () { location.href = '../../../pricing/'; });
    }
    // Without this line the page has no buy buttons. tests/checkout.test.js guards it.
    wrapEl.appendChild(grid);

    var fine = el('p', 'call-note', 'Secure payment by card on Stripe\u2019s page. We never see your card details. Nothing renews. Up to 3 interviews a day. Have a discount code? Enter it on Stripe\u2019s page before you pay. Codes do not apply to the Complete Pass or to upgrades. ');
    var a1 = el('a', null, 'Terms'); a1.href = app.getAttribute('data-terms') || '../../terms/'; a1.target = '_blank'; a1.rel = 'noopener';
    fine.appendChild(a1);
    wrapEl.appendChild(fine);
    wrapEl.appendChild(note);
    app.appendChild(wrapEl);
  }

  // Loading state shown at once (no artificial delay) while the interview is being set up.
  function loader(title, text) {
    clear();
    var box = el('div', 'mada-loader');
    box.setAttribute('role', 'status');
    box.appendChild(el('div', 'mada-loader-ring'));
    box.lastChild.setAttribute('aria-hidden', 'true');
    box.appendChild(el('h2', null, title));
    if (text) box.appendChild(el('p', null, text));
    app.appendChild(box);
    return box;
  }
  function loaderFailed(text, retry, back) {
    clear();
    var box = el('div', 'mada-loader');
    box.setAttribute('role', 'alert');
    box.appendChild(el('h2', null, 'That took longer than expected'));
    box.appendChild(el('p', null, text));
    var row = el('div', 'btn-row'); row.style.justifyContent = 'center';
    var r = el('button', 'btn btn-primary', 'Try again'); r.type = 'button'; r.addEventListener('click', retry);
    var c = el('button', 'btn btn-ghost', 'Back'); c.type = 'button'; c.addEventListener('click', back);
    row.appendChild(r); row.appendChild(c); box.appendChild(row);
    app.appendChild(box);
  }


  // ---------------------------------------------------------------- 3. set up
  // All six interviewers are open today. The other cards show what is coming and cannot be picked;
  // the server accepts nothing else either (interview-start validates interviewer and case type).
  // All six interviewers are open on the same start page.
  var interviewer = 'victoria';
  function who() { return interviewer === 'alex' ? 'Arthur' : interviewer === 'faisal' ? 'Faisal' : interviewer === 'layal' ? 'Layal' : interviewer === 'joe' ? 'Joe' : interviewer === 'mona' ? 'Mona' : 'Tatiana'; }
  var INTERVIEWERS = [
    { id: 'victoria', name: 'Tatiana', title: 'Partner', desc: 'Executive-level mock interviewer. Calm, direct and demanding, with sharp follow-ups that push clear top-down thinking and confident recommendations.', img: 'tatiana', open: true },
    { id: 'faisal', name: 'Faisal', title: 'Partner', desc: 'Challenge-focused interviewer. Tests how well you structure ambiguity, defend your logic and synthesize clearly under pressure.', img: 'faisal', open: true },
    // id stays 'alex' (the server and the voice agent know him by it); only the name shown to candidates is Arthur.
    { id: 'alex', name: 'Arthur', title: 'Principal', desc: 'Analytical drill specialist. Fast-paced and numbers-first, he pushes quantitative accuracy, exhibit reading and data-backed insights.', img: 'alex', open: true },
    { id: 'layal', name: 'Layal', title: 'Principal', desc: 'Strategic thought partner. Curious and probing, she keeps asking \u2018so what?\u2019 to sharpen implications, trade-offs and recommendations.', img: 'layal', open: true },
    { id: 'mona', name: 'Mona', title: 'Manager', desc: 'Precision-focused evaluator. Expects crisp communication, disciplined problem solving and strong case execution with minimal hand-holding.', img: 'mona', open: true },
    { id: 'joe', name: 'Joe', title: 'Manager', desc: 'Approachable practice interviewer. Relaxed and conversational, ideal for building confidence, sharpening structure and improving core case habits.', img: 'joe', open: true }
  ];
  var CASE_TYPES = [
    { id: 'random', name: 'Random', desc: 'Surprise me: a random case type, like the real thing.', open: true },
    { id: 'investment', name: 'Investment decision', desc: 'Should the client invest? Market, economics, risks.', open: true },
    { id: 'market-sizing', name: 'Market sizing', desc: 'Estimate a market from first principles.', open: true },
    { id: 'growth', name: 'Growth strategy', desc: 'Where should the client grow next?', open: true },
    { id: 'profitability', name: 'Profitability', desc: 'Is it worth it? Costs, revenue and the decision.', open: true },
    { id: 'market-entry', name: 'Market entry', desc: 'Should the client enter a new market? Price, cost position, risks.', open: true },
    { id: 'pricing', name: 'Pricing', desc: 'What should it cost? Price, volume and profit.', open: true },
    { id: 'public-sector', name: 'Public sector', desc: 'Is it worth public money? Policy, costs and wider benefits.', open: true },
    { id: 'operations', name: 'Operations', desc: 'Capacity, service levels and make or buy.', open: true },
    { id: 'mergers-acquisitions', name: 'M&A', desc: 'Should the client buy it, and at what price?', open: true }
  ];

  var DIFFICULTIES = [
    { id: 'standard', name: 'Standard', desc: 'Typical first-round difficulty.', open: true },
    { id: 'easier', name: 'Easier', desc: 'More guidance and a slower pace.', open: true },
    { id: 'harder', name: 'Harder', desc: 'Less guidance, tougher follow-ups.', open: true }
  ];

  // "Random" is chosen here, in the browser, from the case types that are open today; the server still picks
  // which case of that type, and prefers one this candidate has not had.
  function randomCaseType() {
    var open = CASE_TYPES.filter(function (c) { return c.open && c.id !== 'random'; });
    return open[Math.floor(Math.random() * open.length)].id;
  }

  // Difficulty as a slider: Easier, Standard, Harder. Only the open levels can be chosen; tapping a coming-soon stop
  // shows what it will be, and the thumb stays where it is. The server accepts easier, standard or harder.
  var dPreview = null;
  function difficultySlider(title, chosen, onPick) {
    var wrap = el('div', 'pk');
    wrap.appendChild(el('h4', 'pk-title', title));
    var box = el('div', 'dl');
    var LV = ['easier', 'standard', 'harder'].map(function (id) { return DIFFICULTIES.filter(function (d) { return d.id === id; })[0]; });
    var idx = 1;
    LV.forEach(function (d, i) { if (d.id === chosen) idx = i; });
    var shown = LV[dPreview !== null ? dPreview : idx];
    var head = el('p', 'dl-head');
    head.appendChild(el('strong', null, shown.name));
    if (!shown.open) head.appendChild(el('span', 'pk-badge', 'Coming soon'));
    box.appendChild(head);
    var track = el('div', 'dl-track');
    var pos = [0, 50, 100];
    var fill = el('span', 'dl-fill'); fill.style.width = pos[idx] + '%'; track.appendChild(fill);
    LV.forEach(function (d, i) {
      var b = el('button', 'dl-stop' + (d.open ? '' : ' is-soon') + (i === dPreview ? ' is-preview' : '')); b.type = 'button';
      b.style.left = pos[i] + '%';
      b.setAttribute('aria-label', d.name + (d.open ? '' : ' (coming soon)'));
      b.addEventListener('click', function () {
        if (d.open) { dPreview = null; onPick(d.id); } else { dPreview = i; onPick(chosen); }
      });
      track.appendChild(b);
    });
    var thumb = el('span', 'dl-thumb'); thumb.style.left = pos[idx] + '%'; thumb.setAttribute('aria-hidden', 'true');
    track.appendChild(thumb);
    box.appendChild(track);
    var ends = el('div', 'dl-ends');
    LV.forEach(function (d) { ends.appendChild(el('span', null, d.name)); });
    box.appendChild(ends);
    box.appendChild(el('p', 'dl-desc', shown.desc));
    wrap.appendChild(box);
    return wrap;
  }

  function picker(title, items, chosen, onPick, avatar) {
    var wrap = el('div', 'pk');
    wrap.appendChild(el('h4', 'pk-title', title));
    var grid = el('div', 'pk-grid');
    items.forEach(function (it) {
      var b = el('button', 'pk-card' + (avatar ? ' pk-person' : '') + (it.open ? '' : ' is-soon') + (it.id === chosen ? ' is-on' : ''));
      b.type = 'button';
      if (!it.open) { b.disabled = true; b.setAttribute('aria-disabled', 'true'); }
      if (avatar) {
        var av = el('span', 'pk-avatar');
        var im = el('img'); im.src = '/assets/img/interviewers/' + it.img + '.jpg'; im.alt = it.name + ', ' + it.title; im.width = 560; im.height = 469; im.loading = 'lazy';
        av.appendChild(im); b.appendChild(av);
      }
      var txt = el('span', 'pk-text');
      txt.appendChild(el('strong', null, it.name));
      if (it.title) txt.appendChild(el('span', 'pk-role', it.title));
      txt.appendChild(el('span', 'pk-desc', it.desc));
      if (!it.open) txt.appendChild(el('span', 'pk-badge', 'Coming soon'));
      else if (it.id === chosen) txt.appendChild(el('span', 'pk-badge pk-badge-on', 'Selected'));
      b.appendChild(txt);
      if (it.open) b.addEventListener('click', function () { onPick(it.id); });
      grid.appendChild(b);
    });
    wrap.appendChild(grid);
    return wrap;
  }

  // The free first interview is always the same one: Tatiana, the Private Jet case, easier (the server decides it, interview/free_case.ts).
  // Everything else is shown locked, and a press on it explains that it comes with a pass.
  function freeChoices(form) {
    function lock() { if (window.MadaUpgrade) window.MadaUpgrade.open({ context: 'free_choice' }); }
    function fixed(title, name, role, desc, img) {
      var wrap = el('div', 'pk'); wrap.appendChild(el('h4', 'pk-title', title));
      var c = el('div', 'pk-card is-on fr-card');
      if (img) { var av = el('span', 'pk-avatar'), im = el('img'); im.src = '/assets/img/interviewers/' + img + '.jpg'; im.alt = ''; im.width = 560; im.height = 469; av.appendChild(im); c.appendChild(av); }
      var t = el('span', 'pk-text'); t.appendChild(el('strong', null, name));
      if (role) t.appendChild(el('span', 'pk-role', role));
      t.appendChild(el('span', 'pk-desc', desc)); c.appendChild(t); wrap.appendChild(c);
      form.appendChild(wrap); return wrap;
    }
    function locked(wrap, items, label) {
      var row = el('div', 'fr-locked'); row.setAttribute('role', 'group'); row.setAttribute('aria-label', label);
      items.forEach(function (it) {
        var b = el('button', 'fr-lock' + (it.img ? ' has-img' : '')); b.type = 'button'; b.setAttribute('aria-label', it.name + ', comes with a pass');
        if (it.img) { var im = el('img'); im.src = '/assets/img/interviewers/' + it.img + '.jpg'; im.alt = ''; im.width = 560; im.height = 469; im.loading = 'lazy'; b.appendChild(im); }
        b.appendChild(el('span', null, it.name));
        if (window.MadaUI) b.appendChild(window.MadaUI.icon('lock', 'fr-ic'));
        b.addEventListener('click', lock); row.appendChild(b);
      });
      wrap.appendChild(row);
    }
    var t = INTERVIEWERS[0];
    interviewer = t.id;
    locked(fixed('Your interviewer', t.name, t.title, 'Calm and direct. She will guide you a little more than usual today.', t.img), INTERVIEWERS.slice(1), 'Interviewers that come with a pass');
    fixed('Your case', 'The Private Jet Dilemma', 'Investment decision', 'A large energy company thinks it spends too much on travel. Should it buy its own private jets?');
    locked(fixed('Your level', 'Easier', '', 'More guidance and a slower pace.'), DIFFICULTIES.filter(function (d) { return d.id !== 'easier'; }), 'Levels that come with a pass');
    var p = MP.passes.essential90, u = el('p', 'fr-more');
    u.appendChild(document.createTextNode('Want to choose the interviewer, the case and the level? '));
    var b = el('button', 'um-link', p ? 'See the ' + p.name + ', $' + p.price : 'See the passes'); b.type = 'button'; b.addEventListener('click', lock);
    u.appendChild(b); form.appendChild(u);
  }

  function setup(msg) {
    hold(false);
    clear();
    var chosenI = 'victoria', chosenC = 'random', chosenD = 'standard', free = freeNow;
    if (free) { chosenC = 'investment'; chosenD = 'easier'; chosenMode = 'type'; }
    if (chosenMode === null) chosenMode = wantsCase ? 'library' : 'type';
    if (wantsCase) libraryCase = wantsCase;
    var form = el('form', 'rp-form rp-wide card');
    form.appendChild(el('h3', null, free ? 'Your free interview' : 'Set up your AI interview'));
    if (free) form.appendChild(el('p', 'fr-intro', 'One short case, about 12 minutes, then a scored report. No payment needed.' + (wantsCase ? ' The case you picked comes with a pass.' : '')));
    if (msg) form.appendChild(el('p', 'rp-notice', msg));
    var slotI = el('div'), slotC = el('div'), slotD = el('div');
    var note = el('p', 'muted');
    // Step 2: a random case of a type, as before, or one case picked from the library.
    function drawCases() {
      slotC.textContent = '';
      var L = window.MadaLibrary;
      if (L) {
        var tabs = el('div', 'lib-tabs'); tabs.setAttribute('role', 'group'); tabs.setAttribute('aria-label', 'How to choose your case');
        [['type', 'Surprise me by case type'], ['library', 'Pick from the case library']].forEach(function (m) {
          var t = el('button', 'lib-tab' + (chosenMode === m[0] ? ' is-on' : ''), m[1]); t.type = 'button';
          t.setAttribute('aria-pressed', chosenMode === m[0] ? 'true' : 'false');
          t.addEventListener('click', function () { chosenMode = m[0]; drawCases(); });
          tabs.appendChild(t);
        });
        slotC.appendChild(tabs);
      }
      note.textContent = (chosenMode === 'library' ? 'Choose a case above, then start.' : 'You will get a case of this type at random.') + ' You need a quiet place and a microphone. Allow about 25 minutes; the interview ends automatically at 25.';
      if (chosenMode !== 'library' || !L) {
        slotC.appendChild(picker('2. Choose a case type', CASE_TYPES, chosenC, function (id) { chosenC = id; drawCases(); }, false));
        return;
      }
      slotC.appendChild(el('h4', 'pk-title', '2. Choose a case'));
      if (library) { slotC.appendChild(L.picker(library, CASE_TYPES, libraryCase, function (id) { libraryCase = id; wantsCase = null; try { sessionStorage.removeItem('mada_case'); } catch (e) {} })); return; }
      slotC.appendChild(el('p', 'muted', 'Loading the case library\u2026'));
      post('/functions/v1/interview-library', { action: 'list' }, token).then(function (r) { return r.ok ? r.json() : Promise.reject(); })
        .then(function (j) { library = j; drawCases(); }, function () {
          if (chosenMode !== 'library') return;
          slotC.textContent = ''; chosenMode = 'type'; drawCases();
          slotC.appendChild(el('p', 'rp-notice', 'The case library is not available right now. You can still start a case by type.'));
        });
    }
    function draw() {
      slotI.textContent = ''; slotC.textContent = ''; slotD.textContent = '';
      slotI.appendChild(picker('1. Choose your interviewer', INTERVIEWERS, chosenI, function (id) { chosenI = id; interviewer = id === 'alex' ? 'alex' : id === 'faisal' ? 'faisal' : id === 'layal' ? 'layal' : id === 'joe' ? 'joe' : id === 'mona' ? 'mona' : 'victoria'; draw(); }, true));
      drawCases();
      slotD.appendChild(difficultySlider('3. Choose a difficulty', chosenD, function (id) { chosenD = id; draw(); }));
    }
    if (free) { freeChoices(form); note.textContent = 'You need a quiet place and a microphone. The call ends automatically at 15 minutes.'; }
    else { draw(); form.appendChild(slotI); form.appendChild(slotC); form.appendChild(slotD); }
    form.appendChild(note);

    // "Before you start": every disclosure stays, folded into an accordion that is closed by default. The consent checkbox sits
    // outside it, so nobody has to open it to accept, and the Start button stays off until the box is ticked.
    var box = el('div', 'rp-consent');
    var tg = el('button', 'rp-acc-btn'); tg.type = 'button'; tg.id = 'rp-acc-btn';
    tg.setAttribute('aria-expanded', 'false'); tg.setAttribute('aria-controls', 'rp-acc-panel');
    tg.appendChild(el('span', null, 'Before you start'));
    if (window.MadaUI) tg.appendChild(window.MadaUI.icon('chevron', 'rp-acc-chev'));
    var panel = el('div', 'rp-acc-panel'); panel.id = 'rp-acc-panel'; panel.hidden = true;
    panel.setAttribute('role', 'region'); panel.setAttribute('aria-labelledby', 'rp-acc-btn');
    var ul = el('ul');
    [
      'Your voice is recorded and turned into a transcript while you speak with ' + who() + ', an AI interviewer.',
      'An AI scores the transcript against Mada’s rubric. The report is a Mada developmental assessment, not official employer scoring.',
      'The transcript is kept for ' + RETENTION_DAYS + ' days and then deleted. Your scores and report are kept so you can come back to them.',
      'Voice and transcript are processed by our providers ElevenLabs (the voice) and Anthropic (the scoring).',
      'Your report appears here at the end of the call and is emailed to ' + email + '.'
    ].forEach(function (t) { ul.appendChild(el('li', null, t)); });
    panel.appendChild(ul);
    tg.addEventListener('click', function () {
      var open = tg.getAttribute('aria-expanded') === 'true';
      tg.setAttribute('aria-expanded', open ? 'false' : 'true');
      panel.hidden = open;
    });
    box.appendChild(tg); box.appendChild(panel);
    var cl = el('label', 'rp-check');
    var cb = el('input'); cb.type = 'checkbox'; cb.required = true;
    var ct = el('span');
    ct.appendChild(document.createTextNode('I have read and accept the '));
    var ta = el('a', null, 'Terms and Conditions'); ta.href = app.getAttribute('data-terms') || '../../terms/'; ta.target = '_blank'; ta.rel = 'noopener';
    ct.appendChild(ta);
    ct.appendChild(document.createTextNode(', including consent to recording, transcription, and AI scoring.'));
    cl.appendChild(cb); cl.appendChild(ct);
    box.appendChild(cl);
    form.appendChild(box);

    var btn = el('button', 'btn btn-primary', 'Start the call'); btn.type = 'submit';
    btn.disabled = true;   // on only once consent is given
    cb.addEventListener('change', function () { btn.disabled = !cb.checked; });
    form.appendChild(btn);
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (!cb.checked) return;
      var caseId = null, type = chosenC === 'random' ? randomCaseType() : chosenC;
      if (chosenMode === 'library') {
        var picked = library && library.cases.filter(function (c) { return c.id === libraryCase; })[0];
        if (!picked) { note.textContent = 'Choose a case from the library first.'; return; }
        caseId = picked.id; type = picked.type;
      }
      btn.disabled = true;
      if (!free) { wantsCase = null; try { sessionStorage.removeItem('mada_case'); } catch (e2) {} }
      start(type, chosenD, caseId);
    });
    app.appendChild(form);
  }

  // ---------------------------------------------------------------- 4. the call
  // The microphone is checked BEFORE the interview is started on the server, because starting reserves your paid call.
  // If the browser has not been given access yet this makes it ask now; if access is blocked we say how to fix it and
  // nothing is used.
  function micScreen(title, text, retry) {
    clear();
    var box = el('div', 'mada-loader');
    box.setAttribute('role', 'alert');
    box.appendChild(el('h2', null, title));
    box.appendChild(el('p', null, text));
    var row = el('div', 'btn-row'); row.style.justifyContent = 'center';
    var r = el('button', 'btn btn-primary', 'Try again'); r.type = 'button'; r.addEventListener('click', retry);
    var c = el('button', 'btn btn-ghost', 'Back'); c.type = 'button'; c.addEventListener('click', function () { setup(); });
    row.appendChild(r); row.appendChild(c); box.appendChild(row);
    app.appendChild(box);
  }
  function checkMic(onReady) {
    var md = navigator.mediaDevices;
    if (!window.MadaVoice) {
      return micScreen('The voice service did not load', 'An ad blocker, VPN or office network may be blocking it. Turn it off for this page or try another network, then reload. Nothing has been used.', function () { location.reload(); });
    }
    if (!md || !md.getUserMedia) {
      return micScreen('This browser cannot use a microphone', 'Open this page in an up-to-date Chrome, Safari, Edge or Firefox, on https. Nothing has been used.', function () { checkMic(onReady); });
    }
    loader('Allow your microphone', 'Your browser will ask to use your microphone. Click Allow, then we will start your interview. Nothing is used until you do.');
    md.getUserMedia({ audio: true }).then(function (stream) {
      try { stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {}
      onReady();
    }, function (err) {
      var n = err && err.name;
      if (n === 'NotFoundError' || n === 'OverconstrainedError') {
        return micScreen('No microphone found', 'Plug in or turn on a microphone, then try again. Nothing has been used.', function () { checkMic(onReady); });
      }
      if (n === 'NotReadableError' || n === 'AbortError') {
        return micScreen('Your microphone is busy', 'Another app or tab may be using it. Close it, then try again. Nothing has been used.', function () { checkMic(onReady); });
      }
      micScreen('Microphone access is blocked', 'Click the lock or microphone icon next to the address bar, set Microphone to Allow, then press Try again. On a phone, also check the browser\u2019s microphone permission in Settings. Nothing has been used.', function () { checkMic(onReady); });
    });
  }

  function start(caseType, difficulty, caseId) {
    checkMic(function () { begin(caseType, difficulty, caseId); });
  }

  function begin(caseType, difficulty, caseId) {
    hold(true); wasFree = freeNow;
    if (wasFree) ev('free_interview_started', { context: 'case' });
    loader('Getting your interviewer ready\u2026', who() + ' is preparing your case. This usually takes a few seconds.');
    post('/functions/v1/interview-start', { interviewer: interviewer, case_type: caseType, case_id: caseId || undefined, difficulty: difficulty || 'standard', consent: true, consent_version: CONSENT_VERSION }, token, 30000).then(function (r) {
      if (r.status === 401) return expire('Your session expired. Sign in again.');
      return r.json().then(function (j) {
        if (!r.ok) {
          var code = j && j.error && j.error.code;
          if (code === 'payment_required') return payScreen(j.error.message && /free first/i.test(j.error.message) ? j.error.message : 'Get the Essential Pass to start an interview.');
          if (code === 'pass_interviews_used' || code === 'pass_minutes_used') {
            hold(false); ev('interview_allowance_exhausted', { kind: 'interviews' });
            setup(j.error.message);
            if (window.MadaUpgrade) window.MadaUpgrade.open({ context: 'allowance', kind: 'interviews' });
            return;
          }
          if (code === 'fair_use_monthly') return setup(j.error.message);
          if (code === 'fair_use') return setup('You have reached the limit of interviews for now. We do not believe that more practice beats better practice: improvement comes from spacing your sessions out and reflecting on each report. Review your reports, then come back and practice again.');
          if (code === 'call_in_progress') return setup('You already have a call in progress. Finish it, or wait a few minutes and try again.');
          if (code === 'voice_unavailable') return setup('We could not start the call. Nothing was used. Please try again shortly.');
          return setup('We could not start the call. Please try again shortly.');
        }
        connect(j);
      });
    }, function (e) {
      loaderFailed('We could not start the interview. Check your connection and try again. If it keeps happening, wait a minute first.',
        function () { begin(caseType, difficulty, caseId); }, function () { setup(); });
    });
  }

  function connect(s) {
    clear();
    if (s.interviewer) interviewer = s.interviewer;   // the free interview: the server says who it is
    var stage = el('div', 'call-stage call-grid');
    var orbWrap = el('div', 'orb-wrap');
    var orb = el('div', 'orb is-connecting');
    orbWrap.appendChild(el('div', 'orb-ring'));
    orbWrap.appendChild(orb);
    var name = el('p', 'call-name', who());
    var stat = el('p', 'call-status', 'Connecting… allow the microphone when your browser asks.');
    var clock = el('p', 'call-clock', '0:00');
    var left = el('p', 'call-left', '');
    var warn = el('p', 'call-warn'); warn.setAttribute('role', 'alert'); warn.hidden = true;
    var tr = el('div', 'call-transcript');
    tr.setAttribute('aria-live', 'off');
    tr.appendChild(el('p', 'call-tr-empty', 'The conversation will appear here as you speak.'));
    var bar = el('div', 'call-bar');
    var mute = el('button', 'call-btn', 'Mute'); mute.type = 'button'; mute.disabled = true;
    var end = el('button', 'call-btn call-btn-end', 'End call'); end.type = 'button'; end.disabled = true;
    bar.appendChild(mute); bar.appendChild(end);
    var side = el('div', 'call-side');
    [orbWrap, name, stat, clock, left, bar].forEach(function (n) { side.appendChild(n); });
    var main = el('div', 'call-main');
    main.appendChild(warn);
    var exhibits = el('div', 'call-exhibits'), shownEx = {};
    exhibits.setAttribute('aria-live', 'polite');
    main.appendChild(exhibits);
    main.appendChild(el('p', 'call-tr-title', 'Live transcript'));
    main.appendChild(tr);
    stage.appendChild(side); stage.appendChild(main);
    app.appendChild(stage);

    var done = false, mode = 'listening', raf = null, muted = false, t0 = 0;
    var LIMIT = Math.min(CAP_SECS, s.max_seconds > 0 ? s.max_seconds : CAP_SECS), END = mmss(LIMIT);
    left.textContent = 'Ends automatically at ' + END;
    function mmss(n) { n = Math.max(0, n); return Math.floor(n / 60) + ':' + ('0' + (n % 60)).slice(-2); }
    var connected = false, aborted = false, stall = null;
    // The call never connected (start failed, an error or a drop before the first connect, or nothing happened for a long time).
    // The server checks with ElevenLabs and, only if the call really never opened, gives the credit back.
    function giveUp() {
      if (done || connected || aborted) return;
      aborted = true; done = true;
      if (stall) { clearTimeout(stall); stall = null; }
      if (timer) { clearInterval(timer); timer = null; }
      if (raf) cancelAnimationFrame(raf);
      try { if (conv && conv.endSession) conv.endSession().catch(function () {}); } catch (e) {}
      loader('Checking your call\u2026', 'The call did not connect. We are making sure nothing was used.');
      var tries = 0;
      (function ask() {
        tries++;
        post('/functions/v1/interview-abort', { session_id: s.session_id }, token, 20000).then(function (r) {
          if (r.status === 401) return expire('Your session expired. Sign in again.');
          return r.json().catch(function () { return {}; }).then(function (j) {
            var code = j && j.error && j.error.code;
            if (r.ok && j && j.released) {
              return setup('The call could not connect, so nothing was used and you can try again. Check that the browser can use your microphone, turn off any VPN or ad blocker for this page, then start again.');
            }
            if (r.ok) return waitForReport(s.session_id, '', 0);
            if (code === 'call_started') return waitForReport(s.session_id, '', 0);
            if (code === 'credit_not_restored') return setup('The call could not connect, but we could not return your credit automatically. Email hello@mada-coaching.com and we will restore it straight away.');
            if ((code === 'too_early' || r.status >= 500) && tries < 3) return setTimeout(ask, code === 'too_early' ? 12000 : 4000);
            setup('The call could not connect. We could not confirm your credit just now, so please try again in a minute. If it is still missing, email hello@mada-coaching.com.');
          });
        }, function () {
          if (tries < 3) return setTimeout(ask, 4000);
          setup('The call could not connect and we could not reach our server to confirm your credit. Check your connection and try again in a minute. If it is still missing, email hello@mada-coaching.com.');
        });
      })();
    }
    function armStall(ms, again) {
      stall = setTimeout(function () {
        stall = null;
        if (connected || done) return;
        // Still waiting for the person to answer the microphone prompt: give them longer, once.
        if (again) {
          try {
            navigator.permissions.query({ name: 'microphone' }).then(function (p) { if (p.state === 'prompt') armStall(75000, false); else giveUp(); }, giveUp);
            return;
          } catch (e) {}
        }
        giveUp();
      }, ms);
    }
    armStall(45000, true);
    function finish() {
      if (done) return;
      done = true;
      if (timer) { clearInterval(timer); timer = null; }
      if (raf) cancelAnimationFrame(raf);
      waitForReport(s.session_id, t0 && (Date.now() - t0) / 1000 >= LIMIT - 5 ? 'cap' : '', t0 ? Math.round((Date.now() - t0) / 1000) : 0, Math.round(LIMIT / 60));
    }
    function setMode(m) {
      mode = m;
      orb.className = 'orb is-' + (m === 'speaking' ? 'speaking' : 'listening');
      stat.textContent = m === 'speaking' ? who() + ' is speaking' : 'Listening… your turn';
    }
    // When the interviewer names an exhibit, fetch it and keep it on screen for the rest of the call.
    function showExhibit(n) {
      if (shownEx[n] || !window.MadaLibrary) return;
      shownEx[n] = true;
      post('/functions/v1/interview-library', { action: 'exhibit', session_id: s.session_id, number: n }, token).then(function (r) {
        if (r.status === 404) return;
        if (!r.ok) throw new Error();
        return r.json().then(function (j) {
          var box = window.MadaLibrary.exhibit(j.exhibit);
          exhibits.appendChild(box);
          box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        });
      }).catch(function () { shownEx[n] = false; });
    }
    function addLine(source, text) {
      if (!text) return;
      var empty = tr.querySelector('.call-tr-empty');
      if (empty) tr.removeChild(empty);
      var line = el('p', 'call-line ' + (source === 'user' ? 'is-you' : 'is-tatiana'));
      line.appendChild(el('span', 'call-who', source === 'user' ? 'You' : who()));
      line.appendChild(el('span', 'call-text', text));
      tr.appendChild(line);
      tr.scrollTop = tr.scrollHeight;
    }
    function animate() {
      if (done) return;
      var v = 0;
      try { v = conv ? (mode === 'speaking' ? conv.getOutputVolume() : conv.getInputVolume()) : 0; } catch (e) { v = 0; }
      v = Math.min(1, Math.max(0, v || 0));
      orbWrap.style.setProperty('--lvl', (1 + v * 0.45).toFixed(3));
      raf = requestAnimationFrame(animate);
    }

    window.MadaVoice.Conversation.startSession({
      conversationToken: s.token,
      connectionType: 'webrtc',
      dynamicVariables: s.dynamic_variables,
      onConnect: function () {
        if (aborted) { try { if (conv && conv.endSession) conv.endSession(); } catch (e) {} return; }
        connected = true;
        if (stall) { clearTimeout(stall); stall = null; }
        setMode('listening');
        end.disabled = false; mute.disabled = false;
        t0 = Date.now();
        // The call ends at LIMIT: 25 minutes (the cap on every interviewer in ElevenLabs), or sooner when the server says so, in
        // which case this page ends it. Warn the candidate on screen and tell the interviewer, so they say it out loud too.
        var fired = {};
        var CHECKS = [
          { at: 300, text: 'About 5 minutes left. Start moving toward your recommendation.',
            tell: 'TIME CHECK: about five minutes remain; the call ends automatically at ' + END + '. At your next natural pause, tell the candidate in one short sentence that you are close to time, ' + (wasFree ? 'finish the step you are on and go to the standard closing. There is no extension.' : 'then carry on with the case (pose the extension if you have not yet, or go to the standard closing).') + ' Do not ask for a recommendation now: the standard closing asks for it once, and if the candidate has already given a complete recommendation you do not ask again.' },
          { at: 120, text: '2 minutes left. Wrap up with your recommendation.',
            tell: 'TIME CHECK: two minutes remain. Go to the standard closing now. If the candidate has already given a recommendation with its rationale, key risks and next steps, do not ask for it again: say "Thank you, that covers it." and close. If one element is missing, ask only for that element, once.' },
          { at: 60, text: '1 minute left. The interview ends automatically at ' + END + '.',
            tell: 'TIME CHECK: one minute remains. Thank the candidate and close the interview now; the call will end automatically.' }
        ];
        timer = setInterval(function () {
          var sec = Math.floor((Date.now() - t0) / 1000), remain = LIMIT - sec;
          clock.textContent = mmss(sec);
          left.textContent = remain > 0 ? mmss(remain) + ' left' : 'Time is up';
          left.classList.toggle('is-low', remain <= 300);
          if (remain <= 0 && LIMIT < CAP_SECS && conv && conv.endSession) { clearInterval(timer); timer = null; end.disabled = true; conv.endSession().then(finish, finish); return; }
          CHECKS.forEach(function (c) {
            if (remain <= c.at && !fired[c.at]) {
              fired[c.at] = true;
              warn.textContent = c.text; warn.hidden = false;
              try { if (conv && conv.sendContextualUpdate) conv.sendContextualUpdate(c.tell); } catch (e) {}
            }
          });
        }, 1000);
        raf = requestAnimationFrame(animate);
      },
      onModeChange: function (m) { setMode(m && m.mode === 'speaking' ? 'speaking' : 'listening'); },
      onMessage: function (m) {
        if (!m || !m.message) return;
        addLine(m.source === 'user' ? 'user' : 'ai', String(m.message));
        if (m.source !== 'user' && window.MadaLibrary) window.MadaLibrary.mentioned(m.message).forEach(showExhibit);
      },
      onDisconnect: function () { if (connected) finish(); else giveUp(); },
      onError: function () { if (!connected) giveUp(); else stat.textContent = 'There was a connection problem.'; }
    }).then(function (c) {
      conv = c;
      if (aborted) { try { c.endSession().catch(function () {}); } catch (e) {} return; }
      mute.addEventListener('click', function () {
        muted = !muted;
        try { c.setMicMuted(muted); } catch (e) { muted = !muted; return; }
        mute.textContent = muted ? 'Unmute' : 'Mute';
        mute.classList.toggle('is-on', muted);
      });
      end.addEventListener('click', function () { end.disabled = true; c.endSession().then(finish, finish); });
    }, function () {
      giveUp();
    });
  }

  // ---------------------------------------------------------------- 5. the report
  function waitForReport(sessionId, reason, secs, capMin) {
    hold(false);
    clear();
    var card = el('div', 'call-stage call-wait');
    var ring = el('div', 'mada-loader-ring'); ring.setAttribute('aria-hidden', 'true');
    ring.style.margin = '0 auto 20px';
    card.appendChild(ring);
    card.appendChild(el('h3', 'call-name', reason === 'cap' ? 'Your interview has ended' : 'Preparing your report'));
    if (reason === 'cap') card.appendChild(el('p', 'call-status', 'The interview reached its ' + (capMin || CAP_MIN) + '-minute limit, so the call ended automatically. Your report is on its way.'));
    var stat = el('p', 'call-status', who() + '’s notes are being scored. This usually takes about a minute. Keep this page open.');
    card.appendChild(stat);
    app.appendChild(card);
    var tries = 0;
    var steps = ['Collecting your transcript\u2026', 'Checking each answer against the case\u2026', 'Scoring your skills\u2026', 'Writing your feedback\u2026'];
    (function poll() {
      tries++;
      stat.textContent = steps[Math.min(steps.length - 1, Math.floor(tries / 6))] + ' This usually takes under a minute. Keep this page open.';
      post('/functions/v1/interview-status', { session_id: sessionId }, token).then(function (r) {
        if (r.status === 401) return expire('Your session expired. Sign in again to see your report; it has also been emailed to you.');
        return r.json().then(function (j) {
          if (j.status === 'ready') {
            window.MadaReport.render(j.report, app, undefined, j.difficulty, j.study, j.debrief, j.depth);
            if (wasFree) {
              // The first (free) report is on screen. Offer more, once, a moment after the person has seen it.
              ev('free_interview_completed', { context: 'case' }); ev('free_report_viewed', { context: 'case' });
              setTimeout(function () { if (window.MadaUpgrade) window.MadaUpgrade.open({ context: 'free_report', auto: true }); }, 2500);
              wasFree = false;
            }
            return;
          }
          if (j.status === 'in_review') return say('Your report needs a little more time. We will email it to ' + email + ' as soon as it is ready.');
          if (j.status === 'failed') return say('We could not score this call. It may have been too short, or there was a technical problem. Please email us and we will sort it out.');
          if (j.status === 'expired') return say('This call did not start in time. You can start again.');
          if (tries > 110) return say('Your report is taking longer than usual. We will email it to ' + email + ' when it is ready.');
          setTimeout(poll, 2000);
        });
      }, function () { if (tries > 110) say('We lost the connection. Your report will be emailed to ' + email + '.'); else setTimeout(poll, 6000); });
    })();
  }

  if (!ready()) { say('Case Interviews are opening soon.'); return; }
  (S ? S.restore(API, KEY) : Promise.resolve(null)).then(function (saved) {
    if (saved) { token = saved.token; email = saved.email; gate(); }
    else signInForm(paidReturn ? 'Payment received. Sign in with the same email to continue to your interview.' : undefined);
  });
})();
