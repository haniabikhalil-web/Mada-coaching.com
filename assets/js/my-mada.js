// Mada AI "My Mada": one sign-in, and everything the candidate has in one place: the maths drills subscription and progress,
// AI case interview credits and reports. Reads only from existing endpoints; every string is written with textContent.
(function () {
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
    box.appendChild(el('p', 'muted', 'We could not load your account. Check your connection and try again.'));
    var b = el('button', 'btn btn-primary', 'Try again'); b.type = 'button'; b.addEventListener('click', load);
    box.appendChild(b); app.appendChild(box);
  }
  function ready() { return API && KEY && API.indexOf('https://') === 0 && S; }
  function post(path, body, bearer) {
    var h = { 'content-type': 'application/json', apikey: KEY };
    if (bearer) h.authorization = 'Bearer ' + bearer;
    var ctl = typeof AbortController === 'function' ? new AbortController() : null;
    var t = ctl ? setTimeout(function () { ctl.abort(); }, 15000) : null;
    var req = fetch(API.replace(/\/+$/, '') + path, { method: 'POST', headers: h, body: JSON.stringify(body), signal: ctl ? ctl.signal : undefined });
    if (t) req.then(function () { clearTimeout(t); }, function () { clearTimeout(t); });
    return req;
  }
  function link(text, href, cls) { var a = el('a', cls || 'btn btn-ghost btn-sm', text); a.href = href; return a; }
  function fmtDate(iso) { var d = new Date(iso); return isNaN(d) ? '' : d.toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' }); }
  function stripeUrl(u) { try { var x = new URL(u); return x.protocol === 'https:' && /(^|\.)stripe\.com$/.test(x.hostname) ? x.href : ''; } catch (e) { return ''; } }

  // ---------------------------------------------------------------- sign in (existing accounts only, same as My reports)
  function signInForm(msg) {
    clear(); hero(false);
    var form = el('form', 'rp-form card');
    form.appendChild(el('h3', null, 'Sign in to My Mada'));
    form.appendChild(el('p', 'muted', msg || 'Enter the email you use with Mada. We will email you a one-time code.'));
    var input = el('input'); input.type = 'email'; input.required = true; input.autocomplete = 'email'; input.placeholder = 'you@example.com';
    input.setAttribute('aria-label', 'Email address');
    var btn = el('button', 'btn btn-primary', 'Email me a code'); btn.type = 'submit';
    form.appendChild(input); form.appendChild(btn);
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
    form.appendChild(input); form.appendChild(btn);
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
      l.textContent = 'Sign in once to see your Case Math Mastery, your Case Interviews and your reports, and to see how long your pass has left.';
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
    var failed = function (what) { notes.push('We could not load ' + what + ' just now. Refresh in a minute.'); };

    var ex = {};   // Explore more tiles by catalog id; the order they appear in is set once, below

    // Prep Pass: one payment, 30 or 90 days, with a pool of live voice minutes
    var prepOn = !!(prep && prep.ok && prep.data && prep.data.active);
    if (prep && prep.error) failed('your Prep Pass');
    else if (prepOn) {
      var d = prep.data, days = Math.max(1, Math.ceil((new Date(d.expiresAt) - Date.now()) / 86400000)) || 1;
      // A pass counts interviews and Nour time separately. One sold earlier (interviewsLeft is null) has one pool of voice minutes.
      var counted = typeof d.interviewsLeft === 'number';
      var unlimited = !!d.unlimited;
      var none = unlimited ? false : counted ? d.interviewsLeft <= 0 : !(d.minutesLeft > 0);
      if (d.plan === 'coach90') {
        var bk = el('p', 'rp-notice');
        bk.style.marginBottom = '24px';
        bk.appendChild(document.createTextNode('Your pass includes two 1:1 mock interviews with a coach. To book them, email '));
        bk.appendChild(link(app.getAttribute('data-email') || 'hello@mada-coaching.com', 'mailto:' + (app.getAttribute('data-email') || 'hello@mada-coaching.com') + '?subject=Book%20my%20two%20coach%20sessions', 'mm-manage'));
        bk.appendChild(document.createTextNode('.'));
        app.appendChild(bk);
      }
      practice.push(tile({ id: 'pass', name: 'Prep Pass', icon: 'unlimited', status: 'live' }, { owned: true, pill: days + (days === 1 ? ' day left' : ' days left'), pillCls: 'good',
        text: unlimited
          ? 'Unlimited AI practice, up to 3 interviews a day. Nour: ' + d.minutesLeft + ' of ' + d.minutesTotal + ' voice minutes left.'
          : counted
          ? d.interviewsLeft + ' of your pass interviews left (up to 3 a day). Nour: ' + d.minutesLeft + ' of ' + d.minutesTotal + ' voice minutes left.'
          : none ? 'You have used your voice time. Lessons, videos and written practice stay open.'
            : d.minutesLeft + ' of ' + d.minutesTotal + ' voice minutes left. Up to 3 interviews a day.',
        note: 'Ends on ' + fmtDate(d.expiresAt) + '. It does not renew.',
        cta: none ? { text: 'See Prep Passes', href: app.getAttribute('data-pricing') || '../../pricing/' } : { text: 'Start an interview', href: START } }));

    } else if (paidPass) {
      notes.push('Your payment is still being confirmed. Refresh in a minute. If you were charged and your pass is not here, email hello@mada-coaching.com.');
    }

    // Practice Pass: a monthly subscription no longer sold; people who have it keep it
    var subOn = !!(pass && pass.ok && pass.data && pass.data.active);
    var passOn = subOn || prepOn;   // either covers interviews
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
        text: 'Your first AI case interview is free. Choose an interviewer and a case, speak for about 12 minutes and get a scored report.',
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
        practice.push(tile(P('maths'), { owned: true, pill: 'Active', pillCls: 'good',
          text: pr ? pr.n + ' questions answered, ' + pr.pct + '% correct.' : undefined, note: renewal(maths.data),
          cta: { text: 'Open Case Math Mastery', href: MATHS_URL }, manage: maths.data.renewsOn ? portal('/functions/v1/maths-access') : null }));
      } else {
        ex.maths = true;
      }
    }

    // Mada Academy
    var acadOn = !!(acad && acad.ok && acad.data && acad.data.active);
    if (acad && acad.error) failed('your Mada Academy subscription');
    else if (acadOn) {
      learning.push(tile(P('academy'), { owned: true, pill: 'Active', pillCls: 'good',
        text: 'All 20 modules, 93 lessons, 45 videos and Nour, your tutor.', note: renewal(acad.data),
        cta: { text: 'Continue learning', href: ACADEMY }, manage: acad.data.renewsOn ? portal('/functions/v1/academy-access') : null }));
    } else {
      ex.academy = true;
    }

    // Story bank and fit interviews, when the build lists them
    if (CAT.stories) learning.push(tile(P('stories'), { owned: true, cta: { text: 'Open My Stories', href: P('stories').href } }));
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

    if (learning.length) app.appendChild(group('My learning', learning));
    if (practice.length) app.appendChild(group('My practice', practice));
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
