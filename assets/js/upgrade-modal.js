// One reusable upgrade dialog. It is opened only by a moment that says "you want more than you have": a free interview report, a
// locked Academy lesson, a second behavioural story, or a purchase whose interviews or Nour time have run out. It is never opened on page
// load and never while an interview is running (MadaUpgrade.hold). No countdowns, no fake scarcity.
//
//   MadaUpgrade.open({ context: 'free_report' | 'free_choice' | 'pro_report' | 'academy_lesson' | 'academy_from_report' | 'second_story' | 'allowance', kind: 'interviews' | 'nour', auto: true })
//     auto:true is for a moment the page chose (the report appeared): shown once per context per browser session.
//     auto omitted is for a click on a locked thing: always shown.
//   MadaUpgrade.hold(true) while an interview is in progress, hold(false) afterwards.
//
// Figures come from window.MadaPricing (generated from _src/pricing.py). Every string is written with textContent.
// Analytics carry the context, plan and add-on ids only: never a transcript, story, email or payment detail.
(function () {
  // The database is in Frankfurt. Without this, someone in the Gulf gets a server in Mumbai and every read crosses the world twice.
  function near(p) { return p.indexOf('/functions/') === 0 ? p + '?forceFunctionRegion=eu-central-1' : p; }
  var P = window.MadaPricing;
  if (!P) return;
  var held = false, openNow = null;

  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined && text !== null) n.textContent = text; return n; }
  function usd(n) { return '$' + n; }
  function hours(min) { var h = min / 60; h = h === Math.floor(h) ? h : Math.round(h * 10) / 10; return h + (h === 1 ? ' hour' : ' hours'); }
  function track(name, params) { try { if (window.MadaEvent) window.MadaEvent(name, params || {}); } catch (e) {} }

  function cfg() {
    var n = document.querySelector('[data-api][data-key]');
    return n ? { api: n.getAttribute('data-api'), key: n.getAttribute('data-key'), pricing: n.getAttribute('data-pricing') || '', start: n.getAttribute('data-start') || '' } : null;
  }
  function pricingUrl() {
    var c = cfg(), a = document.querySelector('a[href*="pricing"]');
    return (c && c.pricing) || (a && a.getAttribute('href')) || '/pricing/';
  }

  var COPY = {
    free_report: ['Ready for more practice?', 'Your free interview is done and your report is saved. With the Essential Pass you choose the interviewer, the case and the level: ' + P.passes.essential90.interviews + ' more interviews, each with a report, and the full Academy. 90 days, one payment, no renewal.'],
    free_choice: ['Choose your own interview with a pass.', 'The free interview is one short case with Tatiana. The Essential Pass opens every interviewer, case type and level, fit interviews and the full Academy.'],
    academy_lesson: ['This lesson is in the full Academy.', 'The first ' + P.free.academyLessons + ' lessons are free. Mada Academy opens every module, video and marked exercise. The Essential Pass adds AI interviews.'],
    academy_from_report: ['Study what cost you marks.', 'The lessons in your report are part of Mada Academy, with the videos and exercises that go with them. Your interviews and reports stay as they are.'],
    second_story: ['Add more stories to your story bank.', 'Your first story is free. Every pass lets you build and refine more with Nour, and use them in fit interviews.'],
    pro_report: ['See what to fix first.', (P.passes.pro90.onSale ? 'The Pro Pass' : 'The Complete Pass') + ' adds an improvement plan to each report, with your priorities in order and an exercise for each, and shows your progress by skill. It opens the full version of the reports you already have.' + (P.passes.pro90.onSale ? '' : ' The Pro Pass will have it too, and is coming soon.')],
    allowance_interviews: ['You have used your mock interviews.', 'Everything else you have stays open. You can add more interviews.'],
    allowance_nour: ['You have used your live voice time with Nour.', 'Everything else you have stays open, and you can keep writing to Nour. You can add more voice time.']
  };

  function fmtDate(iso) { var d = new Date(iso); return isNaN(d) ? '' : d.toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' }); }

  function session() {
    var c = cfg(), S = window.MadaSession;
    if (!c || !S) return Promise.resolve(null);
    return S.restore(c.api, c.key).then(function (s) { return s ? { token: s.token, c: c } : null; }, function () { return null; });
  }
  function call(s, body) {
    return fetch(s.c.api.replace(/\/+$/, '') + near('/functions/v1/prep-access'), {
      method: 'POST', headers: { 'content-type': 'application/json', apikey: s.c.key, authorization: 'Bearer ' + s.token }, body: JSON.stringify(body)
    });
  }

  function close(dialog, why, context) {
    if (!dialog.parentNode) return;
    dialog.parentNode.removeChild(dialog);
    document.body.classList.remove('um-open');
    document.removeEventListener('keydown', dialog._key, true);
    var back = dialog._opener; openNow = null;
    if (why) track('upgrade_modal_dismissed', { context: context, how: why });
    if (back && back.focus) { try { back.focus(); } catch (e) {} }
  }

  function buy(dialog, plan, kind, btn, note, context, upgrade) {
    track('paid_package_selected', { plan: plan, context: context });
    btn.disabled = true; btn.setAttribute('data-paying', '1'); note.textContent = 'Opening the secure payment page\u2026';
    function trouble() { btn.removeAttribute('data-paying'); try { if (window.MadaSafety) window.MadaSafety.problem('checkout_failed'); } catch (e) {} }
    session().then(function (s) {
      if (!s) { location.href = pricingUrl(); return null; }   // signed out: the pricing page leads to sign-in
      return call(s, upgrade ? { action: 'checkout', plan: plan, upgrade: true } : { action: 'checkout', plan: plan }).then(function (r) {
        return r.json().then(function (j) {
          if (r.ok && j.url && j.url.indexOf('https://') === 0) {
            track(kind === 'addon' ? 'addon_checkout_started' : 'checkout_started', { plan: plan, context: context });
            location.href = j.url; return;
          }
          btn.disabled = false; trouble();
          note.textContent = (j && j.error && j.error.message) || 'We could not open the payment page. You have not been charged. Please try again shortly.';
        });
      });
    }).then(null, function () { btn.disabled = false; trouble(); note.textContent = 'Could not reach the service. You have not been charged. Please try again.'; });
  }

  function planRow(dialog, id, context, note, alone) {
    var p = P.passes[id];
    var row = el('div', 'um-plan' + (id === P.recommended ? ' is-rec' : ''));
    var info = el('div', 'um-plan-info');
    var h = el('b', null, p.name); info.appendChild(h);
    if (id === P.recommended) info.appendChild(el('em', null, 'Recommended'));
    var bits = [];
    if (p.opens.indexOf('academy') >= 0) bits.push('full Academy');
    if (p.interviews) bits.push(p.interviews + ' AI mock interviews');
    bits.push(hours(p.nourMinutes) + ' with Nour');
    if (p.depth === 'advanced') bits.push('improvement plan and progress by skill');
    if (p.coachSessions) bits.push(p.coachSessions + ' expert coaching sessions');
    info.appendChild(el('span', null, bits.join(' \u00b7 ')));
    var price = el('div', 'um-price'); price.appendChild(el('b', null, usd(p.price))); price.appendChild(el('small', null, p.days + ' days, one payment'));
    var b = el('button', 'btn ' + (alone || id === P.recommended ? 'btn-primary' : 'btn-ghost') + ' btn-sm', p.cta); b.type = 'button';
    var up = null;
    b.addEventListener('click', function () { buy(dialog, id, 'pass', b, note, context, !!up); });
    // Someone with a pass running pays the difference. Filled in when the server answers; until then the ordinary price stands.
    row.setUpgrade = function (u) {
      if (!u || b.disabled) return;
      up = u; var cost = '$' + (u.priceCents / 100).toFixed(u.priceCents % 100 ? 2 : 0);
      price.firstChild.textContent = cost; price.lastChild.textContent = 'instead of ' + usd(p.price) + ', same end date'; b.textContent = 'Upgrade for ' + cost;
    };
    row.appendChild(info); row.appendChild(price); row.appendChild(b);
    return row;
  }

  function addonRow(dialog, id, context, note, endsOn) {
    var a = P.addons[id];
    var row = el('div', 'um-plan');
    var info = el('div', 'um-plan-info'); info.appendChild(el('b', null, a.name));
    info.appendChild(el('span', null, a.coachSessions ? 'Usable for ' + P.coachSessionValidDays + ' days from purchase' : 'Added to your pass' + (endsOn ? ', ends on ' + endsOn : ', ends with it') + '. Does not extend it.'));
    var price = el('div', 'um-price'); price.appendChild(el('b', null, usd(a.price))); price.appendChild(el('small', null, 'one payment'));
    var b = el('button', 'btn btn-primary btn-sm', 'Add for ' + usd(a.price)); b.type = 'button';
    b.addEventListener('click', function () { buy(dialog, id, 'addon', b, note, context); });
    row.appendChild(info); row.appendChild(price); row.appendChild(b);
    return row;
  }

  function open(opts) {
    opts = opts || {};
    var context = opts.context || 'free_report';
    if (held || openNow) return false;
    if (opts.auto) {
      try { if (sessionStorage.getItem('mada_um_' + context)) return false; sessionStorage.setItem('mada_um_' + context, '1'); } catch (e) {}
    }
    var allowance = context === 'allowance';
    var copyKey = allowance ? 'allowance_' + (opts.kind === 'nour' ? 'nour' : 'interviews') : context;
    var copy = COPY[copyKey] || COPY.free_report;

    var dialog = el('div', 'um-back');
    var box = el('div', 'um'); box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-labelledby', 'um-title');
    var x = el('button', 'um-x', '\u00d7'); x.type = 'button'; x.setAttribute('aria-label', 'Close');
    var title = el('h2', null, copy[0]); title.id = 'um-title';
    var text = el('p', 'um-text', copy[1]);
    var list = el('div', 'um-list');
    var note = el('p', 'um-note'); note.setAttribute('role', 'status');
    var foot = el('div', 'um-foot');
    var later = el('button', 'um-later', 'Not now'); later.type = 'button';
    foot.appendChild(later);
    box.appendChild(x); box.appendChild(title); box.appendChild(text); box.appendChild(list); box.appendChild(note); box.appendChild(foot);
    dialog.appendChild(box);
    dialog._opener = document.activeElement;
    var closeNow = function (how) { close(dialog, how, context); };
    x.addEventListener('click', function () { closeNow('x'); });
    later.addEventListener('click', function () { closeNow('not_now'); });
    dialog.addEventListener('mousedown', function (e) { if (e.target === dialog) closeNow('backdrop'); });
    dialog._key = function (e) {
      if (e.key === 'Escape') { e.preventDefault(); closeNow('escape'); return; }
      if (e.key !== 'Tab') return;
      var f = box.querySelectorAll('button:not([disabled]),a[href]');
      if (!f.length) return;
      var first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', dialog._key, true);

    function showPasses() {
      var rows = {};
      ((P.offers || {})[allowance ? (opts.kind === 'nour' ? 'academy_lesson' : 'pass_ended') : context] || P.order).forEach(function (id, i, all) { rows[id] = planRow(dialog, id, context, note, all.length === 1); list.appendChild(rows[id]); });
      session().then(function (s) { return s ? call(s, { action: 'status' }).then(function (r) { return r.ok ? r.json() : null; }) : null; })
        .then(function (st) { ((st && st.upgrades) || []).forEach(function (u) { if (rows[u.plan]) rows[u.plan].setUpgrade(u); }); }, function () {});
      var more = el('a', 'um-link', 'Compare everything'); more.href = pricingUrl(); list.parentNode.insertBefore(more, note);
    }

    document.body.appendChild(dialog); document.body.classList.add('um-open'); openNow = dialog;
    track('upgrade_modal_displayed', { context: context, kind: allowance ? (opts.kind === 'nour' ? 'nour' : 'interviews') : '' });
    box.setAttribute('tabindex', '-1'); box.focus();

    if (!allowance) { showPasses(); return true; }

    // A paid person who has run out sees top-ups, not the pricing table. If their pass has ended there is nothing to top up: show the passes.
    list.appendChild(el('p', 'um-wait', 'Checking your pass\u2026'));
    session().then(function (s) {
      if (!s) return null;
      return call(s, { action: 'status' }).then(function (r) { return r.ok ? r.json() : null; });
    }).then(function (st) {
      while (list.firstChild) list.removeChild(list.firstChild);
      var avail = {};
      if (st && st.addons) st.addons.forEach(function (a) { if (a.available) avail[a.id] = true; });
      var ids = (opts.kind === 'nour' ? ['hour'] : ['interviews5', 'interviews10']).filter(function (id) { return avail[id]; });
      if (st && st.active && ids.length) {
        var ends = st.expiresAt ? fmtDate(st.expiresAt) : '';
        ids.forEach(function (id) { list.appendChild(addonRow(dialog, id, context, note, ends)); });
        if (avail.coach_session) {
          var c = el('p', 'um-aside'); c.appendChild(document.createTextNode('Want a person to review your answers? '));
          var b = el('button', 'um-link', 'Add an expert coaching session (' + usd(P.addons.coach_session.price) + ')'); b.type = 'button';
          b.addEventListener('click', function () { buy(dialog, 'coach_session', 'addon', b, note, context); });
          c.appendChild(b); list.appendChild(c);
        }
      } else {
        text.textContent = st && st.active ? 'There is nothing to add to your pass right now. You can start a new pass at any time; unused time and interviews carry over.' : 'Your pass has ended. A new pass brings your unused time and interviews with it.';
        showPasses();
      }
    }).then(null, function () { while (list.firstChild) list.removeChild(list.firstChild); showPasses(); });
    return true;
  }

  window.MadaUpgrade = { open: open, hold: function (on) { held = !!on; if (held && openNow) close(openNow, '', ''); }, isOpen: function () { return !!openNow; } };
})();
