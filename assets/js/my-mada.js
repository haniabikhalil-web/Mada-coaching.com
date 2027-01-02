// "My Mada": one sign-in, and everything the candidate has in one place: the maths drills subscription and progress,
// AI case interview credits and reports. Reads only from existing endpoints; every string is written with textContent.
(function () {
  // The database is in Frankfurt. Without this, someone in the Gulf gets a server in Mumbai and every read crosses the world twice.
  function near(p) { return p.indexOf('/functions/') === 0 ? p + '?forceFunctionRegion=eu-central-1' : p; }
  var app = document.getElementById('account-app');
  if (!app) return;
  var API = app.getAttribute('data-api');
  var KEY = app.getAttribute('data-key');
  var MATHS_ON = app.getAttribute('data-maths') === '1';
  var MATHS_URL = app.getAttribute('data-maths-url') || '../maths/';
  var START = app.getAttribute('data-start') || '../case-practice/start/';
  var REPORTS = app.getAttribute('data-reports') || '../reports/';
  var BOOK = app.getAttribute('data-book') || '../../expert/';
  var ACADEMY = app.getAttribute('data-learn') || '../learn/';
  var S = window.MadaSession;
  var UI = window.MadaUI;
  var token = null, email = '';
  // Stripe sends a pass buyer back with ?pass=1; the pass appears a few seconds later, when the payment webhook has run.
  var paidPass = /[?&]pass=1\b/.test(location.search), passTries = 0;
  var paidAddon = (/[?&]addon=(interviews5|interviews10|hour|coach_session)\b/.exec(location.search) || [])[1] || '';
  // Stripe sends the buyer back here only after paying, so this is the purchase-completed moment. Sent once per return, with ids only.
  (function () {
    var key = paidPass ? 'pass' : paidAddon ? 'addon:' + paidAddon : '';
    if (!key) return;
    try { var stamp = key + ':' + Math.floor(Date.now() / 600000); if (sessionStorage.getItem('mada_purchase_sent') === stamp) return; sessionStorage.setItem('mada_purchase_sent', stamp); } catch (e) {}
    function sendLater(n, p) { var t = 0; (function w() { if (window.MadaEvent) window.MadaEvent(n, p); else if (t++ < 20) setTimeout(w, 250); })(); }
    if (paidPass) sendLater('purchase_completed', { context: 'pass' });
    else { sendLater('addon_purchased', { addon: paidAddon }); if (paidAddon === 'coach_session') sendLater('coaching_package_purchased', { addon: paidAddon }); }
  })();

  // The product catalog (names, text, icons, status, links, CTA labels, prices) is written once, in the build, from the site config.
  // Every tile on this page, owned or in Explore more, reads from it; nothing about a product is typed again below.
  var CAT = {};
  try { JSON.parse(app.getAttribute('data-catalog') || '[]').forEach(function (p) { CAT[p.id] = p; }); } catch (e) {}
  function P(id) { return CAT[id] || { id: id, name: id, text: '', icon: '', status: 'soon', href: '', cta: '', price: '' }; }

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = text;
    return n;
  }
  function clear() { while (app.firstChild) app.removeChild(app.firstChild); }
  function say(msg) { clear(); app.appendChild(el('p', 'muted', msg)); }
  function spin(msg) {
    clear();
    var box = el('div', 'mada-loader'); box.setAttribute('role', 'status');
    var ring = el('div', 'mada-loader-ring'); ring.setAttribute('aria-hidden', 'true');
    box.appendChild(ring); box.appendChild(el('p', 'muted', msg));
    app.appendChild(box);
  }
  function loadFailed() {
    clear();
    var box = el('div', 'mada-loader'); box.setAttribute('role', 'alert');
    box.appendChild(el('h2', null, 'That took longer than expected'));
    box.appendChild(el('p', 'muted', paidPass || paidAddon ? 'We could not open your account, so we cannot confirm your payment yet. Please do not pay again. Wait a minute and try again, or email hello@mada-coaching.com and we will check it for you.' : 'We could not load your account. Check your connection and try again.'));
    var b = el('button', 'btn btn-primary', 'Try again'); b.type = 'button'; b.addEventListener('click', load);
    box.appendChild(b); app.appendChild(box);
  }
  function ready() { return API && KEY && API.indexOf('https://') === 0 && S; }
  function post(path, body, bearer) {
    var h = { 'content-type': 'application/json', apikey: KEY };
    if (bearer) h.authorization = 'Bearer ' + bearer;
    var ctl = typeof AbortController === 'function' ? new AbortController() : null;
    var t = ctl ? setTimeout(function () { ctl.abort(); }, 15000) : null;
    var req = fetch(API.replace(/\/+$/, '') + near(path), { method: 'POST', headers: h, body: JSON.stringify(body), signal: ctl ? ctl.signal : undefined });
    if (t) req.then(function () { clearTimeout(t); }, function () { clearTimeout(t); });
    return req;
  }
  function link(text, href, cls) { var a = el('a', cls || 'btn btn-ghost btn-sm', text); a.href = href; return a; }
  function fmtDate(iso) { var d = new Date(iso); return isNaN(d) ? '' : d.toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' }); }
  function stripeUrl(u) { try { var x = new URL(u); return x.protocol === 'https:' && /(^|\.)stripe\.com$/.test(x.hostname) ? x.href : ''; } catch (e) { return ''; } }

  // ---------------------------------------------------------------- sign in (existing accounts only, same as My reports)
  // This page signs in existing accounts only and, for privacy, does not say whether an email has one. Someone new needs the way in.
  function newHere() {
    var p = el('p', 'muted small', 'New to Mada, or no code arriving? ');
    p.appendChild(link('Create your free account', START, 'mm-manage'));
    return p;
  }
  function signInForm(msg) {
    clear(); hero(false);
    var form = el('form', 'rp-form card');
    form.appendChild(el('h3', null, 'Sign in to My Mada'));
    form.appendChild(el('p', 'muted', msg || (paidPass || paidAddon ? 'Payment received. Sign in with the same email you used to buy and your purchase will be here.' : 'Enter the email you use with Mada. We will email you a one-time code.')));
    var input = el('input'); input.type = 'email'; input.required = true; input.autocomplete = 'email'; input.placeholder = 'you@example.com';
    input.setAttribute('aria-label', 'Email address');
    var btn = el('button', 'btn btn-primary', 'Email me a code'); btn.type = 'submit';
    form.appendChild(input); form.appendChild(btn); form.appendChild(newHere());
    form.addEventListener('submit', function (e) {
      e.preventDefault(); btn.disabled = true; email = input.value.trim();
      post('/auth/v1/otp', { email: email, create_user: false }).then(function () { codeForm(); },
        function () { signInForm('Could not reach the sign-in service. Try again.'); });
    });
    app.appendChild(form);
  }
  function codeForm() {
    clear();
    var form = el('form', 'rp-form card');
    form.appendChild(el('h3', null, 'Enter your code'));
    form.appendChild(el('p', 'muted', 'If that email has a Mada account, a code is on its way. It can take a minute.'));
    var input = el('input'); input.type = 'text'; input.inputMode = 'numeric'; input.required = true; input.autocomplete = 'one-time-code';
    input.setAttribute('aria-label', 'One-time code');
    var btn = el('button', 'btn btn-primary', 'Open My Mada'); btn.type = 'submit';
    form.appendChild(input); form.appendChild(btn); form.appendChild(newHere());
    form.addEventListener('submit', function (e) {
      e.preventDefault(); btn.disabled = true;
      post('/auth/v1/verify', { type: 'email', email: email, token: input.value.trim() }).then(function (r) {
        return r.ok ? r.json() : Promise.reject();
      }).then(function (j) { token = j.access_token; S.save(token, email, j.refresh_token, j.expires_in); load(); },
        function () { signInForm('That code did not work. Request a new one.'); });
    });
    app.appendChild(form);
  }

  // ---------------------------------------------------------------- data
  function call(path, body) {
    return post(path, body, token).then(function (r) {
      if (r.status === 401) return { unauthorised: true };
      if (!r.ok) return { error: true };
      return r.json().then(function (j) { return { ok: true, data: j }; }, function () { return { error: true }; });
    }, function () { return { error: true }; });
  }
  function load() {
    spin('Loading your account…');
    Promise.all([
      MATHS_ON ? call('/functions/v1/maths-access', { action: 'status' }) : Promise.resolve({ off: true }),
      call('/functions/v1/interview-checkout', { action: 'balance' }),
      call('/functions/v1/interview-report', {}),
      MATHS_ON ? call('/functions/v1/maths-progress', { action: 'get' }) : Promise.resolve({ off: true }),
      call('/functions/v1/pass-access', { action: 'status' }),
      call('/functions/v1/academy-access', { action: 'status' }),
      call('/functions/v1/prep-access', { action: 'status' })
    ]).then(function (res) {
      if (res[3] && res[3].ok && res[3].data && Array.isArray(res[3].data.attempts)) serverAttempts = res[3].data.attempts;
      var passRes = res[4], acadRes = res[5], prepRes = res[6];
      if (paidPass && !(prepRes && prepRes.ok && prepRes.data.active) && !(prepRes && prepRes.unauthorised) && passTries < 8) {
        passTries++; spin('Confirming your payment…'); return setTimeout(load, 2500);
      }
      res = res.slice(0, 3);
      if (res.some(function (x) { return x.unauthorised; })) {
        return S.recover(API, KEY).then(function (ok) {
          if (ok) { location.reload(); return; }
          S.clear(); token = null; signInForm('Your session expired. Sign in again.');
        });
      }
      if (paidAddon && !passTries && !(prepRes && prepRes.unauthorised)) { passTries = 1; spin('Confirming your payment\u2026'); return setTimeout(load, 4000); }
      try { show(res[0], res[1], res[2], passRes, acadRes, prepRes); } catch (e) { if (window.console) console.error('My Mada could not render:', e); loadFailed(); }
    }, loadFailed);
  }

  // Local maths progress (kept by the drills page in this browser, per email)
  var serverAttempts = null;
  function mathsProgress() {
    if (serverAttempts && serverAttempts.length) {
      var oks = serverAttempts.filter(function (r) { return r.ok; }).length;
      return { n: serverAttempts.length, pct: Math.round(100 * oks / serverAttempts.length) };
    }
    try {
      var a = JSON.parse(localStorage.getItem('mada_maths_attempts:' + String(email).toLowerCase()) || '[]');
      if (!Array.isArray(a) || !a.length) return null;
      var ok = a.filter(function (r) { return r.ok; }).length;
      return { n: a.length, pct: Math.round(100 * ok / a.length) };
    } catch (e) { return null; }
  }

  // ---------------------------------------------------------------- page
  // One product tile, built from its catalog entry p with the shared card. o (all optional) is what only this account knows:
  // {owned, text, note, pill, pillCls, cta:{text,href}, manage:fn}. Anything not given here comes from the catalog.
  function tile(p, o) {
    o = o || {};
    var owned = !!o.owned, soon = p.status !== 'live';
    var cta = o.cta || (!soon && p.href && p.cta ? { text: p.cta, href: p.href } : null);
    var foot = null;
    if (cta || owned) {
      foot = el('div', 'mm-foot');
      if (!owned && !soon && p.price) foot.appendChild(el('p', 'mm-price', p.price));
      if (cta) foot.appendChild(link(cta.text, cta.href, owned ? 'btn btn-primary btn-sm' : 'btn btn-ghost btn-sm'));
      if (owned) {
        // Same row, same size, in every owned tile; an empty row where there is no subscription keeps the buttons level
        var mrow = el('div', 'mm-mrow');
        if (o.extra) mrow.appendChild(link(o.extra.text, o.extra.href, 'mm-manage'));
        if (o.manage) {
          var m = el('button', 'mm-manage', 'Manage subscription'); m.type = 'button';
          m.addEventListener('click', function () { o.manage(m); });
          mrow.appendChild(m);
        }
        foot.appendChild(mrow);
      }
    }
    return UI.card({
      cls: 'mm-tile ' + (owned ? 'owned' : 'explore'), icon: p.icon, title: p.name,
      text: o.text !== undefined ? o.text : p.text, note: o.note,
      badge: o.pill || (soon ? 'Coming soon' : ''), badgeCls: o.pill ? (o.pillCls || '') : (soon ? 'soon' : ''), foot: foot
    });
  }
  function portal(fn) {
    return function (btn) {
      btn.disabled = true;
      call(fn, { action: 'portal' }).then(function (r) {
        var u = r.ok && stripeUrl(r.data && r.data.url);
        if (u) { location.href = u; return; }
        btn.disabled = false; window.alert('Could not open the billing page. Try again shortly, or email hello@mada-coaching.com.');
      });
    };
  }
  function renewal(d) { return d && d.renewsOn ? (d.cancelsAtPeriodEnd ? 'Ends on ' : 'Renews on ') + fmtDate(d.renewsOn) + '.' : ''; }
  // ---------------------------------------------------------------- the pass panel
  var MP = window.MadaPricing || { passes: {}, addons: {}, coachSessionValidDays: 180, coachCancelNoticeHours: 24 };
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : many); }
  function minsText(m) { m = Math.max(0, Math.floor(m || 0)); var h = Math.floor(m / 60), r = m % 60; return h ? (r ? h + ' h ' + r + ' min' : h + (h === 1 ? ' hour' : ' hours')) : r + ' min'; }
  function ev(name, params) { try { if (window.MadaEvent) window.MadaEvent(name, params || {}); } catch (e) {} }
  function meter(label, value, used, total, aria) {
    var li = el('li', 'mm-meter');
    var top = el('div', 'mm-meter-top'); top.appendChild(el('span', null, label)); top.appendChild(el('b', null, value));
    li.appendChild(top);
    if (total > 0) {
      var bar = el('div', 'mm-bar'); bar.setAttribute('role', 'progressbar'); bar.setAttribute('aria-label', aria || label);
      bar.setAttribute('aria-valuemin', '0'); bar.setAttribute('aria-valuemax', String(total)); bar.setAttribute('aria-valuenow', String(Math.max(0, Math.min(total, used))));
      var i = el('i'); i.style.width = Math.round(100 * Math.max(0, Math.min(total, used)) / total) + '%'; bar.appendChild(i); li.appendChild(bar);
    }
    return li;
  }
  function checkout(plan, kind, btn, note) {   // kind: 'addon' or 'upgrade'
    ev('paid_package_selected', { plan: plan, context: 'my_mada' });
    btn.disabled = true; btn.setAttribute('data-paying', '1'); note.textContent = 'Opening the secure payment page\u2026';
    call('/functions/v1/prep-access', kind === 'upgrade' ? { action: 'checkout', plan: plan, upgrade: true } : { action: 'checkout', plan: plan }).then(function (r) {
      if (r.unauthorised) { btn.disabled = false; return S.recover(API, KEY).then(function (ok) { if (ok) location.reload(); }); }
      var u = r.ok && r.data && r.data.url;
      if (u && String(u).indexOf('https://') === 0) { ev(kind === 'addon' ? 'addon_checkout_started' : 'checkout_started', { plan: plan, context: 'my_mada' }); location.href = u; return; }
      btn.disabled = false; btn.removeAttribute('data-paying');
      try { if (window.MadaSafety) window.MadaSafety.problem('checkout_failed'); } catch (e) {}
      note.textContent = 'We could not open the payment page. You have not been charged. Please try again, or email hello@mada-coaching.com and we will help.';
    });
  }
  function addonRows(d, note) {
    var avail = {};
    (d.addons || []).forEach(function (a) { if (a.available) avail[a.id] = true; });
    var box = el('div', 'mm-addon-list');
    ['interviews5', 'interviews10', 'hour', 'coach_session'].forEach(function (id) {
      var a = MP.addons[id];
      if (!a || !avail[id]) return;
      var row = el('div', 'mm-addon');
      var info = el('div', 'mm-addon-info'); info.appendChild(el('b', null, a.name));
      info.appendChild(el('span', null, a.coachSessions
        ? 'You can use it for ' + MP.coachSessionValidDays + ' days from purchase, even after your access ends.'
        : 'It ends on ' + fmtDate(d.expiresAt) + ' and does not extend your access.'));
      var b = el('button', 'btn btn-ghost btn-sm', 'Add for $' + a.price); b.type = 'button';
      b.addEventListener('click', function () { checkout(id, 'addon', b, note); });
      row.appendChild(info); row.appendChild(b); box.appendChild(row);
    });
    return box;
  }
  // Straight after paying: what opened, until when, and one button into it.
  function welcomeIn(d) {
    try { sessionStorage.removeItem('mada_checkout'); } catch (e) {}
    var p = MP.passes[d.plan], name = (p && p.name) || d.planName || 'Your pass', learnOnly = d.open && !d.open.mocks;
    var box = el('div', 'mm-paid'); box.setAttribute('role', 'status');
    box.appendChild(el('p', 'co-k', 'Payment received'));
    box.appendChild(el('h2', null, name + ' is open'));
    box.appendChild(el('p', null, 'Your access is open until ' + fmtDate(d.expiresAt) + '. ' + (learnOnly ? 'Every lesson, video and exercise is ready, and so are the case maths drills.'
      : 'Your interviews, your stories and the whole of Mada Academy are ready.') + (d.coach && d.coach.left > 0 ? ' Ask for your expert sessions below when you want them.' : '')));
    var row = el('div', 'btn-row');
    row.appendChild(link(learnOnly ? 'Start learning' : 'Start an interview', learnOnly ? app.getAttribute('data-learn') : START, 'btn btn-primary'));
    if (!learnOnly) row.appendChild(link('Go to Mada Academy', app.getAttribute('data-learn'), 'btn btn-ghost'));
    box.appendChild(row);
    return box;
  }
  // Moving up at the difference. The server works out the price from what was really paid; nothing is shown when there is nothing to move up to.
  function upgradeBlock(d) {
    var list = (d.upgrades || []).filter(function (u) { return MP.passes[u.plan]; });
    if (!list.length) return null;
    var box = el('div', 'mm-up'), note = el('p', 'mm-note'); note.setAttribute('role', 'status');
    box.appendChild(el('h3', null, 'Move up and pay only the difference'));
    list.forEach(function (u) {
      var p = MP.passes[u.plan], cost = '$' + (u.priceCents / 100).toFixed(u.priceCents % 100 ? 2 : 0);
      var row = el('div', 'mm-addon'), info = el('div', 'mm-addon-info');
      info.appendChild(el('b', null, p.name)); info.appendChild(el('span', null, UP[u.plan] + ' Your access still ends on ' + fmtDate(u.expiresAt) + '.'));
      var b = el('button', 'btn btn-ghost btn-sm', 'Upgrade for ' + cost); b.type = 'button';
      b.addEventListener('click', function () { checkout(u.plan, 'upgrade', b, note); });
      row.appendChild(info); row.appendChild(b); box.appendChild(row);
    });
    box.appendChild(note);
    return box;
  }
  var UP = { essential90: 'Adds 15 AI interviews with reports, Craft Your Stories and an hour with Nour.', pro90: 'Up to 40 AI interviews, detailed reports and 4 hours with Nour.',
    complete90: 'Up to 40 AI interviews, detailed reports, 4 hours with Nour and 2 expert sessions.' };

  // What a coach needs to know to agree a time in one email. It reaches the team as the request's note (500 characters on the server).
  function sessionForm(note) {
    var f = el('form', 'mm-ask');
    function field(label, input) { var l = el('label'); l.appendChild(el('span', null, label)); l.appendChild(input); f.appendChild(l); return input; }
    var topic = field('What do you want to work on?', el('select'));
    ['A full practice case', 'One part of the case (structure, maths, recommendation)', 'Fit interview and my stories', 'CV and applications', 'I am not sure yet'].forEach(function (t) { topic.appendChild(el('option', null, t)); });
    var when = field('When are you free in the next two weeks?', el('textarea'));
    when.required = true; when.rows = 3; when.maxLength = 200; when.placeholder = 'For example: Monday and Wednesday after 6 pm, Saturday morning';
    var more = field('Anything the coach should know? (optional)', el('textarea'));
    more.rows = 2; more.maxLength = 120; more.placeholder = 'For example: first round with Bain on 20 January';
    var send = el('button', 'btn btn-primary btn-sm', 'Send my request'); send.type = 'submit'; f.appendChild(send);
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      if (!when.value.trim()) { note.textContent = 'Tell us when you are free, so that we can suggest a time.'; when.focus(); return; }
      var zone = ''; try { zone = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e2) { /* left out */ }
      send.disabled = true; note.textContent = '';
      var text = 'Work on: ' + topic.value + '. Free: ' + when.value.trim() + (zone ? ' (' + zone + ' time)' : '') + (more.value.trim() ? '. Also: ' + more.value.trim() : '');
      call('/functions/v1/prep-access', { action: 'coach_request', note: text.replace(/\s+/g, ' ').slice(0, 500) }).then(function (r) {
        if (r.ok) { ev('coaching_session_requested', { context: 'my_mada' }); load(); return; }
        send.disabled = false; note.textContent = 'We could not send your request. Please try again, or email ' + (app.getAttribute('data-email') || 'hello@mada-coaching.com') + '.';
      });
    });
    return f;
  }
  function coachBlock(d) {
    var c = d.coach || { total: 0, taken: 0, left: 0 };
    var sessions = (d.coachSessions || []).filter(function (x) { return x.status === 'requested' || x.status === 'scheduled'; });
    if (!(c.total > 0) && !sessions.length) return null;
    var box = el('div', 'mm-coachblock');
    var note = el('p', 'mm-note'); note.setAttribute('role', 'status');
    sessions.forEach(function (x) {
      var row = el('div', 'mm-session');
      row.appendChild(el('span', null, x.status === 'scheduled' && x.scheduledFor
        ? 'Session scheduled for ' + new Date(x.scheduledFor).toLocaleString(undefined, { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })
        : 'Session requested on ' + fmtDate(x.requestedAt) + '. We will email you to agree a time.'));
      var b = el('button', 'mm-manage', 'Cancel'); b.type = 'button';
      b.addEventListener('click', function () {
        var late = x.status === 'scheduled' && x.scheduledFor && (new Date(x.scheduledFor) - Date.now()) < MP.coachCancelNoticeHours * 3600000;
        if (late && !window.confirm('This session starts in less than ' + MP.coachCancelNoticeHours + ' hours. If you cancel now it counts as taken. Cancel anyway?')) return;
        b.disabled = true;
        call('/functions/v1/prep-access', { action: 'coach_cancel', id: x.id }).then(function (r) { if (r.ok) load(); else { b.disabled = false; note.textContent = 'We could not cancel that. Please try again.'; } });
      });
      row.appendChild(b); box.appendChild(row);
    });
    if (c.left > 0) {
      var ask = el('button', 'btn btn-primary btn-sm', 'Request a coaching session'); ask.type = 'button';
      ask.addEventListener('click', function () { ask.replaceWith(sessionForm(note)); });
      box.appendChild(ask);
    }
    box.appendChild(note);
    return box;
  }
  function planPanel(d, active) {
    var panel = el('section', 'card mm-plan'); panel.setAttribute('aria-labelledby', 'mm-plan-h');
    var head = el('header', 'mm-plan-head');
    var l = el('div'); l.appendChild(el('p', 'mm-plan-tag', 'What you have'));
    // Two products bought apart are two names here, each with its own end below. An older answer without the list has one name.
    var passes = active && d.passes && d.passes.length ? d.passes : active ? [{ plan: d.plan, name: d.planName, expiresAt: d.expiresAt }] : [];
    var label = function (p) { return (MP.passes[p.plan] || {}).name || p.name; };
    var h = el('h2', null, active ? passes.map(label).join(' and ') : (d.lastPass ? label({ plan: d.lastPass.plan, name: d.lastPass.planName }) : 'Expert coaching')); h.id = 'mm-plan-h'; l.appendChild(h);
    head.appendChild(l);
    var last = passes.reduce(function (m, p) { return !m || new Date(p.expiresAt) > new Date(m) ? p.expiresAt : m; }, d.expiresAt);
    var days = active ? Math.max(1, Math.ceil((new Date(last) - Date.now()) / 86400000)) : 0;
    var r = el('p', 'mm-plan-days');
    if (active) { r.appendChild(el('b', null, String(days))); r.appendChild(document.createTextNode(days === 1 ? ' day left' : ' days left')); r.appendChild(el('small', null, 'Ends on ' + fmtDate(last) + '. Does not renew.')); }
    else if (d.lastPass) { r.appendChild(el('small', null, 'Your access ended on ' + fmtDate(d.lastPass.expiredAt) + '.')); }
    head.appendChild(r); panel.appendChild(head);

    // What is open, product by product, and until when.
    var open = active ? (d.open || { academy: d.expiresAt, maths: d.expiresAt, mocks: d.expiresAt, stories: d.expiresAt }) : {};
    if (active) {
      var has = el('ul', 'mm-open');
      var row = function (name, text, until) {
        var li = el('li', until ? 'on' : 'off'); li.appendChild(el('b', null, name)); li.appendChild(el('span', null, until ? text : 'Not included'));
        li.appendChild(el('em', null, until ? 'Until ' + fmtDate(until) : '')); has.appendChild(li);
      };
      row('Mada Academy', 'Lessons, videos, exercises and case maths drills', open.academy);
      row('Mada AI Interviews', d.depth === 'standard' ? 'Interviews, scored reports and Craft Your Stories' : 'Interviews, detailed reports, improvement plans and Craft Your Stories', open.mocks);
      panel.appendChild(has);
    }

    var meters = el('ul', 'mm-meters');
    var interviewsOut = false, nourOut = false;
    if (active) {
      var counted = typeof d.interviewsLeft === 'number' && !d.unlimited;
      if (d.unlimited) meters.appendChild(meter('AI mock interviews', 'No limit within fair use', 0, 0));
      else if (counted && (open.mocks || d.interviewsLeft > 0)) {
        var used = typeof d.interviewsUsed === 'number' ? d.interviewsUsed : Math.max(0, d.interviewsTotal - d.interviewsLeft), tot = d.interviewsTotal || (used + d.interviewsLeft);
        interviewsOut = d.interviewsLeft <= 0;
        meters.appendChild(meter('AI mock interviews', d.interviewsLeft + ' left of ' + tot, used, tot, 'Interviews used'));
      }
      if (d.minutesTotal > 0) {
        nourOut = d.minutesLeft <= 0 && counted;
        meters.appendChild(meter('Nour live voice', minsText(d.minutesLeft) + ' left of ' + minsText(d.minutesTotal), d.minutesTotal - d.minutesLeft, d.minutesTotal, 'Nour time used'));
      }
    }
    var c = d.coach || { total: 0, left: 0 };
    if (c.total > 0) meters.appendChild(meter('Expert coaching sessions', c.left + ' left of ' + c.total, c.total - c.left, c.total, 'Coaching sessions used'));
    if (meters.children.length) panel.appendChild(meters);
    if (active && interviewsOut) panel.appendChild(el('p', 'mm-plan-out', 'You have used your mock interviews. Everything else you have stays open.'));
    else if (active && nourOut) panel.appendChild(el('p', 'mm-plan-out', 'You have used your live voice time with Nour. Written chat and your interviews are not affected.'));

    var acts = el('div', 'mm-plan-acts');
    var prices = (app.getAttribute('data-pricing') || '../../pricing/') + '#bundles';
    if (active && open.mocks && !interviewsOut) acts.appendChild(link('Start an interview', START, 'btn btn-primary btn-sm'));
    if (active && open.academy) acts.appendChild(link('Continue learning', ACADEMY, 'btn btn-sm ' + (open.mocks ? 'btn-ghost' : 'btn-primary')));
    // The way up is the upgrade block below. Without one (a free code has nothing to take off) the prices are a link away.
    var up = active ? upgradeBlock(d) : null;
    if (active && !up && (!open.mocks || d.depth === 'standard')) acts.appendChild(link('See larger passes', prices, 'btn btn-ghost btn-sm'));
    if (!active) acts.appendChild(link('See prices', app.getAttribute('data-pricing') || '../../pricing/', 'btn btn-ghost btn-sm'));
    panel.appendChild(acts);

    if (up) panel.appendChild(up);
    var cb = coachBlock(d); if (cb) panel.appendChild(cb);

    if (active) {
      var note = el('p', 'mm-note'); note.setAttribute('role', 'status');
      var rows = addonRows(d, note);
      if (rows.children.length) {
        var det = el('details', 'mm-addons'); if (interviewsOut || nourOut) det.open = true;
        det.appendChild(el('summary', null, 'Add more'));
        det.appendChild(rows); det.appendChild(note); panel.appendChild(det);
      }
    }
    return panel;
  }

  // Coaching sessions are booked and confirmed outside this account, so My Mada says where to book and where the details are,
  // and claims nothing about what has been booked.
  function coaching() {
    var g = el('div', 'mm-group');
    g.appendChild(el('h2', 'mm-label', 'My coaching'));
    var box = el('div', 'mm-coach');
    box.appendChild(el('p', null, 'Sessions with a Mada coach are arranged by email once you book, and your confirmation and calendar invite come from there. They are not shown in this account.'));
    var row = el('div', 'mm-coach-b');
    row.appendChild(link('Book a session', BOOK, 'btn btn-ghost btn-sm'));
    row.appendChild(link('Email us about a booking', 'mailto:' + (app.getAttribute('data-email') || 'hello@mada-coaching.com'), 'btn btn-ghost btn-sm'));
    box.appendChild(row);
    g.appendChild(box);
    return g;
  }

  function group(label, tiles) {
    var g = el('div', 'mm-group');
    g.appendChild(el('h2', 'mm-label', label));
    var grid = el('div', 'm-grid mm-grid');
    tiles.forEach(function (t) { grid.appendChild(t); });
    g.appendChild(grid);
    return g;
  }

  function hero(signedIn) {
    var t = document.getElementById('mm-title'), l = document.getElementById('mm-lede'), h = document.getElementById('mm-hero');
    if (!t || !l) return;
    if (signedIn) {
      t.textContent = 'Welcome back.';
      l.textContent = 'Pick up where you left off, or explore what else Mada can do for you.';
      if (h) h.classList.add('mm-compact');
    } else {
      t.textContent = 'Everything you have with Mada, in one place.';
      l.textContent = 'Sign in once for your Academy lessons, interviews and reports, stories, readiness results and expert sessions, and to see what is left on your pass.';
      if (h) h.classList.remove('mm-compact');
    }
    l.hidden = false;
    var w = app.parentNode; if (w) w.classList[signedIn ? 'add' : 'remove']('mm-wide');
    var sec = app.closest ? app.closest('section') : null; if (sec) sec.classList[signedIn ? 'add' : 'remove']('mm-sec');
  }

  function show(maths, bal, rep, pass, acad, prep) {
    clear(); hero(true);
    var top = el('div', 'acct-top mm-top');
    top.appendChild(el('span', 'muted', 'Signed in as ' + email));
    var out = el('button', 'mm-manage', 'Sign out'); out.type = 'button';
    out.addEventListener('click', function () { S.clear(); token = null; signInForm(); });
    var actions = el('span', 'mm-actions'); actions.appendChild(out);
    top.appendChild(actions);
    app.appendChild(top);

    var learning = [], practice = [], more = [], notes = [];
    var flash = /[?&]canceled=1\b/.test(location.search) ? 'Checkout was cancelled. You have not been charged.'
      : paidAddon ? 'Payment received. Your add-on is added within a minute. If it is not here after a refresh, email hello@mada-coaching.com.'
      : '';
    if (paidPass && prep && prep.ok && prep.data && prep.data.active) app.appendChild(welcomeIn(prep.data));
    if (flash) { var fl = el('p', 'rp-notice', flash); fl.setAttribute('role', 'status'); app.appendChild(fl); }
    var failed = function (what) { notes.push('We could not load ' + what + ' just now. Refresh in a minute.'); };

    var ex = {};   // Explore more tiles by catalog id; the order they appear in is set once, below

    // The pass: shown as one plan panel at the top (usage, actions, add-ons), not as a tile among the others.
    var prepOn = !!(prep && prep.ok && prep.data && prep.data.active);
    var planPanelEl = null;
    // Straight back from paying, and the pass could not be read: they may well have paid, so never leave them to guess and pay twice.
    if (prep && prep.error && paidPass) notes.push('We could not open your pass, so we cannot confirm your payment yet. Please do not pay again. Wait a minute and try again, or email hello@mada-coaching.com and we will check it for you.');
    else if (prep && prep.error) failed('your pass');
    else if (prep && prep.ok && prep.data && (prepOn || (prep.data.coach && prep.data.coach.left > 0) || (prep.data.coachSessions && prep.data.coachSessions.length))) planPanelEl = planPanel(prep.data, prepOn);
    else if (paidPass) {
      try { if (window.MadaSafety) window.MadaSafety.problem('pass_not_arrived'); } catch (e) {}
      notes.push('Your payment is still being confirmed. Refresh in a minute. If you were charged and your pass is not here, email hello@mada-coaching.com.');
    }

    // Practice Pass: a monthly subscription no longer sold; people who have it keep it
    var subOn = !!(pass && pass.ok && pass.data && pass.data.active);
    var passOn = subOn || (prepOn && (!prep.data.open || !!prep.data.open.mocks));   // Academy on its own does not cover interviews
    if (pass && pass.error) failed('your Practice Pass');
    else if (subOn) {
      practice.push(tile({ id: 'pass', name: 'Practice Pass', icon: 'unlimited', status: 'live' }, { owned: true, pill: 'Active', pillCls: 'good',
        text: 'Up to ' + pass.data.dailyLimit + ' interviews a day. Quality beats quantity, so space your sessions out and reflect on each report.', note: renewal(pass.data) + (typeof pass.data.minutesUsed === 'number' && pass.data.monthlyMinutes ? (renewal(pass.data) ? ' \u00b7 ' : '') + pass.data.minutesUsed + ' of ' + pass.data.monthlyMinutes + ' interview minutes used in the last ' + pass.data.monthlyWindowDays + ' days' : ''),
        cta: { text: 'Start an interview', href: START }, manage: portal('/functions/v1/pass-access') }));
    } else if (!prepOn) {
      ex.pass = true;
    }

    // Case Interviews (single credits)
    var credits = bal.ok && bal.data ? bal.data.credits : null;
    var list = rep.ok && rep.data ? (rep.data.reports || []) : null;
    if (credits === null && list === null) failed('your interviews');
    if (credits > 0 && !passOn) {
      practice.push(tile(P('case'), { owned: true, pill: credits + ' ready', pillCls: 'good',
        text: 'You have ' + credits + ' practice interview' + (credits === 1 ? '' : 's') + ' ready to use.',
        cta: { text: 'Start a practice interview', href: START } }));
    } else if (!passOn && credits !== null && bal.data && bal.data.free_first) {
      practice.push(tile(P('case'), { owned: true, pill: 'First one free', pillCls: 'good',
        text: 'Your first AI case interview is free: a short case with Tatiana, about 12 minutes, with a scored report.',
        cta: { text: 'Start your free interview', href: START } }));
    } else if (!passOn && credits !== null) {
      ex.case = true;
    }

    // Case Math Mastery
    if (!maths.off) {
      var mOn = !!(maths.ok && maths.data && maths.data.active);
      if (maths.error) failed('your Case Math Mastery');
      else if (mOn) {
        var pr = mathsProgress();
        learning.push(tile(P('maths'), { owned: true, pill: 'Active', pillCls: 'good',
          text: pr ? pr.n + ' questions answered, ' + pr.pct + '% correct.' : undefined, note: renewal(maths.data),
          cta: { text: 'Open Case Math Mastery', href: MATHS_URL }, manage: maths.data.renewsOn ? portal('/functions/v1/maths-access') : null }));
      } else {
        ex.maths = true;
      }
    }

    // Mada Academy
    var acadOn = !!(acad && acad.ok && acad.data && acad.data.active);
    if (acad && acad.error) failed('your Mada Academy access');
    else if (acadOn) {
      learning.push(tile(P('academy'), { owned: true, pill: 'Active', pillCls: 'good',
        text: 'All 20 modules, 93 lessons, 45 videos and Nour, your tutor.', note: renewal(acad.data),
        cta: { text: 'Continue learning', href: ACADEMY }, manage: acad.data.renewsOn ? portal('/functions/v1/academy-access') : null }));
    } else {
      ex.academy = true;
    }

    // Story bank and fit interviews, when the build lists them
    if (CAT.stories) practice.push(tile(P('stories'), { owned: true, cta: { text: 'Open My Stories', href: P('stories').href } }));
    var fitLive = P('fit').status === 'live';
    if (fitLive && (passOn || credits > 0)) practice.push(tile(P('fit'), { owned: true, pill: 'Ready', pillCls: 'good', cta: { text: 'Start a fit interview', href: P('fit').href } }));

    // Reports
    if (list && list.length) {
      practice.push(tile({ id: 'reports', name: 'Your reports', icon: 'reports', status: 'live' }, { owned: true, pill: list.length + (list.length === 1 ? ' report' : ' reports'),
        text: 'Every practice interview you have taken, with what to study next.', cta: { text: 'See my reports', href: REPORTS } }));
    }

    // The rest of the catalog: always something to explore. Coming-soon products are shown so the road ahead is visible.
    ['readiness', 'coach', 'cv'].forEach(function (id) { ex[id] = true; });
    ex.fit = !(fitLive && (passOn || credits > 0));
    ['pass', 'readiness', 'academy', 'case', 'maths', 'coach', 'fit', 'cv'].forEach(function (id) { if (ex[id] && P(id)) more.push(P(id)); });

    if (paidAddon) app.appendChild(el('p', 'rp-notice', 'Payment received. Your add-on appears in your plan within a minute. If you do not see it, refresh this page.'));
    if (/[?&]canceled=1\b/.test(location.search)) app.appendChild(el('p', 'rp-notice', 'Checkout was cancelled. You have not been charged.'));
    if (planPanelEl) app.appendChild(planPanelEl);
    if (learning.length) app.appendChild(group('Mada Academy: learn', learning));
    if (practice.length) app.appendChild(group('Mada AI Interviews: practise', practice));
    if (!learning.length && !practice.length) {
      var empty = el('div', 'mm-empty');
      empty.appendChild(el('h2', null, 'Nothing active yet.'));
      empty.appendChild(el('p', 'muted', 'Start with any of the options below. Your products and reports will show up here.'));
      app.appendChild(empty);
    }
    app.appendChild(coaching());
    notes.forEach(function (n) { app.appendChild(el('p', 'muted mm-err', n)); });
    app.appendChild(UI.exploreMore({ label: (learning.length || practice.length) ? 'Explore more' : 'Explore', products: more }));
    if (window.MadaProfile) {
      var pfHost = el('div', 'pf-host');
      app.insertBefore(pfHost, top.nextSibling);   // the first-time card sits right under "Signed in as"
      window.MadaProfile.mount({ api: API, key: KEY, email: email, token: function () { return token; }, bar: out, prompt: pfHost,
        expired: function () { return S.recover(API, KEY).then(function (ok) { if (ok) { location.reload(); return; } S.clear(); token = null; signInForm('Your session expired. Sign in again.'); }); } });
    }
  }

  if (!ready()) { say('My Mada is not available yet.'); return; }
  S.restore(API, KEY).then(function (saved) {
    if (saved) { token = saved.token; email = saved.email; load(); } else signInForm();
  });
})();
