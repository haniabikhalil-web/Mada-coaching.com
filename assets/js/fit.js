// Mada AI Fit Interview: choose what to practise, accept the notice, speak with Alex, get the report.
// It runs on the same pipeline as case interviews (interview-start, the voice token, interview-status, interview-abort),
// so credits, the Practice Pass and the free first interview work the same way. The server plans the questions and never
// gives the interviewer the candidate's stories, earlier reports or the scoring criteria.
(function () {
  var app = document.getElementById('fit-app');
  if (!app || !window.MadaFit) return;
  var F = window.MadaFit, el = F.el, add = F.add, btn = F.btn, link = F.link;
  var STORIES = app.getAttribute('data-stories') || '../stories/';
  var PRICE = app.getAttribute('data-price') || '30';
  var PASS_PRICE = app.getAttribute('data-pass-price') || '100';
  var PASS_LIVE = app.getAttribute('data-pass-live') === '1';
  var TERMS = app.getAttribute('data-terms') || '../../terms/';
  var CONSENT_VERSION = '2026-10-v1';   // must match the server (interview/policy.ts)
  var HARD_CAP_MIN = 40;                // matches the max conversation duration on the fit interviewer agent
  var PREFS = 'mada_fit_prefs';         // level, firm and region only, so they are not asked for every time
  var C, data = null, choice = null;

  // The modes, levels and regions come from the server, so the two cannot drift apart.
  function modes() { return data.interview.modes; }
  function prefs() { try { return JSON.parse(localStorage.getItem(PREFS) || '{}') || {}; } catch (e) { return {}; } }
  function remember() {
    try { localStorage.setItem(PREFS, JSON.stringify({ level: choice.level, firm: choice.firm, geography: choice.geography, office: choice.office })); } catch (e) {}
  }
  function fresh(mode, extra) {
    var p = prefs();
    var c = { mode: mode, difficulty: 'standard', level: p.level || 'graduate', firm: p.firm || '', geography: p.geography || '', office: p.office || '' };
    for (var k in extra) if (extra[k]) c[k] = extra[k];
    return c;
  }

  function load(then) {
    C.loader('Getting things ready…');
    C.call('stories', { action: 'overview' }).then(function (r) {
      if (!r.ok || !r.data.interview) return C.failed(r.message || 'We could not load this page.', function () { load(then); });
      data = r.data;
      then();
    });
  }

  function top(back) {
    var bar = el('div', 'fit-top');
    if (back) bar.appendChild(btn('← ' + back.label, 'fit-textbtn', back.go));
    else bar.appendChild(el('span', 'muted small', 'Signed in as ' + C.email));
    var right = el('span', 'fit-top-r');
    add(right, link('My Stories', STORIES, 'fit-textbtn'), link('My reports', '../reports/', 'fit-textbtn'), btn('Sign out', 'fit-textbtn', function () { C.signOut(); }));
    bar.appendChild(right);
    return bar;
  }

  function modeGrid(group) {
    var grid = el('div', 'fit-modes');
    Object.keys(modes()).forEach(function (id) {
      var m = modes()[id];
      if (m.group !== group) return;
      var b = el('button', 'fit-mode'); b.type = 'button';
      add(b, el('strong', null, m.label), el('span', 'small muted', m.about), el('span', 'fit-pill', 'about ' + m.minutes + ' min'));
      b.addEventListener('click', function () { choice = fresh(id); setup(); });
      grid.appendChild(b);
    });
    return grid;
  }

  function home() {
    C.clear();
    var root = el('div', 'fit');
    root.appendChild(top());
    if (/[?&]paid=1/.test(location.search)) root.appendChild(el('p', 'fit-ok', 'Payment received. Choose your practice and start.'));
    add(root, el('h2', null, 'Interview with Alex'), modeGrid('main'),
      el('h3', 'fit-h', 'Focused practice'), modeGrid('focused'),
      el('p', 'muted small', 'Alex interviews and does not coach: your feedback comes in the report. To build your answers first, use Craft Your Stories with Nour.'));
    var history = data.progress.history;
    if (history.length) {
      var h = el('div', 'card'); h.appendChild(el('strong', null, 'Recent fit interviews'));
      history.slice(0, 3).forEach(function (x) {
        var row = el('div', 'fit-row fit-version');
        add(row, el('span', null, F.fmtDate(x.at) + ' · ' + x.mode_label + (x.overall === null ? '' : ' · ' + x.overall + ' / 100')), link('Open report', '../report/?id=' + encodeURIComponent(x.report_id), 'fit-textlink'));
        h.appendChild(row);
      });
      root.appendChild(h);
    }
    C.app.appendChild(root);
  }

  function field(label, control, help) {
    var w = el('label', 'fit-field'); add(w, el('strong', null, label), control, help ? el('span', 'small muted', help) : null); return w;
  }
  function select(options, value, onChange) {
    var s = el('select');
    options.forEach(function (o) { var op = el('option', null, o[1]); op.value = o[0]; s.appendChild(op); });
    s.value = value || '';
    if (s.selectedIndex < 0) s.selectedIndex = 0;
    s.addEventListener('change', function () { onChange(s.value); });
    onChange(s.value);
    return s;
  }
  function pairs(o) { return Object.keys(o).map(function (k) { return [k, typeof o[k] === 'string' ? o[k] : o[k].label]; }); }

  // Who the candidate is and where they are applying. Kept short: level, firm and region up front, the rest folded away.
  function settings(form, main) {
    var level = field('Your level', select(pairs(data.interview.levels), choice.level, function (v) { choice.level = v; }));
    var firm = field('Target firm', select([['', 'No particular firm']].concat(pairs(data.firms).filter(function (f) { return f[0] !== 'general'; })), choice.firm, function (v) { choice.firm = v; }));
    var region = field('Region', select([['', 'No particular region']].concat(pairs(data.interview.geographies)), choice.geography, function (v) { choice.geography = v; }));
    var office = el('input'); office.type = 'text'; office.maxLength = 40; office.placeholder = 'For example Dubai'; office.value = choice.office;
    office.addEventListener('input', function () { choice.office = office.value.trim(); });
    var challenge = field('Challenge', select([['easier', 'Easier: fewer follow-ups, patient tone'], ['standard', 'Standard: as a real interviewer'], ['harder', 'Harder: presses for precision']], choice.difficulty, function (v) { choice.difficulty = v; }));

    var grid = el('div', 'fit-settings');
    add(grid, level, main ? firm : null, main ? region : null);
    var more = el('details', 'fit-sub');
    more.appendChild(el('summary', null, main ? 'Office and challenge level' : 'Firm, office and challenge level'));
    var inner = el('div', 'fit-settings');
    add(inner, main ? null : firm, main ? null : region, field('Office (optional)', office), challenge);
    more.appendChild(inner);
    add(form, grid, more, el('p', 'small muted', data.firm_notice));
  }

  function setup(note) {
    var m = modes()[choice.mode];
    C.clear();
    var root = el('div', 'fit');
    root.appendChild(top({ label: 'All practice modes', go: home }));
    var form = el('form', 'rp-form rp-wide card');
    add(form, el('h3', null, m.label), el('p', 'muted', m.about));
    if (note) { var p = el('p', 'rp-notice', note); p.setAttribute('role', 'alert'); form.appendChild(p); }
    var ready = true;
    var questions = data.questions.map(function (q) { return [q.id, q.label]; });
    var competencies = pairs(data.competencies);

    if (choice.mode === 'quick') {
      // A link from a report names the exact bank question, which is not one of the guide topics listed here.
      var asked = choice.question_id && !questions.some(function (q) { return q[0] === choice.question_id; }) ? [[choice.question_id, 'The question from your report']] : [];
      form.appendChild(field('Question', select([['', 'Let Alex choose']].concat(asked, questions), choice.question_id, function (v) { choice.question_id = v; })));
    }
    if (choice.mode === 'deep_dive') form.appendChild(field('Competency to include', select([['', 'No preference']].concat(competencies), choice.competency, function (v) { choice.competency = v; })));
    if (choice.mode === 'competency') form.appendChild(field('Competency', select(competencies, choice.competency, function (v) { choice.competency = v; })));
    if (choice.mode === 'targeted') {
      var recurring = data.progress.next && data.progress.next.competency;
      var auto = data.progress.history.length ? [['', 'Choose from my last reports']] : [];
      form.appendChild(field('Competency to work on', select(auto.concat(competencies), choice.competency || recurring, function (v) { choice.competency = v; }),
        choice.question_id ? 'This also repeats the question from your report.' : null));
    }
    if (choice.mode === 'story') {
      var stories = data.stories.filter(function (s) { return s.approved && !s.archived; });
      if (!stories.length) {
        ready = false;
        add(form, el('p', null, 'You have no approved story yet. Build one with Nour, approve it, then practise it here.'), link('Craft a story with Nour', STORIES + '?tab=guides', 'btn btn-primary'));
      } else form.appendChild(field('Your story', select(stories.map(function (s) { return [s.id, s.title || s.question]; }), choice.story_id, function (v) { choice.story_id = v; }),
        'Alex asks the question. Alex cannot see your story, so say everything you want to be assessed.'));
    }
    if (choice.mode === 'cv' && !data.has_cv) {
      ready = false;
      add(form, el('p', null, 'Share your CV first (you can paste it in My Stories, under “Share your CV”).'), link('Go to My Stories', STORIES + '?tab=guides', 'btn btn-primary'));
    }
    if (!ready) { root.appendChild(form); C.app.appendChild(root); return; }

    settings(form, m.group === 'main' || choice.mode === 'cv');
    if (choice.mode !== 'cv' && choice.mode !== 'story' && data.has_cv) {
      var l = el('label', 'rp-check'); var cv = el('input'); cv.type = 'checkbox'; cv.checked = !!choice.use_cv;
      cv.addEventListener('change', function () { choice.use_cv = cv.checked; });
      add(l, cv, el('span', null, 'Let Alex read my CV and ask about it'));
      form.appendChild(l);
    }

    var box = el('div', 'rp-consent');
    var det = el('details'); det.appendChild(el('summary', null, 'Before you start'));
    var ul = el('ul');
    [
      'Your voice is recorded and turned into a transcript while you speak with Alex, an AI interviewer.',
      'An AI scores the transcript against Mada’s fit rubric. The report is a Mada preparation indicator, not official employer scoring or an offer prediction.',
      'The transcript is kept for 90 days and then deleted. Your scores and report, which quote some of what you said, are kept so you can come back to them.',
      'Voice and transcript are processed by our providers ElevenLabs (the voice) and Anthropic (the scoring).',
      'If you choose a CV interview, or let Alex read your CV, the CV text you shared is given to the interviewer for that call.',
      'Your report appears here at the end of the call and is emailed to ' + C.email + '.'
    ].forEach(function (t) { ul.appendChild(el('li', null, t)); });
    det.appendChild(ul); box.appendChild(det);
    var cl = el('label', 'rp-check'); var cb = el('input'); cb.type = 'checkbox'; cb.required = true;
    var ct = el('span'); ct.appendChild(document.createTextNode('I have read and accept the '));
    var ta = el('a', null, 'Terms and Conditions'); ta.href = TERMS; ta.target = '_blank'; ta.rel = 'noopener';
    add(ct, ta, document.createTextNode(', including consent to recording, transcription, and AI scoring.'));
    add(cl, cb, ct); box.appendChild(cl); form.appendChild(box);

    form.appendChild(el('p', 'small muted', 'You need a quiet place, a microphone and about ' + m.minutes + ' minutes. One interview credit or your Practice Pass covers it.'));
    var go = el('button', 'btn btn-primary', 'Start the interview'); go.type = 'submit'; go.disabled = true;
    cb.addEventListener('change', function () { go.disabled = !cb.checked; });
    form.appendChild(go);
    form.addEventListener('submit', function (e) { e.preventDefault(); if (cb.checked) { go.disabled = true; remember(); checkMic(begin); } });
    root.appendChild(form);
    C.app.appendChild(root);
  }

  // The microphone is checked before interview-start, because starting reserves a paid interview.
  function checkMic(onReady) {
    function blocked(title, text) {
      C.clear();
      var box = el('div', 'mada-loader'); box.setAttribute('role', 'alert');
      var row = el('div', 'fit-actions');
      add(row, btn('Try again', 'btn btn-primary', function () { checkMic(onReady); }), btn('Back', 'btn btn-ghost', function () { setup(); }));
      add(box, el('h2', null, title), el('p', null, text), row);
      C.app.appendChild(box);
    }
    var md = navigator.mediaDevices;
    if (!md || !md.getUserMedia || !window.MadaVoice) return blocked('This browser cannot run a voice interview', 'Open this page in an up-to-date Chrome, Safari, Edge or Firefox. Nothing has been used.');
    C.loader('Allow your microphone', 'Your browser will ask to use your microphone. Click Allow. Nothing is used until you do.');
    md.getUserMedia({ audio: true }).then(function (stream) {
      try { stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {}
      onReady();
    }, function () {
      blocked('Microphone not available', 'Allow the microphone for this page (lock icon by the address bar), close other apps that use it, then try again. Nothing has been used.');
    });
  }

  function begin() {
    C.loader('Alex is getting ready…', 'This usually takes a few seconds.');
    var body = { product: 'fit', mode: choice.mode, difficulty: choice.difficulty, consent: true, consent_version: CONSENT_VERSION };
    ['level', 'firm', 'geography', 'office', 'question_id', 'competency', 'story_id', 'report_id'].forEach(function (k) { if (choice[k]) body[k] = choice[k]; });
    if (choice.use_cv) body.use_cv = true;
    C.call('interview-start', body).then(function (r) {
      if (r.ok) return connect(r.data);
      if (r.code === 'payment_required') return payScreen(r.message);
      if (r.code === 'coming_soon') return C.say('Fit interviews are not open yet. Your stories are ready whenever they are.');
      if (r.code === 'voice_unavailable') return setup('We could not start the call. Nothing was used. Please try again shortly.');
      setup(r.message || 'We could not start the interview. Please try again shortly.');
    });
  }

  function payScreen(message) {
    C.clear();
    var root = el('div', 'fit');
    root.appendChild(top({ label: 'Back', go: function () { setup(); } }));
    var box = el('div', 'card');
    add(box, el('h3', null, 'One more step'), el('p', null, message && /free first/i.test(message) ? message : 'A fit interview uses one interview credit, or is included in the Practice Pass.'));
    var msg = el('p', 'fit-error'); msg.setAttribute('role', 'status');
    function pay(fn, b) {
      b.disabled = true;
      C.call(fn, { action: 'checkout' }).then(function (r) {
        if (r.ok && r.data.url && r.data.url.indexOf('https://') === 0) {
          try { sessionStorage.setItem('mada_after_pay', 'fit'); } catch (e) {}
          location.href = r.data.url; return;
        }
        if (r.code === 'already_has_credit' || r.code === 'already_subscribed') return setup('You are ready: press Start again.');
        b.disabled = false; msg.textContent = 'We could not open the payment page. You have not been charged. Please try again shortly.';
      });
    }
    var row = el('div', 'fit-actions');
    row.appendChild(btn('Buy one interview, $' + PRICE, 'btn btn-ghost', function (b) { pay('interview-checkout', b); }));
    if (PASS_LIVE) row.appendChild(btn('Practice Pass, $' + PASS_PRICE + '/month', 'btn btn-primary', function (b) { pay('pass-access', b); }));
    add(box, row, el('p', 'small muted', 'Secure payment on Stripe’s page. We never see your card details.'), msg);
    root.appendChild(box);
    C.app.appendChild(root);
  }

  // ---------------------------------------------------------------- the call
  function connect(s) {
    C.clear();
    var minutes = (s.plan && s.plan.minutes) || 25;
    var stage = el('div', 'call-stage call-grid fit-call');
    var orbWrap = el('div', 'orb-wrap'), orb = el('div', 'orb is-connecting');
    add(orbWrap, el('div', 'orb-ring'), orb);
    var stat = el('p', 'call-status', 'Connecting…');
    var clock = el('p', 'call-clock', '0:00');
    var left = el('p', 'call-left', 'Planned length: about ' + minutes + ' minutes');
    var warn = el('p', 'call-warn'); warn.setAttribute('role', 'alert'); warn.hidden = true;
    var tr = el('div', 'call-transcript'); tr.setAttribute('aria-live', 'off');
    tr.appendChild(el('p', 'call-tr-empty', 'The conversation will appear here as you speak.'));
    var bar = el('div', 'call-bar');
    var mute = el('button', 'call-btn', 'Mute'); mute.type = 'button'; mute.disabled = true;
    var end = el('button', 'call-btn call-btn-end', 'End interview'); end.type = 'button'; end.disabled = true;
    add(bar, mute, end);
    var side = el('div', 'call-side');
    var mic = el('p', 'small muted fit-mic'); mic.setAttribute('role', 'status');
    add(side, orbWrap, el('p', 'call-name', 'Alex · Interviewer'), stat, clock, left, bar, mic);
    var main = el('div', 'call-main');
    add(main, warn, el('p', 'call-tr-title', (s.plan && s.plan.mode_label) || 'Fit interview'), tr);
    add(stage, side, main);
    C.app.appendChild(stage);

    var conv = null, done = false, connected = false, aborted = false, stall = null, timer = null, raf = null, t0 = 0, mode = 'listening', muted = false, warned = {};
    function stop() { done = true; if (stall) clearTimeout(stall); if (timer) clearInterval(timer); if (raf) cancelAnimationFrame(raf); stall = timer = raf = null; window.removeEventListener('beforeunload', leaving); }
    function leaving(e) { e.preventDefault(); e.returnValue = ''; }
    // Never connected: the server checks with ElevenLabs and returns the credit only if the call never opened.
    function giveUp() {
      if (done || connected || aborted) return;
      aborted = true; stop();
      try { if (conv && conv.endSession) conv.endSession().catch(function () {}); } catch (e) {}
      C.loader('Checking your call…', 'The call did not connect. We are making sure nothing was used.');
      var tries = 0;
      (function ask() {
        tries++;
        C.call('interview-abort', { session_id: s.session_id }, 20000).then(function (r) {
          if (r.ok && r.data.released) return setup('The call could not connect, so nothing was used. Check your microphone, turn off any VPN or ad blocker for this page, then start again.');
          if (r.ok || r.code === 'call_started') return waitForReport(s.session_id);
          if ((r.code === 'too_early' || r.status >= 500 || r.status === 0) && tries < 3) return setTimeout(ask, r.code === 'too_early' ? 12000 : 4000);
          setup('The call could not connect. If your interview credit is missing in a few minutes, email hello@mada-coaching.com and we will restore it.');
        });
      })();
    }
    function finish() { if (done) return; stop(); waitForReport(s.session_id); }
    function setMode(m) {
      mode = m;
      orb.className = 'orb is-' + (m === 'speaking' ? 'speaking' : 'listening');
      stat.textContent = m === 'speaking' ? 'Alex is speaking' : 'Listening… your turn';
    }
    function line(source, text) {
      var empty = tr.querySelector('.call-tr-empty'); if (empty) tr.removeChild(empty);
      var p = el('p', 'call-line ' + (source === 'user' ? 'is-you' : 'is-tatiana'));
      add(p, el('span', 'call-who', source === 'user' ? 'You' : 'Alex'), el('span', 'call-text', text));
      tr.appendChild(p); tr.scrollTop = tr.scrollHeight;
    }
    function animate() {
      if (done) return;
      var v = 0;
      try { v = conv ? (mode === 'speaking' ? conv.getOutputVolume() : conv.getInputVolume()) : 0; } catch (e) {}
      orbWrap.style.setProperty('--lvl', (1 + Math.min(1, Math.max(0, v || 0)) * 0.45).toFixed(3));
      raf = requestAnimationFrame(animate);
    }
    function tell(text) { try { if (conv && conv.sendContextualUpdate) conv.sendContextualUpdate(text); } catch (e) {} }
    stall = setTimeout(giveUp, 60000);

    window.MadaVoice.Conversation.startSession({
      conversationToken: s.token,
      connectionType: 'webrtc',
      dynamicVariables: s.dynamic_variables,
      onConnect: function () {
        if (aborted) { try { if (conv) conv.endSession(); } catch (e) {} return; }
        connected = true; clearTimeout(stall); stall = null;
        window.addEventListener('beforeunload', leaving);
        setMode('listening'); end.disabled = false; mute.disabled = false; t0 = Date.now(); mic.textContent = 'Your microphone is on';
        var planned = minutes * 60, hard = Math.min(HARD_CAP_MIN, minutes + 5) * 60;
        timer = setInterval(function () {
          var sec = Math.floor((Date.now() - t0) / 1000);
          clock.textContent = Math.floor(sec / 60) + ':' + ('0' + (sec % 60)).slice(-2);
          if (sec >= planned - 120 && !warned.a) { warned.a = true; tell('TIME CHECK: about two minutes of planned time remain. Finish the current question, then close the interview.'); }
          if (sec >= planned && !warned.b) { warned.b = true; warn.textContent = 'You are at the planned time. Alex will close shortly.'; warn.hidden = false; tell('TIME CHECK: the planned time is up. Thank the candidate and close the interview now.'); }
          if (sec >= hard - 60 && !warned.c) { warned.c = true; warn.textContent = 'The call ends automatically in one minute.'; warn.hidden = false; }
          if (sec >= hard && !warned.d) { warned.d = true; if (conv) conv.endSession().then(finish, finish); }
        }, 1000);
        raf = requestAnimationFrame(animate);
      },
      onModeChange: function (m) { setMode(m && m.mode === 'speaking' ? 'speaking' : 'listening'); },
      onMessage: function (m) { if (m && m.message) line(m.source === 'user' ? 'user' : 'ai', String(m.message)); },
      onDisconnect: function () { if (connected) finish(); else giveUp(); },
      onError: function () { if (!connected) giveUp(); else stat.textContent = 'There was a connection problem.'; }
    }).then(function (c) {
      conv = c;
      if (aborted) { try { c.endSession().catch(function () {}); } catch (e) {} return; }
      mute.addEventListener('click', function () {
        muted = !muted;
        try { c.setMicMuted(muted); } catch (e) { muted = !muted; return; }
        mute.textContent = muted ? 'Unmute' : 'Mute'; mute.classList.toggle('is-on', muted);
        mic.textContent = muted ? 'Your microphone is muted: Alex cannot hear you' : 'Your microphone is on';
      });
      end.addEventListener('click', function () {
        if (!window.confirm('End the interview now? Your report covers what you have said so far.')) return;
        end.disabled = true; c.endSession().then(finish, finish);
      });
    }, giveUp);
  }

  function waitForReport(sessionId) {
    C.loader('Preparing your report', 'Your answers are being scored. This usually takes a couple of minutes. It will also be emailed to you, so it is safe to leave.');
    var tries = 0;
    function later() { return 'Your report is taking longer than usual, or a coach is checking it. We will email it to ' + C.email + ' when it is ready.'; }
    (function poll() {
      tries++;
      C.call('interview-status', { session_id: sessionId }, 20000).then(function (r) {
        var st = r.ok && r.data.status;
        if (st === 'ready') {
          C.clear();
          var holder = el('div'); holder.setAttribute('data-report-id', r.data.report_id);
          C.app.appendChild(holder);
          window.MadaReport.render(r.data.report, holder);
          var row = el('div', 'fit-actions');
          add(row, btn('Practise again', 'btn btn-primary', function () { load(home); }), link('My Stories', STORIES));
          C.app.appendChild(row);
          return;
        }
        if (st === 'in_review') return C.say(later());
        if (st === 'failed') return C.say('We could not score this interview. It may have been too short, or there was a technical problem. Email hello@mada-coaching.com and we will sort it out.');
        if (st === 'expired') return setup('That call did not start in time. You can start again.');
        if (tries > 120) return C.say(later());
        setTimeout(poll, 3000);
      });
    })();
  }

  F.mount(app, {
    signInText: 'Your interviews, reports and subscriptions live in My Mada. Enter your email and we will send you a one-time code.',
    start: function (client) {
      C = client;
      var p = new URLSearchParams(location.search);
      load(function () {
        var mode = p.get('mode');
        if (mode && modes().hasOwnProperty(mode)) {
          choice = fresh(mode, { question_id: p.get('q'), competency: p.get('competency'), story_id: p.get('story'), report_id: p.get('report') });
          return setup();
        }
        home();
      });
    }
  });
})();
