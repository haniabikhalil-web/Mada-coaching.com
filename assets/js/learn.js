// Mada Academy "Introduction to Case Solving": sign-in, dashboard, lessons, exercises with AI feedback, tutor chat and the Mini Case Challenge.
// The server decides everything that matters: which modules a candidate may open (learn-state), what the tutor says and how work is scored
// (learn-tutor). This file only asks and shows. Every string is written with textContent, never innerHTML.
(function () {
  // The database is in Frankfurt. Without this, someone in the Gulf gets a server in Mumbai and every read crosses the world twice.
  function near(p) { return p.indexOf('/functions/') === 0 ? p + '?forceFunctionRegion=eu-central-1' : p; }
  var app = document.getElementById('learn-app');
  if (!app) return;
  var API = (app.getAttribute('data-api') || '').replace(/\/+$/, '');
  var KEY = app.getAttribute('data-key');
  var START = app.getAttribute('data-start') || '../case-practice/start/';
  var MATHS = app.getAttribute('data-maths') || '../maths/';
  var TERMS = app.getAttribute('data-terms') || '../../terms/';
  var REFUNDS = app.getAttribute('data-refunds') || '../../refunds/';
  // Mada Academy is sold on its own and in every bundle: one payment, on the pricing page.
  var PASS_FROM = app.getAttribute('data-pass-from') || '100';
  var PRICING = app.getAttribute('data-pricing') || '../../pricing/';
  var ART = app.getAttribute('data-art') || '../../assets/img/academy/';
  var EXPERT = app.getAttribute('data-expert') || '../../expert/';
  var S = window.MadaSession;
  var token = null, email = '';
  var dash = null;          // the last learn-state "get" answer
  var moduleCache = {};     // key -> module content for the current level
  var chatHistory = {};     // module key -> [{role, content}]

  // ---------------------------------------------------------------- small helpers
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = text;
    return n;
  }
  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); }
  function add(parent) { for (var i = 1; i < arguments.length; i++) if (arguments[i]) parent.appendChild(arguments[i]); return parent; }
  function btn(text, cls, onClick) {
    var b = el('button', cls || 'btn btn-primary', text); b.type = 'button';
    if (onClick) b.addEventListener('click', onClick);
    return b;
  }
  function paragraphs(text, cls) {
    var wrap = el('div', cls || 'ln-text');
    String(text).split(/\n\n+/).forEach(function (t) {
      var p = el('p'); p.style.whiteSpace = 'pre-wrap'; p.textContent = t; wrap.appendChild(p);
    });
    return wrap;
  }
  function ready() { return API && KEY && API.indexOf('https://') === 0 && S; }
  function top() { try { window.scrollTo({ top: Math.max(0, app.getBoundingClientRect().top + window.pageYOffset - 90), behavior: 'smooth' }); } catch (e) { window.scrollTo(0, 0); } }
  function stripeUrl(u) {
    try { var x = new URL(u); return x.protocol === 'https:' && /(^|\.)stripe\.com$/.test(x.hostname) ? x.href : null; } catch (e) { return null; }
  }
  function draftGet(k) { try { return localStorage.getItem('mada_learn_draft_' + k) || ''; } catch (e) { return ''; } }
  function draftSet(k, v) { try { if (v) localStorage.setItem('mada_learn_draft_' + k, v); else localStorage.removeItem('mada_learn_draft_' + k); } catch (e) {} }

  function post(path, body, ms) {
    var h = { 'content-type': 'application/json', apikey: KEY };
    if (token) h.authorization = 'Bearer ' + token;
    var ctl = typeof AbortController === 'function' ? new AbortController() : null;
    var t = ctl ? setTimeout(function () { ctl.abort(); }, ms || 20000) : null;
    return fetch(API + near(path), { method: 'POST', headers: h, body: JSON.stringify(body), signal: ctl ? ctl.signal : undefined }).then(function (r) {
      if (t) clearTimeout(t);
      return r.json().catch(function () { return {}; }).then(function (j) { return { status: r.status, ok: r.ok, json: j }; });
    }, function () { if (t) clearTimeout(t); return { status: 0, ok: false, json: {} }; });
  }
  function fn(name, body, ms) { return post('/functions/v1/' + name, body, ms); }
  function errText(r, fallback) {
    var m = r && r.json && r.json.error && r.json.error.message;
    if (r.status === 0) return 'Could not reach the server. Check your connection and try again.';
    return m || fallback || 'Something went wrong. Try again shortly.';
  }
  function expired() {
    return S.recover(API, KEY).then(function (ok) {
      if (ok) { location.reload(); return; }
      S.clear(); token = null; signIn('Your session expired. Sign in again.');
    });
  }
  function spin(msg) {
    clear(app);
    var box = el('div', 'mada-loader'); box.setAttribute('role', 'status');
    var ring = el('div', 'mada-loader-ring'); ring.setAttribute('aria-hidden', 'true');
    add(box, ring, el('p', 'muted', msg));
    app.appendChild(box);
  }
  // Draw a whole view, or leave what is on screen and offer "Try again". The dashboard and the module pages are built
  // from the server's answer, so a field the page expects and does not get must not cost the learner the page. Without
  // this a throw halfway through building left a blank screen, because the view clears before it draws.
  function draw(build, retry) {
    try { build(); }
    catch (e) {
      if (window.console) console.error('learn view could not be drawn', e);
      failed(retry || load, 'We could not open that just now. Try again, and tell us if it keeps happening.');
    }
  }
  function failed(retry, msg) {
    clear(app);
    var box = el('div', 'mada-loader'); box.setAttribute('role', 'alert');
    add(box, el('h2', null, 'That took longer than expected'), el('p', 'muted', msg || 'We could not load your course. Check your connection and try again.'), btn('Try again', 'btn btn-primary', retry));
    app.appendChild(box);
  }

  // ---------------------------------------------------------------- sign in (a new email creates an account: modules 1 and 2 are free)
  var wantsSub = /[?&]subscribe=1/.test(location.search);
  function pitch(show) { var p = document.getElementById('ln-pitch'); if (p) p.hidden = !show; }
  function signIn(msg) {
    pitch(true);
    focusMode(false);
    clear(app);
    var form = el('form', 'rp-form card mx-card');
    add(form, el('h3', null, 'Sign in to take a free look'),
      el('p', 'muted', msg || 'Enter your email and we will send you a one-time code. New here? The same step creates your account, and the introduction is free.'));
    var input = el('input'); input.type = 'email'; input.required = true; input.autocomplete = 'email'; input.placeholder = 'you@example.com';
    input.setAttribute('aria-label', 'Email address');
    var go = el('button', 'btn btn-primary', 'Email me a code'); go.type = 'submit';
    add(form, input, go);
    form.addEventListener('submit', function (e) {
      e.preventDefault(); go.disabled = true; email = input.value.trim();
      post('/auth/v1/otp', { email: email, create_user: true, data: (function () { try { var t = localStorage.getItem('mada_touch'); return t ? { src: t } : undefined; } catch (e) { return undefined; } })() }).then(function (r) {
        if (r.status === 429) return signIn('Please wait a minute before asking for another code, then try again.');
        if (!r.ok) return signIn('Could not send a code. Check the email address and try again.');
        codeForm();
      });
    });
    app.appendChild(form);
  }
  function codeForm() {
    clear(app);
    var form = el('form', 'rp-form card mx-card');
    add(form, el('h3', null, 'Enter your code'), el('p', 'muted', 'We emailed a code to ' + email + '. It can take a minute to arrive.'));
    var input = el('input'); input.type = 'text'; input.inputMode = 'numeric'; input.required = true; input.autocomplete = 'one-time-code';
    input.setAttribute('aria-label', 'One-time code');
    var go = el('button', 'btn btn-primary', 'Continue'); go.type = 'submit';
    add(form, input, go);
    form.addEventListener('submit', function (e) {
      e.preventDefault(); go.disabled = true;
      post('/auth/v1/verify', { type: 'email', email: email, token: input.value.trim() }).then(function (r) {
        if (!r.ok) return signIn('That code did not work. Request a new one.');
        token = r.json.access_token; S.save(token, email, r.json.refresh_token, r.json.expires_in); load();
      });
    });
    app.appendChild(form);
  }

  // ---------------------------------------------------------------- loading the dashboard
  function load() {
    spin('Loading your course…');
    fn('learn-state', { action: 'get' }).then(function (r) {
      if (r.status === 401) return expired();
      if (!r.ok) return failed(load);
      dash = r.json; moduleCache = {};
      if (!dash.level) return levelPicker(false);
      draw(function () { home(); deepLink(); }, load);
    });
  }

  // A report recommends a lesson or a video, and links straight to it: ?lesson=cm-margins, ?video=wv-17.
  // Used once, then taken out of the address bar so a refresh or a back button does not reopen it.
  function deepLink() {
    var q = new URLSearchParams(location.search);
    var lesson = q.get('lesson'), video = q.get('video');
    if (!lesson && !video) return;
    q.delete('lesson'); q.delete('video');
    var rest = q.toString();
    try { history.replaceState(null, '', location.pathname + (rest ? '?' + rest : '')); } catch (e) {}
    // The server decides whether the lesson can be opened; a key that is not in the dashboard is still worth trying, because
    // the catalogue may have moved on since this page was last loaded.
    if (lesson && /^[a-z0-9-]{2,40}$/.test(lesson)) return openModule(lesson);
    if (video) {
      var vs = (dash.watch && dash.watch.videos) || [];
      for (var i = 0; i < vs.length; i++) {
        if (vs[i].id === video && vs[i].status === 'available') return openVideo(vs[i], null, vs[i].parts ? 1 : undefined);
        if (vs[i].parts) {
          for (var j = 0; j < vs[i].parts.length; j++) if (vs[i].parts[j].id === video) return openVideo(vs[i], null, j + 1);
        }
      }
    }
  }

  // ---------------------------------------------------------------- level
  var LEVELS = [
    { id: 'beginner', title: 'Beginner', text: 'New to case interviews, or only a little practice so far.' },
    { id: 'intermediate', title: 'Intermediate', text: 'You know the basics but struggle with structure, numbers or the final answer.' },
    { id: 'advanced', title: 'Advanced', text: 'You have done cases and want to sharpen the fundamentals.' },
  ];
  function levelPicker(changing) {
    clear(app);
    var wrap = el('div', 'ln-level');
    add(wrap, el('h2', null, changing ? 'Change your level' : 'Where are you starting from?'),
      el('p', 'muted', 'This sets how detailed your feedback is and how much help Nour gives. A few lessons and exercises change too. You can switch any time.'));
    var grid = el('div', 'ln-level-grid');
    LEVELS.forEach(function (l) {
      var card = el('button', 'card ln-level-card' + (dash && dash.level === l.id ? ' is-current' : ''));
      card.type = 'button';
      add(card, el('h3', null, l.title), el('p', 'muted', l.text));
      card.addEventListener('click', function () {
        card.disabled = true;
        fn('learn-state', { action: 'set_level', level: l.id }).then(function (r) {
          if (r.status === 401) return expired();
          if (!r.ok) { card.disabled = false; return window.alert(errText(r)); }
          load();
        });
      });
      grid.appendChild(card);
    });
    add(wrap, grid);
    if (changing) add(wrap, btn('Back to the course', 'btn btn-ghost', home));
    app.appendChild(wrap);
  }

  // ---------------------------------------------------------------- dashboard
  function levelLabel(id) { for (var i = 0; i < LEVELS.length; i++) if (LEVELS[i].id === id) return LEVELS[i].title; return ''; }

  var STAGE_ICONS = ['compass', 'bars', 'target', 'layers', 'trophy'];
  // Icons come from the shared Mada UI kit, so every icon on the platform has the same drawing, stroke and size rules.
  function icon(name) { return window.MadaUI.icon(name, 'ln-ic'); }
  function linkBtn(text, onClick) {
    var b = el('button', 'ln-link'); b.type = 'button'; b.appendChild(document.createTextNode(text)); b.appendChild(icon('arrow'));
    b.addEventListener('click', onClick); return b;
  }
  function ctaBtn(text, onClick) { var b = btn(text, 'btn btn-primary', onClick); return b; }

  // ---------------------------------------------------------------- the Academy dashboard
  // One map, shown once: header and next action, the three ways to learn, the five stages, the curriculum by stage (Module 1 opens into its
  // six lessons; later modules say "Coming soon" with what they will cover until they really exist), then assessments and results.
  function lessonInfo(key) { return infoFor(key); }
  function focusMode(on) { try { document.body.classList.toggle('ln-focus', !!on); } catch (e) {} }
  function home() {
    pitch(false);
    focusMode(false);
    clear(app);
    var cur = dash.curriculum, prog = cur.progress, mini = dash.mini, full = dash.entitlement.full;
    var mods = dash.modules;
    var r = dash.readiness && dash.readiness.overall !== null && (mini.finished || mini.result) ? dash.readiness : null;
    var nextLesson = cur.next ? lessonInfo(cur.next.lesson) : null;
    var firstDone = mods.some(function (m) { return m.completed; });

    var bar = el('div', 'ln-bar');
    add(bar, el('span', 'muted small', 'Signed in as ' + email + ' · ' + levelLabel(dash.level) + ' level'),
      add(el('span', 'ln-bar-actions'),
        btn('Change level', 'ln-textbtn', function () { levelPicker(true); }),
        btn('Sign out', 'ln-textbtn', function () { S.clear(); token = null; dash = null; signIn(); })));
    app.appendChild(bar);

    // ---- header: where you are and what to do next
    var hero = el('section', 'ln-hero'); hero.setAttribute('aria-labelledby', 'ln-hero-h');
    var htxt = el('div', 'ln-hero-text');
    var title, sub, cta = null;
    var introDone = prog.modulesComplete >= 1;
    var started = firstDone || actList().length > 0 || Object.keys(dash.exercises || {}).length > 0;
    var go = started ? 'Continue learning' : 'Start learning';
    var res = resumeTarget();
    if (res) {
      title = res.title; sub = res.sub; cta = ctaBtn(go, res.open);
    } else if (introDone && mini.unlocked && !mini.finished && !mini.result) {
      // Before the next module: 87 more lessons follow, and the assessment is what the first six lessons lead to.
      title = 'Introduction complete. Take the Foundations Assessment';
      sub = 'A short mini case that applies all six lessons. It measures foundation skills only.';
      cta = ctaBtn(mini.started ? 'Continue the case' : 'Start assessment', function () { miniOpen(); });
    } else if (nextLesson) {
      var nm = null;
      cur.stages.forEach(function (st) { st.modules.forEach(function (x) { if (x.id === cur.next.module) nm = x; }); });
      var lessonNo = nm ? nm.lessons.indexOf(nextLesson.key) + 1 : 1;
      title = (started ? 'Continue: ' : 'Start with: ') + nextLesson.title;
      sub = (nm ? nm.title : 'Mada Academy') + ' · lesson ' + lessonNo + ' of ' + (nm ? nm.lessons.length : 1) + ' · about ' + nextLesson.minutes + ' minutes';
      if (nextLesson.locked) {
        title = 'You have finished the free lessons'; sub = 'Lessons 3 to 6, the videos and the Foundations Assessment come with full Academy access.';
        cta = ctaBtn('See prices', seeAcademy);
      } else cta = ctaBtn(go, function () { openModule(nextLesson.key); });
    } else if (introDone) {
      title = 'Introduction to Case Solving is complete';
      sub = 'Well done. Put it into practice in a case interview, or keep going with the videos.';
      cta = add(el('a', 'btn btn-primary', 'Practise a case interview'));
      cta.href = START;
    }
    var h = el('h2', null, title || 'Mada Academy'); h.id = 'ln-hero-h';
    add(htxt, el('p', 'ln-eyebrow', 'Mada Academy'), h, el('p', 'ln-hero-sub', sub || ''));
    var lp = prog.lessonsPublished, lc = prog.lessonsComplete;
    // Analytics: a free-tier learner completed another lesson (sent once per new lesson, on this browser; counts only, nothing they wrote).
    if (!full && lc > 0) {
      try {
        var sentKey = 'mada_free_lessons_sent:' + String(email).toLowerCase();
        if ((+localStorage.getItem(sentKey) || 0) < lc) { localStorage.setItem(sentKey, String(lc)); if (window.MadaEvent) window.MadaEvent('free_academy_lesson_completed', { stage: String(Math.min(lc, 9)) }); }
      } catch (e) {}
    }
    var meter = el('div', 'ln-thin'); meter.setAttribute('role', 'progressbar'); meter.setAttribute('aria-valuemin', '0'); meter.setAttribute('aria-valuemax', String(lp)); meter.setAttribute('aria-valuenow', String(lc)); meter.setAttribute('aria-label', 'Lessons completed');
    var mfill = el('span'); mfill.style.width = Math.round(lc / Math.max(1, lp) * 100) + '%'; meter.appendChild(mfill);
    var mtxt = el('p', 'ln-hero-count');
    mtxt.appendChild(document.createTextNode(lc ? lc + ' of ' + lp + ' lessons complete' : 'Your progress is saved as you go'));
    add(htxt, meter, mtxt);
    add(hero, htxt);
    if (cta) add(hero, add(el('div', 'ln-hero-cta'), cta));
    app.appendChild(hero);

    if (!full) app.appendChild(upgradeCard());
    if (!full && wantsSub) { wantsSub = false; setTimeout(function () { var up = document.getElementById('ln-upgrade'); if (up) up.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, 250); }

    // ---- the five stages: a roadmap. One card per stage, a rail joining them, the current stage filled.
    app.appendChild(roadmap(cur, prog));

    // ---- three ways to learn
    var fm = el('section', 'ln-section'); fm.setAttribute('aria-label', 'Ways to learn');
    var fgrid = el('div', 'm-grid ln-ways');
    [['Read & Learn', 'Written lessons, worked examples and exercises with specific feedback.', 'book'],
     ['Watch & Learn', 'Short animated explainers that show each concept in action. Always optional.', 'play'],
     ['Talk with Nour', 'Apply what you have learned: Nour questions you, explains and coaches you through examples.', 'chat']].forEach(function (w) {
      fgrid.appendChild(window.MadaUI.card({ cls: 'ln-way', icon: w[2], title: w[0], text: w[1] }));
    });
    add(fm, fgrid, el('p', 'ln-note ln-path', 'Learn the concept → See it in action → Apply it → Get feedback → Improve. Take the steps in any order.'));
    app.appendChild(fm);

    app.appendChild(objectiveProgress());

    // ---- curriculum, by stage
    var csec = el('section', 'ln-section');
    var ch = el('div', 'ln-sec-head'); add(ch, el('h2', 'ln-h2', 'Curriculum'), el('span', 'ln-note', prog.modulesComplete + ' of ' + prog.modulesTotal + ' modules complete'));
    csec.appendChild(ch);
    cur.stages.forEach(function (s) {
      var d = document.createElement('details'); d.className = 'ln-stage'; d.id = 'ln-stage-' + s.id;
      if (s.id === (prog.currentStage || 'foundations')) d.open = true;
      var sm = document.createElement('summary');
      add(sm, el('span', 'ln-stage-t', s.title), el('span', 'ln-note', s.modules.length + (s.modules.length === 1 ? ' module' : ' modules')));
      d.appendChild(sm);
      s.modules.forEach(function (m) { d.appendChild(academyModule(m)); });
      csec.appendChild(d);
    });
    app.appendChild(csec);

    // ---- Watch & Learn: the video curriculum (placeholders until each video is published)
    if (dash.watch) app.appendChild(watchSection(dash.watch));

    // ---- assessments, apart from lessons
    var asec = el('section', 'ln-section');
    var ah = el('div', 'ln-sec-head'); ah.appendChild(el('h2', 'ln-h2', 'Assessments')); asec.appendChild(ah);
    asec.appendChild(miniSection(r));
    asec.appendChild(el('p', 'ln-note', 'The Final Assessment is the last module, in Stage 5. No score here describes overall interview readiness.'));
    app.appendChild(asec);

    var more = el('section', 'ln-section'); more.setAttribute('aria-label', 'Put it to work');
    more.appendChild(add(el('div', 'ln-sec-head'), el('h2', 'ln-h2', 'Put it to work')));
    var mg = el('div', 'm-nav-grid m-nav-pair ln-next-grid');
    mg.appendChild(window.MadaUI.navCard({ icon: 'maths', title: 'Strengthen your calculations', text: 'Timed case maths drills with worked solutions, part of Mada Academy.', cta: 'Open Case Math Mastery', href: MATHS }));
    mg.appendChild(window.MadaUI.navCard({ icon: 'interview', title: 'Apply it in an interview', text: 'Speak a full case aloud with an AI interviewer and get a report.' + practiceNote(), cta: 'Practise a case interview', href: START }));
    add(more, mg); app.appendChild(more);

    if (r) app.appendChild(readinessCard(dash.readiness, dash.mini.result));
    app.appendChild(rubricBox());
  }

  // ---------------------------------------------------------------- where the learner was
  // The server keeps lessons opened and video positions (learn-state "activity"). A copy in this browser covers a moment when the
  // server cannot be read, so progress is never shown as lost.
  var ACT_KEY = 'mada_learn_act';
  function localActs() {
    try { var x = JSON.parse(localStorage.getItem(ACT_KEY) || 'null'); return x && x.email === email && Array.isArray(x.items) ? x.items : []; } catch (e) { return []; }
  }
  function actList() { return dash && Array.isArray(dash.activity) ? dash.activity : localActs(); }
  function actFor(kind, key) { var l = actList(); for (var i = 0; i < l.length; i++) if (l[i].kind === kind && l[i].item_key === key) return l[i]; return null; }
  function remember(kind, key, position, completed) {
    var old = actFor(kind, key);
    var row = { kind: kind, item_key: key, position_secs: position === undefined ? null : Math.round(position), completed: !!(completed || (old && old.completed)), updated_at: new Date().toISOString() };
    function put(list) { return [row].concat(list.filter(function (a) { return !(a.kind === kind && a.item_key === key); })).slice(0, 500); }
    try { localStorage.setItem(ACT_KEY, JSON.stringify({ email: email, items: put(localActs()) })); } catch (e) {}
    if (dash && Array.isArray(dash.activity)) dash.activity = put(dash.activity);
    // Only a server that sends the content map can store this.
    if (dash && dash.map) fn('learn-state', { action: 'activity', kind: kind, key: key, position: row.position_secs, completed: !!completed });
  }

  // ---------------------------------------------------------------- how lessons, videos and Nour connect
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function clock(secs) { return Math.floor(secs / 60) + ':' + pad(Math.floor(secs % 60)); }
  function videoById(id) { var l = (dash.watch && dash.watch.videos) || []; for (var i = 0; i < l.length; i++) if (l[i].id === id) return l[i]; return null; }
  function liveVideos() { return ((dash.watch && dash.watch.videos) || []).filter(function (v) { return v.status === 'available'; }); }
  function videosFor(key) {
    var m = dash.map && dash.map.lessons[key];
    if (m) return m.videos.map(videoById).filter(function (v) { return v && v.status === 'available'; });
    return liveVideos().filter(function (v) { return v.lessons.indexOf(key) >= 0; });
  }
  function lessonForVideo(v) {
    var m = dash.map && dash.map.videos[v.id];
    var key = m ? m.lesson : v.lessons.filter(function (k) { return infoFor(k); })[0];
    return key ? infoFor(key) : null;
  }
  function neighbourVideo(v, step) { var l = liveVideos(); for (var i = 0; i < l.length; i++) if (l[i].id === v.id) return l[i + step] || null; return null; }

  // Module 6 case walkthroughs are watched in parts. A case is one entry in the catalog; each part keeps its own progress ("wv-41-p2"),
  // and a case counts as watched only when every part is.
  function partsOf(v) { return v && v.parts && v.parts.length ? v.parts : null; }
  function partByKey(key) {
    var l = (dash.watch && dash.watch.videos) || [];
    for (var i = 0; i < l.length; i++) {
      var ps = partsOf(l[i]);
      if (ps) for (var j = 0; j < ps.length; j++) if (ps[j].id === key) return { v: l[i], part: ps[j] };
    }
    return null;
  }
  function partDone(p) { return !!(actFor('video', p.id) || {}).completed; }
  function videoDone(v) { var ps = partsOf(v); return ps ? ps.every(partDone) : !!(actFor('video', v.id) || {}).completed; }
  function videoStarted(v) { var ps = partsOf(v); return ps ? ps.some(function (p) { return !!actFor('video', p.id); }) : !!actFor('video', v.id); }
  function partsWatched(v) { return partsOf(v).filter(partDone).length; }
  // Where a case picks up: the part last left unfinished, else the next part not yet watched, else Part 1.
  function partToOpen(v) {
    var ps = partsOf(v), l = actList();
    function firstOpen(from) { return ps.slice(from).filter(function (p) { return !partDone(p); })[0]; }
    for (var i = 0; i < l.length; i++) {
      if (l[i].kind !== 'video') continue;
      for (var j = 0; j < ps.length; j++) if (ps[j].id === l[i].item_key) return l[i].completed ? (firstOpen(j + 1) || firstOpen(0) || ps[0]) : ps[j];
    }
    return firstOpen(0) || ps[0];
  }
  function partsLabel(v) { var n = partsOf(v).length; return n + (n === 1 ? ' part' : ' parts'); }
  function seeAcademy() {
    // A click on a locked lesson or video: the shared upgrade dialog says what the full Academy holds. Without it, scroll to the card on the page.
    if (window.MadaUpgrade && window.MadaUpgrade.open({ context: 'academy_lesson' })) return;
    var u = document.getElementById('ln-upgrade');
    if (u) { u.scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
    wantsSub = true; load();
  }
  function openWatch(v, opener) { if (v.locked) return seeAcademy(); openVideo(v, opener); }

  // The most recent thing the learner was doing, or what follows it.
  function resumeTarget() {
    var last = actList()[0];
    if (!last) return null;
    if (last.kind === 'lesson') {
      var l = infoFor(last.item_key);
      if (!l || l.completed || l.locked) return null;
      return { title: 'Continue: ' + l.title, sub: 'You were reading this lesson · about ' + l.minutes + ' minutes', open: function () { openModule(l.key); } };
    }
    var hit = partByKey(last.item_key);
    var v = hit ? hit.v : videoById(last.item_key);
    if (!v || v.status !== 'available' || v.locked) return null;
    var stopped = last.position_secs ? ' · you stopped at ' + clock(last.position_secs) : '';
    if (hit) {
      var of = ' of ' + partsOf(v).length;
      if (!last.completed) return { title: 'Continue: ' + v.title, sub: 'Part ' + hit.part.n + of + ' · ' + hit.part.title + stopped, open: function () { openVideo(v, null, hit.part.n); } };
      if (!videoDone(v)) {
        var np = partToOpen(v);
        return { title: 'Continue: ' + v.title, sub: 'Up next: Part ' + np.n + of + ' · ' + np.title, open: function () { openVideo(v, null, np.n); } };
      }
    } else if (!last.completed) return { title: 'Continue: ' + v.title, sub: 'Video ' + pad(v.number) + stopped, open: function () { openVideo(v); } };
    var n = neighbourVideo(v, 1);
    if (!n || n.locked || videoDone(n)) return null;
    return { title: 'Up next: ' + n.title, sub: 'Video ' + pad(n.number) + ' · ' + (partsOf(n) ? partsLabel(n) + ' · ' : '') + n.duration, open: function () { openVideo(n); } };
  }

  // Areas the learner's own latest feedback marks as weak.
  function weakAreas() {
    var weak = {};
    Object.keys(dash.exercises || {}).forEach(function (k) {
      var f = dash.exercises[k].latest && dash.exercises[k].latest.feedback;
      if (!f) return;
      (f.dimensions || []).forEach(function (d) { if (d.rating === 'Significant gaps' || d.rating === 'Below expectations') weak[d.id] = true; });
      if (f.total && f.correct / f.total < 0.6) weak.quantitative_reasoning = true;
    });
    return weak;
  }
  function stepCard(icon_, title, text, cta, onClick, href) {
    return window.MadaUI.navCard({ icon: icon_, title: title, text: text, cta: cta, href: href || '#', onClick: onClick ? function (e) { e.preventDefault(); onClick(e.currentTarget); } : null });
  }
  function stepGrid(heading, cards, cls) {
    var sec = el('section', 'ln-next' + (cls ? ' ' + cls : ''));
    sec.appendChild(el('h3', 'ln-next-h', heading));
    var g = el('div', 'm-nav-grid ln-next-grid');
    cards.forEach(function (c) { if (c) g.appendChild(c); });
    sec.appendChild(g);
    return sec;
  }
  // Practice interviews are a separate product. Said only when the server says this learner does not have them.
  function practiceNote() { return dash && dash.interviews === false ? ' It comes with the Essential Pass, and everyone\u2019s first interview is free.' : ''; }
  // End of a written lesson.
  function lessonNext(key, place, openChat) {
    var cards = [];
    var vids = videosFor(key);
    var v = vids.filter(function (x) { return !videoDone(x); })[0] || vids[0];
    if (v) cards.push(stepCard('play', 'See it in action', v.title + (v.locked ? ' (part of full Academy access)' : ''), v.locked ? 'See prices' : 'Watch the video', function (b) { openWatch(v, b); }));
    var inf = infoFor(key) || {};
    var struggling = inf.attempted && !inf.completed;
    cards.push(stepCard('chat', 'Put your knowledge to the test', struggling ? 'Stuck on an exercise? Work through the idea with Nour, one step at a time.' : 'Apply this lesson to a business problem and get coached on your thinking.', 'Practise with Nour', openChat));
    var next = place && place.next ? infoFor(place.next) : null;
    if (next) cards.push(stepCard('arrow', 'Keep learning', next.title + (next.locked ? ' (part of full Academy access)' : ''), next.locked ? 'See prices' : 'Next lesson', function () { if (next.locked) seeAcademy(); else openModule(next.key); }));
    else {
      cards.push(stepCard('interview', 'Apply it in an interview', 'You have reached the end of the module. Speak a full case aloud and get a report.' + practiceNote(), 'Practise a case interview', null, START));
      cards.push(stepCard('coach', 'Learn with an expert', 'Check your approach with an experienced consulting coach.', 'Work with a Mada coach', null, EXPERT));
    }
    var weak = weakAreas();
    if (weak.quantitative_reasoning) cards.push(stepCard('maths', 'Strengthen your calculations', 'Your recent feedback suggests more number practice would help.', 'Open Case Math Mastery', null, MATHS));
    else if (weak.structuring && key !== 'm3') {
      var m3 = infoFor('m3');
      if (m3 && !m3.locked) cards.push(stepCard('layers', 'Revisit structuring', 'Your recent feedback points to structuring. This lesson helps.', 'Open the lesson', function () { openModule('m3'); }));
    }
    return stepGrid('Continue your learning', cards);
  }
  // ---------------------------------------------------------------- pause and solve
  // Module 6 case videos were written with "pause and solve" moments. The player stops itself at each one, asks the question and marks
  // the answer; the video then plays on, and what plays next is the model answer. Everything here is optional: skipping resumes at once.
  // A checkpoint is never marked in the browser: the answer goes to the server, which holds the key.
  function cpDone(id) { var a = actFor('checkpoint', id); return !!(a && a.completed); }
  function noteCheckpoint(id, done) {
    var row = { kind: 'checkpoint', item_key: id, position_secs: null, completed: !!done, updated_at: new Date().toISOString() };
    function put(l) { return [row].concat(l.filter(function (a) { return !(a.kind === 'checkpoint' && a.item_key === id); })).slice(0, 500); }
    try { localStorage.setItem(ACT_KEY, JSON.stringify({ email: email, items: put(localActs()) })); } catch (e) {}
    if (dash && Array.isArray(dash.activity)) dash.activity = put(dash.activity);
  }

  /** The panel for one checkpoint. `onResume` is called when the learner is ready for the video to carry on. */
  function checkpointPanel(cp, onResume) {
    var box = el('div', 'vp-cp'); box.setAttribute('role', 'group'); box.setAttribute('aria-label', 'Pause and solve');
    add(box, el('p', 'vp-cp-k', cp.at === null ? 'Before you move on' : 'Pause and solve'), el('p', 'vp-cp-t', cp.title), el('p', 'vp-cp-p', cp.prompt));
    var inputs = {}, chosen = { i: null }, text = null, form = el('div', 'vp-cp-in');
    if (cp.kind === 'numeric') {
      (cp.fields || []).forEach(function (f) {
        var row = el('label', 'vp-cp-f');
        var lab = el('span', 'vp-cp-fl', f.label + (f.unit ? ' (' + f.unit + ')' : ''));
        var i = document.createElement('input');
        i.type = 'text'; i.inputMode = 'decimal'; i.autocomplete = 'off'; i.className = 'vp-cp-input'; i.setAttribute('aria-label', f.label);
        inputs[f.id] = i; add(row, lab, i); form.appendChild(row);
      });
    } else if (cp.kind === 'choice') {
      shuffled(cp.options || []).forEach(function (i) {   // i stays the option's own number: the server marks by it
        var b = btn(cp.options[i], 'vp-cp-opt', function () {
          chosen.i = i;
          Array.prototype.forEach.call(form.children, function (c) { c.classList.toggle('is-on', c === b); c.setAttribute('aria-pressed', c === b ? 'true' : 'false'); });
        });
        b.setAttribute('aria-pressed', 'false'); form.appendChild(b);
      });
    } else {
      text = document.createElement('textarea');
      text.className = 'vp-cp-text'; text.rows = cp.rows || 6; text.setAttribute('aria-label', 'Your answer');
      form.appendChild(text);
    }
    box.appendChild(form);
    var out = el('div', 'vp-cp-out'); out.setAttribute('aria-live', 'polite');
    var bar = el('div', 'vp-cp-b');
    var check = btn(cp.kind === 'open' ? 'Done' : 'Check my answer', 'btn btn-primary btn-sm', submit);
    var hintBtn = cp.hint ? btn('Hint', 'btn btn-light btn-sm', function () {
      hintBtn.remove(); var h = el('p', 'vp-cp-hint', cp.hint); h.setAttribute('role', 'status'); box.insertBefore(h, out);
    }) : null;
    add(bar, check, hintBtn, btn('Skip', 'btn btn-ghost btn-sm', function () { finish(false); }));
    add(box, bar, out);

    function finish(solved) { if (solved) noteCheckpoint(cp.id, true); onResume(); }
    function resumeBar(label) {
      var b = el('div', 'vp-cp-b');
      b.appendChild(btn(label, 'btn btn-primary btn-sm', function () { finish(true); }));
      return b;
    }
    function submit() {
      var answers = cp.kind === 'numeric' ? Object.keys(inputs).reduce(function (a, k) { a[k] = inputs[k].value; return a; }, {})
        : cp.kind === 'choice' ? chosen.i : (text.value || '');
      if (cp.kind === 'choice' && chosen.i === null) { clear(out); out.appendChild(el('p', 'vp-cp-note', 'Choose an answer first.')); return; }
      check.disabled = true; check.textContent = 'Checking…';
      fn('learn-state', { action: 'checkpoint', id: cp.id, answers: answers }).then(function (r) {
        check.disabled = false; check.textContent = cp.kind === 'open' ? 'Done' : 'Check my answer';
        if (!r.ok || !r.json || !r.json.result) { clear(out); out.appendChild(el('p', 'vp-cp-note', 'That could not be checked just now. You can carry on.')); return; }
        render(r.json.result);
      });
    }
    function render(res) {
      clear(out); bar.remove();
      var head = el('p', 'vp-cp-v ' + (res.correct === null ? 'is-open' : res.correct ? 'is-yes' : 'is-no'),
        res.correct === null ? 'Your answer is in' : res.correct ? 'Correct' : 'Not quite');
      out.appendChild(head);
      if (res.kind === 'numeric') {
        var ul = el('ul', 'vp-cp-list');
        (res.fields || []).forEach(function (f) {
          var li = el('li', f.correct ? 'is-yes' : 'is-no');
          add(li, el('span', 'vp-cp-ll', f.label), el('span', 'vp-cp-lv', f.correct ? 'Correct' : f.answered ? 'Not quite' : 'No answer'));
          if (!f.correct && f.hint) li.appendChild(el('span', 'vp-cp-lh', f.hint));
          ul.appendChild(li);
        });
        out.appendChild(ul);
      }
      if (res.kind === 'choice' && !res.correct && cp.options) out.appendChild(el('p', 'vp-cp-note', 'The answer: ' + cp.options[res.answer]));
      if (res.kind === 'open' && res.checklist && res.checklist.length) {
        var cl = el('ul', 'vp-cp-list vp-cp-check');
        res.checklist.forEach(function (t) { cl.appendChild(el('li', '', t)); });
        add(out, el('p', 'vp-cp-note', 'A strong answer covers:'), cl);
      }
      out.appendChild(el('p', 'vp-cp-why', res.why));
      var again = res.correct === false && res.kind === 'numeric';
      // At an end-of-part question the video has already finished, so there is nothing left to play.
      var b = resumeBar(cp.at === null ? 'Continue' : res.correct === null ? 'Play the model answer' : 'Play on');
      if (again) b.insertBefore(btn('Try again', 'btn btn-light btn-sm', function () { clear(out); box.appendChild(bar); }), b.firstChild);
      out.appendChild(b);
      try { head.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch (e) {}
    }
    setTimeout(function () {
      var first = cp.kind === 'numeric' ? form.querySelector('input') : cp.kind === 'choice' ? form.querySelector('button') : text;
      if (first) { try { first.focus({ preventScroll: true }); } catch (e) { first.focus(); } }
    }, 60);
    return box;
  }

  // End of a video: only things that are directly about it.
  function videoNext(v, close) {
    var cards = [], l = lessonForVideo(v), n = neighbourVideo(v, 1);
    if (l) cards.push(stepCard('book', 'Read the lesson', l.title, l.locked ? 'See prices' : 'Open the lesson', function () { close(); if (l.locked) seeAcademy(); else openModule(l.key); }));
    if (dash.map && dash.map.videos[v.id]) cards.push(stepCard('chat', 'Practise with Nour', 'Apply this concept to a business problem.', 'Start practising', function () { close(); openNour(v); }));
    if (l && !l.locked && dash.map && dash.map.lessons[l.key] && dash.map.lessons[l.key].exercises.length) cards.push(stepCard('target', 'Try the exercise', 'Answer it in writing and get specific feedback.', 'Go to the exercise', function () { close(); openModule(l.key, 'exercise'); }));
    if (n) cards.push(stepCard('play', 'Next video', n.title, 'Watch next', function () { close(); openWatch(n); }));
    return stepGrid('What next?', cards, 'vp-next');
  }

  // Progress by learning objective. Reading, watching and practising are counted separately: watching never marks a lesson as read.
  function objectiveProgress() {
    var d = document.createElement('details'); d.className = 'ln-rubric ln-objectives';
    d.appendChild(el('summary', null, 'Your progress by learning objective'));
    var list = el('ul', 'ln-obj-list');
    var known = !!(dash && Array.isArray(dash.activity)) || localActs().length > 0;
    dash.modules.forEach(function (m) {
      var li = el('li');
      var read = m.completed ? 'Lesson completed' : (m.attempted || actFor('lesson', m.key)) ? 'Lesson in progress' : 'Lesson not started';
      var parts = [read];
      var ex = (dash.map && dash.map.lessons[m.key] && dash.map.lessons[m.key].exercises) || [];
      if (ex.length) parts.push(ex.filter(function (k) { return dash.exercises[k]; }).length + ' of ' + ex.length + ' exercises tried');
      var vids = videosFor(m.key);
      if (vids.length && known) parts.push(vids.filter(videoDone).length + ' of ' + vids.length + ' videos watched');
      add(li, el('b', null, m.objective), el('span', 'ln-note', parts.join(' · ')));
      list.appendChild(li);
    });
    d.appendChild(list);
    return d;
  }

  // ---------------------------------------------------------------- Watch & Learn: the video curriculum
  // One catalog from the server (learn-state: watch). A video is playable only when the server marks it "available"; every other video
  // shows "Coming soon" with no play control and no link to a player. Publishing a video changes the catalog, not this code.
  function watchThumb(v) {
    var t = el('div', 'wl-thumb');
    var img = document.createElement('img');
    img.src = ART + v.id + '.svg'; img.alt = ''; img.loading = 'lazy'; img.decoding = 'async'; img.width = 320; img.height = 180;
    img.addEventListener('error', function () { img.remove(); });
    add(t, img, el('span', 'wl-no', pad(v.number)));
    var frac = 0, ps = partsOf(v);
    if (v.status !== 'available') frac = 0;
    else if (ps) {
      // A case: whole parts watched, plus how far into a part in progress.
      if (!videoDone(v)) frac = ps.reduce(function (sum, p) {
        var pa = actFor('video', p.id);
        return sum + (!pa ? 0 : pa.completed ? 1 : p.seconds && pa.position_secs ? Math.min(0.95, pa.position_secs / p.seconds) : 0);
      }, 0) / ps.length;
    } else {
      var a = actFor('video', v.id);
      if (a && !a.completed && a.position_secs) {
        var secs = parseInt(String(v.duration).replace(/\D/g, ''), 10) * 60;
        frac = a.position_secs / (secs || 150);
      }
    }
    if (frac > 0) {
      var bar = el('span', 'wl-prog'), fill = el('span'); fill.style.width = Math.min(95, Math.max(5, frac * 100)) + '%';
      bar.appendChild(fill); t.appendChild(bar);
    }
    return t;
  }
  function watchCard(v) {
    if (partsOf(v)) return caseCard(v);
    var live = v.status === 'available';
    var c = el('article', 'wl-card' + (live ? '' : ' is-soon'));
    c.setAttribute('aria-label', 'Video ' + v.number + ': ' + v.title + (live ? '' : ', coming soon'));
    c.appendChild(watchThumb(v));
    var a = live ? actFor('video', v.id) : null;
    var body = el('div', 'wl-body');
    var k = el('p', 'wl-k', 'Video ' + pad(v.number) + (live ? ' · ' + v.duration : ''));
    if (a && a.completed) { var w = el('span', 'wl-done'); add(w, icon('check'), el('span', null, 'Watched')); k.appendChild(w); }
    add(body, k, el('h4', 'wl-t', v.title), el('p', 'wl-d', v.description));
    var foot = el('div', 'wl-foot');
    if (live) {
      var label = v.locked ? 'Unlock with a pass' : a && a.completed ? 'Watch again' : a && a.position_secs ? 'Resume video' : 'Watch video';
      var play = btn(label, 'btn btn-sm ' + (v.locked || (a && a.completed) ? 'btn-ghost' : 'btn-primary') + ' wl-play', function () { openWatch(v, play); });
      play.setAttribute('aria-label', label + ': video ' + v.number + ', ' + v.title);
      if (v.locked) play.insertBefore(icon('lock'), play.firstChild);
      foot.appendChild(play);
    } else foot.appendChild(el('span', 'wl-soon', 'Coming soon'));
    body.appendChild(foot);
    c.appendChild(body);
    return c;
  }
  // A Module 6 case walkthrough: one card for the whole case, with its parts listed in order, what is watched and what comes next.
  function caseCard(v) {
    var live = v.status === 'available', open = live && !v.locked, ps = partsOf(v);
    var done = open && videoDone(v), seen = open ? partsWatched(v) : 0, next = open && !done ? partToOpen(v) : null;
    var c = el('article', 'wl-card wl-case' + (live ? '' : ' is-soon'));
    c.setAttribute('aria-label', 'Video ' + v.number + ': ' + v.title + ', a case walkthrough in ' + partsLabel(v) + (live ? '' : ', coming soon'));
    c.appendChild(watchThumb(v));
    var body = el('div', 'wl-body');
    var k = el('p', 'wl-k', 'Video ' + pad(v.number) + ' · ' + partsLabel(v) + ' · ' + v.duration);
    if (done) { var w = el('span', 'wl-done'); add(w, icon('check'), el('span', null, 'Watched')); k.appendChild(w); }
    add(body, k, el('h4', 'wl-t', v.title), el('p', 'wl-d', v.description));
    if (open) {
      var prog = el('div', 'wl-cprog');
      var segs = el('span', 'wl-segs'); segs.setAttribute('aria-hidden', 'true');
      ps.forEach(function (p) { var a = actFor('video', p.id); segs.appendChild(el('span', a && a.completed ? 'is-done' : a ? 'is-started' : null)); });
      add(prog, segs, el('span', 'wl-cprog-t', done ? 'All ' + ps.length + ' parts watched' : seen ? seen + ' of ' + ps.length + ' parts watched' : 'Not started yet'));
      body.appendChild(prog);
    }
    var list = el('ol', 'wl-parts'); list.setAttribute('aria-label', 'The ' + partsLabel(v) + ' of this case');
    ps.forEach(function (p) {
      var a = open ? actFor('video', p.id) : null, st = a && a.completed ? 'done' : a ? 'started' : 'todo';
      var li = el('li', 'wl-part is-' + st + (next && next.id === p.id ? ' is-next' : ''));
      var row = el(open ? 'button' : 'div', 'wl-prow');
      var mark = el('span', 'wl-pmark'); mark.setAttribute('aria-hidden', 'true');
      if (st === 'done') mark.appendChild(icon('check')); else mark.textContent = p.n;
      var tx = el('span', 'wl-ptx');
      add(tx, el('span', 'wl-pt', p.title), el('span', 'wl-pd', 'Part ' + p.n + ' · ' + p.duration + (st === 'done' ? ' · Watched' : st === 'started' ? ' · In progress' : next && next.id === p.id && seen ? ' · Up next' : '')));
      add(row, mark, tx);
      if (open) {
        row.type = 'button';
        row.setAttribute('aria-label', 'Play part ' + p.n + ' of ' + ps.length + ': ' + p.title + (st === 'done' ? ', watched' : st === 'started' ? ', in progress' : ''));
        row.addEventListener('click', function () { openVideo(v, row, p.n); });
      }
      li.appendChild(row);
      list.appendChild(li);
    });
    body.appendChild(list);
    var foot = el('div', 'wl-foot');
    if (live) {
      var label = v.locked ? 'Unlock with a pass' : done ? 'Watch the case again' : seen || videoStarted(v) ? 'Continue with Part ' + next.n : 'Start the case';
      var play = btn(label, 'btn btn-sm ' + (v.locked || done ? 'btn-ghost' : 'btn-primary') + ' wl-play', function () { openWatch(v, play); });
      play.setAttribute('aria-label', label + ': video ' + v.number + ', ' + v.title);
      if (v.locked) play.insertBefore(icon('lock'), play.firstChild);
      foot.appendChild(play);
    } else foot.appendChild(el('span', 'wl-soon', 'Coming soon'));
    body.appendChild(foot);
    c.appendChild(body);
    return c;
  }
  // A full-screen layer with a close button. Returns the box to fill and the function that closes it.
  function overlay(label, opener, onShut) {
    var dlg = el('div', 'vp-overlay'); dlg.setAttribute('role', 'dialog'); dlg.setAttribute('aria-modal', 'true'); dlg.setAttribute('aria-label', label);
    var box = el('div', 'vp-box');
    var close = btn('×', 'vp-close', shut); close.setAttribute('aria-label', 'Close');
    box.appendChild(close); dlg.appendChild(box); document.body.appendChild(dlg);
    var prevOverflow = document.body.style.overflow; document.body.style.overflow = 'hidden';
    function shut() {
      if (!dlg.parentNode) return;
      if (onShut) onShut();
      document.removeEventListener('keydown', onKey); document.body.style.overflow = prevOverflow;
      dlg.parentNode.removeChild(dlg);
      if (opener && opener.isConnected) opener.focus();
    }
    function onKey(e) { if (e.key === 'Escape') shut(); }
    document.addEventListener('keydown', onKey);
    dlg.addEventListener('click', function (e) { if (e.target === dlg) shut(); });
    close.focus();
    return { el: dlg, box: box, shut: shut };
  }
  // Secure playback: the server (learn-video) checks Academy access and returns short-lived signed links to a private file. Nothing here
  // knows a permanent file address, and the link is never written to the page text or storage.
  // A multi-part case opens at a part (partN, or where the learner left off) and moves through its parts in the same player: each part
  // is fetched with its own signed link and keeps its own progress; when one ends, the next starts after a short, cancellable countdown.
  function openVideo(v, opener, partN) {
    var ps = partsOf(v), cur = ps ? (ps.filter(function (p) { return p.n === partN; })[0] || partToOpen(v)) : null;
    var stage = el('div', 'vp-stage'), vid = null, saved = 0, timer = null;
    // Pause-and-solve: the stops for the part being played, those already solved left out, and the panel currently open.
    var stops = [], atStop = null, straight = false, chapters = [];
    try { straight = localStorage.getItem('mada_cp_straight') === '1'; } catch (e) {}
    function key() { return cur ? cur.id : v.id; }
    function keep(done) {
      if (!vid || !(vid.currentTime > 0)) return;
      var finished = done || (vid.duration > 0 && vid.currentTime / vid.duration >= 0.9);
      saved = vid.currentTime; remember('video', key(), vid.currentTime, finished);
    }
    function stopVideo() {
      cancelNext();
      closeStop();
      if (vid) { keep(false); vid.pause(); vid.removeAttribute('src'); vid.load(); vid = null; }
    }
    // Hold the video on the question. The frozen frame stays on screen above the panel, so the exhibit is still there to work from.
    function openStop(cp) {
      if (atStop) return;
      if (vid) vid.pause();
      // In full screen the question would sit hidden behind a video that has just stopped for no visible reason.
      try {
        if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(function () {});
        else if (vid && vid.webkitDisplayingFullscreen && vid.webkitExitFullscreen) vid.webkitExitFullscreen();
        else if (document.webkitFullscreenElement && document.webkitExitFullscreen) document.webkitExitFullscreen();
      } catch (e) {}
      stops = stops.filter(function (c) { return c.id !== cp.id; });
      drawMode();
      atStop = checkpointPanel(cp, function () {
        var ended = cp.at === null;
        closeStop();
        if (ended) return endOfPart();
        if (vid) { var go = vid.play(); if (go && go.catch) go.catch(function () {}); }
      });
      stage.parentNode.insertBefore(atStop, stage.nextSibling);
      try { atStop.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch (e) {}
    }
    function closeStop() { if (atStop && atStop.parentNode) atStop.parentNode.removeChild(atStop); atStop = null; }
    var o = overlay(v.title, opener, function () {
      stopVideo();
      // Show the new "watched" and "resume" states if the course page is still on screen.
      var sec = document.getElementById('ln-watch'); if (sec && dash.watch) sec.replaceWith(watchSection(dash.watch));
    });
    o.box.appendChild(el('p', 'vp-title', 'Video ' + v.number + ': ' + v.title));
    var sub = null;
    if (ps) { sub = el('p', 'vp-sub'); sub.setAttribute('aria-live', 'polite'); o.box.appendChild(sub); }
    // Solve along, or watch straight through. The choice is remembered, so a second viewing does not ask again.
    var mode = el('div', 'vp-cp-mode'); mode.hidden = true;
    var modeTxt = el('span', 'vp-cp-mode-t');
    var modeBtn = btn('', 'btn btn-light btn-sm', function () {
      straight = !straight;
      try { localStorage.setItem('mada_cp_straight', straight ? '1' : '0'); } catch (e) {}
      if (straight) closeStop();
      drawMode();
    });
    add(mode, modeTxt, modeBtn); o.box.appendChild(mode);
    function drawMode() {
      mode.hidden = !stops.length;
      if (!stops.length) return;
      modeTxt.textContent = straight ? 'Watching straight through' : (stops.length === 1 ? 'One point in this ' + (ps ? 'part' : 'video') + ' stops' : stops.length + ' points in this ' + (ps ? 'part' : 'video') + ' stop') + ' for you to solve';
      modeBtn.textContent = straight ? 'Solve along' : 'Watch straight through';
    }
    o.box.appendChild(stage);
    // Videos 23 to 40 run ten minutes or more: chapters let a learner take one piece at a time, or come back to one.
    var chap = el('div', 'vp-chap'); chap.hidden = true; o.box.appendChild(chap);
    var nav = el('div', 'vp-nav'); o.box.appendChild(nav);
    var plist = null;
    if (ps) {
      var pwrap = el('div', 'vp-parts-wrap');
      plist = el('ol', 'vp-parts');
      add(pwrap, el('h3', 'vp-parts-h', 'In this case · ' + partsLabel(v) + ' · ' + v.duration), plist);
      o.box.appendChild(pwrap);
    }
    var after = videoNext(v, o.shut); o.box.appendChild(after);

    function drawNav() {
      clear(nav);
      var i = ps ? cur.n - 1 : -1, prev = neighbourVideo(v, -1), next = neighbourVideo(v, 1);
      if (ps && i > 0) nav.appendChild(btn('← Previous part', 'vp-navbtn', function () { go(ps[i - 1]); }));
      else if (prev) nav.appendChild(btn('← Previous video', 'vp-navbtn', function () { o.shut(); openWatch(prev); }));
      nav.appendChild(el('span'));
      if (ps && i < ps.length - 1) nav.appendChild(btn('Next part →', 'vp-navbtn', function () { go(ps[i + 1]); }));
      else if (next) nav.appendChild(btn('Next video →', 'vp-navbtn', function () { o.shut(); openWatch(next); }));
    }
    function drawChapters() {
      clear(chap); chap.hidden = chapters.length < 2;
      if (chap.hidden) return;
      var list = el('ol', 'vp-chap-l');
      chapters.forEach(function (c, i) {
        var b = btn('', 'vp-chap-b', function () {
          if (!vid) return;
          closeStop(); cancelNext();
          vid.currentTime = c.at + (i ? 0.1 : 0);
          var go = vid.play(); if (go && go.catch) go.catch(function () {});
          try { stage.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch (e) {}
        });
        add(b, el('span', 'vp-chap-n', Math.floor(c.at / 60) + ':' + ('0' + Math.floor(c.at % 60)).slice(-2)), el('span', null, c.title));
        list.appendChild(add(el('li'), b));
      });
      add(chap, el('h3', 'vp-parts-h', 'Chapters'), list);
      markChapter();
    }
    function markChapter() {
      if (chap.hidden || !vid) return;
      var now = 0; chapters.forEach(function (c, i) { if (vid.currentTime >= c.at) now = i; });
      Array.prototype.forEach.call(chap.querySelectorAll('.vp-chap-b'), function (b, i) {
        if (i === now) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
      });
    }
    function drawParts() {
      if (!plist) return;
      clear(plist);
      ps.forEach(function (p) {
        var a = actFor('video', p.id), now = p.id === cur.id;
        var st = a && a.completed ? 'done' : a ? 'started' : 'todo';
        var li = el('li');
        var b = el('button', 'vp-part is-' + st + (now ? ' is-now' : '')); b.type = 'button';
        if (now) b.setAttribute('aria-current', 'step');
        var mark = el('span', 'vp-pmark'); mark.setAttribute('aria-hidden', 'true');
        if (now) mark.appendChild(icon('play')); else if (st === 'done') mark.appendChild(icon('check')); else mark.textContent = p.n;
        var state = now ? 'Now playing' : st === 'done' ? 'Watched' : st === 'started' ? 'In progress' : '';
        add(b, mark, add(el('span', 'vp-ptx'), el('span', 'vp-pt', p.title), el('span', 'vp-pd', 'Part ' + p.n + ' · ' + p.duration + (state ? ' · ' + state : ''))));
        b.addEventListener('click', function () { go(p); });
        li.appendChild(b);
        plist.appendChild(li);
      });
    }
    function show() {
      if (sub) sub.textContent = 'Part ' + cur.n + ' of ' + ps.length + ' · ' + cur.title;
      drawNav(); drawParts();
    }
    function go(p) {
      if (!ps || p.id === cur.id) return;
      stopVideo(); cur = p; saved = 0;
      after.classList.remove('is-ended');
      show(); fetchVideo();
    }
    // What happens once a part is finished AND its end-of-part question has been dealt with.
    function endOfPart() {
      var i = ps ? cur.n - 1 : -1;
      if (ps) drawParts();
      if (ps && i < ps.length - 1) return upNext(ps[i + 1]);
      after.classList.add('is-ended');
      if (ps && !videoDone(v)) return leftToWatch(ps.filter(function (p) { return !partDone(p); }));
      try { after.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch (e) {}
    }
    function cancelNext() {
      if (timer) { clearInterval(timer); timer = null; }
      var u = stage.querySelector('.vp-upnext'); if (u) u.parentNode.removeChild(u);
    }
    // The end of a part that is not the last: say what comes next and start it unless the learner stays.
    function upNext(p) {
      var left = 5, box = el('div', 'vp-upnext');
      var count = el('span', null, String(left)); count.setAttribute('aria-hidden', 'true');
      var when = add(el('p', 'vp-upnext-w'), document.createTextNode('Starting in '), count, document.createTextNode(' s'));
      var head = el('p', 'vp-upnext-t', 'Up next: Part ' + p.n + ' · ' + p.title); head.setAttribute('role', 'status');
      var playNow = btn('Play now', 'btn btn-primary btn-sm', function () { go(p); });
      add(box, el('p', 'vp-upnext-k', 'Part ' + cur.n + ' of ' + ps.length + ' complete'), head, when,
        add(el('div', 'vp-upnext-b'), playNow, btn('Stay here', 'btn btn-light btn-sm', cancelNext)));
      stage.appendChild(box);
      try { playNow.focus({ preventScroll: true }); } catch (e) { playNow.focus(); }
      timer = setInterval(function () {
        left -= 1;
        if (left <= 0) go(p); else count.textContent = String(left);
      }, 1000);
    }
    // The end of the last part while earlier parts are still unwatched: name them, and offer the first.
    function leftToWatch(list) {
      var names = list.map(function (p) { return p.n; });
      var which = names.length === 1 ? 'Part ' + names[0] + ' · ' + list[0].title + ' is' : 'Parts ' + names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1] + ' are';
      var box = el('div', 'vp-upnext');
      var head = el('p', 'vp-upnext-t', which + ' not watched yet'); head.setAttribute('role', 'status');
      var watch = btn('Watch Part ' + list[0].n, 'btn btn-primary btn-sm', function () { go(list[0]); });
      add(box, el('p', 'vp-upnext-k', 'End of the case'), head,
        add(el('div', 'vp-upnext-b'), watch, btn('Stay here', 'btn btn-light btn-sm', cancelNext)));
      stage.appendChild(box);
      try { watch.focus({ preventScroll: true }); } catch (e) { watch.focus(); }
    }
    function problem(text) {
      clear(stage);
      var wrap = el('div', 'vp-problem'); wrap.setAttribute('role', 'alert');
      add(wrap, el('p', 'vp-msg', text), btn('Try again', 'btn btn-light btn-sm', fetchVideo));
      stage.appendChild(wrap);
    }
    function fetchVideo() {
      var asked = key();
      clear(stage); var msg = el('p', 'vp-msg', ps ? 'Preparing part ' + cur.n + '…' : 'Preparing your video…'); msg.setAttribute('role', 'status'); stage.appendChild(msg);
      fn('learn-video', { video: asked }).then(function (r) {
        // Closed, or the learner moved to another part while this one was being prepared.
        if (!o.el.parentNode || asked !== key()) return;
        if (r.status === 401) { o.shut(); return expired(); }
        if (r.status === 403) { msg.textContent = 'This video comes with full Academy access.'; return; }
        if (!r.ok || !r.json || !r.json.url) return problem(errText(r, 'This video could not be loaded.'));
        clear(stage);
        var a = actFor('video', asked), from = saved || (a && !a.completed && a.position_secs) || 0, lastSave = 0;
        stops = (r.json.checkpoints || []).filter(function (c) { return !cpDone(c.id); });
        chapters = r.json.chapters || [];
        closeStop(); drawMode();
        var me = vid = document.createElement('video');
        vid.controls = true; vid.autoplay = true; vid.playsInline = true; vid.preload = 'metadata';
        vid.setAttribute('controlsList', 'nodownload noremoteplayback'); vid.setAttribute('disablePictureInPicture', ''); vid.setAttribute('crossorigin', 'anonymous');
        vid.addEventListener('contextmenu', function (e) { e.preventDefault(); });
        vid.addEventListener('loadedmetadata', function () { if (vid !== me) return; if (from > 5 && from < vid.duration - 5) vid.currentTime = from; remember('video', asked, vid.currentTime || 0, false); });
        vid.addEventListener('timeupdate', function () {
          if (vid !== me) return;
          markChapter();
          if (Math.abs(vid.currentTime - lastSave) >= 15) { lastSave = vid.currentTime; keep(false); }
          if (!atStop && !straight) {
            var due = null;
            for (var i = 0; i < stops.length; i++) {
              if (stops[i].at === null || vid.currentTime < stops[i].at) continue;
              // In a long video, a question is asked when playing reaches it. Someone who jumped past it, or came back halfway, is left alone.
              if (!ps && vid.currentTime - stops[i].at > 3) continue;
              due = stops[i]; break;
            }
            if (due) openStop(due);
          }
        });
        vid.addEventListener('pause', function () { if (vid === me) keep(false); });
        vid.addEventListener('play', cancelNext);
        vid.addEventListener('ended', function () {
          if (vid !== me) return;
          keep(true);
          // A part with no pause point of its own ends on one judgment question, so no part is watched without deciding something.
          var last = null;
          for (var j = 0; j < stops.length; j++) if (stops[j].at === null) { last = stops[j]; break; }
          if (last && !straight) return openStop(last);
          endOfPart();
        });
        vid.addEventListener('error', function () { if (vid !== me) return; saved = vid.currentTime || saved; problem('This video could not be played.'); });
        if (r.json.captions) { var tr = document.createElement('track'); tr.kind = 'captions'; tr.label = 'English'; tr.srclang = 'en'; tr.src = r.json.captions; tr.default = true; vid.appendChild(tr); }
        vid.src = r.json.url;
        stage.appendChild(vid);
        drawChapters();
      });
    }
    if (ps) show(); else drawNav();
    fetchVideo();
  }
  // Practise a video's concept with Nour: in writing here, or by voice where the video has a published lesson.
  function openNour(v) {
    var o = overlay('Practise with ' + COACH, null);
    o.box.classList.add('vp-chat');
    var l = lessonForVideo(v);
    add(o.box, el('p', 'vp-title', 'Practise with ' + COACH + ' · ' + v.title));
    var panel = el('div', 'vp-panel');
    panel.appendChild(chatPanel('video:' + v.id, dash.map.videos[v.id].opener, function () { return { action: 'chat', video: v.id, module: l && !l.locked ? l.key : undefined }; }));
    if (l && !l.locked && VOICE_SRC) panel.appendChild(btn('Talk it through by voice instead', 'btn btn-ghost btn-sm', function () {
      o.shut();
      fn('learn-state', { action: 'module', module: l.key }).then(function (r) {
        if (r.status === 401) return expired();
        if (!r.ok) return failed(load, errText(r));
        moduleCache[l.key] = r.json.module; moduleCache[l.key].practice = r.json.practice || []; coachIntro(l.key, v.id);
      });
    }));
    o.box.appendChild(panel);
  }
  function watchSection(w) {
    var sec = el('section', 'ln-section'); sec.id = 'ln-watch'; sec.setAttribute('aria-labelledby', 'ln-watch-h');
    var head = el('div', 'ln-sec-head');
    var h = el('h2', 'ln-h2', 'Watch & Learn'); h.id = 'ln-watch-h';
    head.appendChild(h);
    sec.appendChild(head);
    sec.appendChild(el('p', 'ln-note wl-intro', 'Short animated explainers that go with the lessons. Watching is always optional.'));
    var byId = {}; w.videos.forEach(function (v) { byId[v.id] = v; });
    // The module last watched opens by default (a case part counts for its case).
    var lastV = null;
    actList().some(function (a) { if (a.kind !== 'video') return false; var h = partByKey(a.item_key); lastV = byId[a.item_key] || (h && h.v) || null; return !!lastV; });
    var openId = lastV ? lastV.module : w.modules[0] && w.modules[0].id;
    w.modules.forEach(function (m) {
      var d = document.createElement('details'); d.className = 'ln-stage wl-mod'; d.id = 'wl-mod-' + m.id;
      // On a phone the open list was over four screens of video cards, so there every video group starts closed.
      if (m.id === openId && !(window.matchMedia && window.matchMedia('(max-width:640px)').matches)) d.open = true;
      var sm = document.createElement('summary');
      var vids = m.videos.map(function (id) { return byId[id]; }).filter(Boolean);
      var launched = vids.some(function (v) { return v.status === 'available'; });
      var seen = vids.filter(function (v) { return v.status === 'available' && videoDone(v); }).length;
      var cases = vids.some(partsOf);
      add(sm, el('span', 'ln-stage-t', 'Module ' + m.order + ': ' + m.title), el('span', 'ln-note', !launched ? 'Coming soon' : vids.length + (cases ? ' case walkthroughs' : ' videos') + (seen ? ' · ' + seen + ' watched' : '')));
      d.appendChild(sm);
      add(d, el('p', 'wl-mod-d', m.description));
      var grid = el('div', 'wl-grid' + (cases ? ' wl-cases' : '')); vids.forEach(function (v) { grid.appendChild(watchCard(v)); });
      d.appendChild(grid);
      sec.appendChild(d);
    });
    return sec;
  }

  // The learning roadmap. State is always said in words as well as shown: Completed, In progress, Up next, Coming soon.
  function roadmap(cur, prog) {
    var sec = el('section', 'ln-section ln-roadmap'); sec.setAttribute('aria-labelledby', 'ln-road-h');
    var head = el('div', 'ln-sec-head');
    add(head, (function () { var h = el('h2', 'ln-h2', 'Your learning journey'); h.id = 'ln-road-h'; return h; })(),
      el('span', 'ln-note', 'Five stages, from the basics to interview readiness'));
    sec.appendChild(head);
    var ol = el('ol', 'ln-road');
    var seenCurrent = false;
    cur.stages.forEach(function (s, i) {
      var mods = s.modules, pub = mods.filter(function (m) { return m.status === 'published'; });
      var lessons = pub.reduce(function (n, m) { return n + (m.lessonCount || 0); }, 0);
      var done = pub.reduce(function (n, m) { return n + m.completedLessons; }, 0);
      var finished = pub.length > 0 && pub.every(function (m) { return m.complete; });
      var current = !finished && s.id === prog.currentStage;
      var state = finished ? 'done' : current ? 'current' : 'upcoming';
      if (current) seenCurrent = true;
      var label = finished ? 'Completed' : current ? 'In progress' : (pub.length ? 'Ready to start' : (seenCurrent && !pub.length ? 'Coming soon' : 'Coming soon'));
      var li = el('li', 'is-' + state);
      var card = el('button', 'ln-rs'); card.type = 'button';
      if (current) card.setAttribute('aria-current', 'step');
      var top = el('span', 'ln-rs-top');
      var ic = el('span', 'ln-rs-ic m-icon round'); ic.appendChild(icon(finished ? 'check' : STAGE_ICONS[i] || 'flag'));
      add(top, ic, el('span', 'ln-rs-no', 'Stage ' + (i + 1)));
      var body = el('span', 'ln-rs-body');
      add(body, el('span', 'ln-rs-title', s.title), el('span', 'ln-rs-blurb', s.blurb));
      var foot = el('span', 'ln-rs-foot');
      var stat = el('span', 'ln-rs-stat', label);
      var meta = el('span', 'ln-rs-meta', lessons ? done + ' of ' + lessons + ' lessons' : mods.length + (mods.length === 1 ? ' module' : ' modules'));
      add(foot, stat, meta);
      var bar = el('span', 'ln-rs-bar'); bar.setAttribute('aria-hidden', 'true');
      var fill = el('span'); fill.style.width = lessons ? Math.round(done / Math.max(1, lessons) * 100) + '%' : '0'; bar.appendChild(fill); foot.appendChild(bar);
      add(card, top, body, foot);
      card.addEventListener('click', function () {
        var d = document.getElementById('ln-stage-' + s.id);
        if (d) { d.open = true; try { d.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (e) { d.scrollIntoView(); } }
      });
      li.appendChild(card); ol.appendChild(li);
    });
    sec.appendChild(ol);
    return sec;
  }

  function academyModule(m) {
    var published = m.status === 'published';
    var box = el('article', 'ln-am' + (published ? '' : ' is-soon') + (m.complete ? ' is-done' : ''));
    var head = el('div', 'ln-am-head');
    add(head, el('span', 'ln-mod-no', ('0' + m.order).slice(-2)), el('h3', 'ln-am-title', m.title));
    if (published) {
      head.appendChild(m.complete ? add(el('span', 'ln-state ok'), icon('check'), el('span', null, 'Complete'))
        : el('span', 'ln-state prog', m.completedLessons + ' of ' + m.lessonCount + ' lessons'));
    } else head.appendChild(el('span', 'ln-state', 'Coming soon'));
    if (m.draft) head.appendChild(el('span', 'ln-state draft', 'Draft preview'));
    box.appendChild(head);
    box.appendChild(el('p', 'ln-mod-desc', m.description));
    if (m.draft) box.appendChild(el('p', 'ln-meta muted small', 'Draft for review. Only reviewers can see this module; learners see Coming soon.'));
    if (published) {
      var meta = el('p', 'ln-meta'); add(meta, icon('clock'), document.createTextNode(m.lessonCount + ' lessons · about ' + m.minutes + ' min')); box.appendChild(meta);
      var list = el('div', 'm-grid ln-mods');
      m.lessons.forEach(function (k, i) {
        var l = lessonInfo(k); if (!l) return;
        list.appendChild(moduleCard(l, i, cur_next(k)));
      });
      // Only the module you are on opens by itself. With every lesson card open, this page was 14 phone screens long.
      var ld = document.createElement('details'); ld.className = 'ln-covers ln-am-lessons';
      ld.open = m.draft || m.lessons.some(cur_next) || (!dash.curriculum.next && m.order === 1);
      add(ld, el('summary', null, 'Lessons in this module'), list);
      box.appendChild(ld);
    } else {
      var d = document.createElement('details'); d.className = 'ln-covers';
      d.appendChild(el('summary', null, 'What it will cover'));
      var ul = el('ul'); m.covers.forEach(function (t) { ul.appendChild(el('li', null, t)); }); d.appendChild(ul);
      box.appendChild(d);
    }
    return box;
  }
  function cur_next(key) { var n = dash.curriculum.next; return !!(n && n.lesson === key); }

  function moduleCard(m, i, isNext) {
    var no = ('0' + (i + 1)).slice(-2);
    var card = el('article', 'ln-mod' + (m.completed ? ' is-done' : '') + (m.locked ? ' is-locked' : '') + (isNext ? ' is-next' : ''));
    var head = el('div', 'ln-mod-head');
    add(head, el('span', 'ln-mod-no', 'Lesson ' + (i + 1)));
    if (m.completed) { var ok = el('span', 'ln-state ok'); add(ok, icon('check'), el('span', 'sr-only', 'Completed')); head.appendChild(ok); }
    else if (m.locked) { var lk = el('span', 'ln-state'); add(lk, icon('lock'), el('span', null, 'Full course')); head.appendChild(lk); }
    else if (m.attempted) head.appendChild(el('span', 'ln-state prog', 'In progress'));
    else if (m.free) head.appendChild(el('span', 'ln-state', 'Free'));
    add(card, head, el('h4', 'ln-mod-title', m.title));
    card.appendChild(el('p', 'ln-mod-desc', m.objective));
    var meta = el('p', 'ln-meta'); add(meta, icon('clock'), document.createTextNode(m.minutes + ' min')); card.appendChild(meta);
    var act = el('div', 'ln-mod-act');
    if (m.locked) act.appendChild(linkBtn('See what unlocks it', function () { var u = document.getElementById('ln-upgrade'); if (u) u.scrollIntoView({ behavior: 'smooth', block: 'center' }); }));
    else if (m.completed) act.appendChild(linkBtn('Review lesson', function () { openModule(m.key); }));
    else if (isNext) act.appendChild(ctaBtn(m.attempted ? 'Continue lesson' : 'Start lesson', function () { openModule(m.key); }));
    else act.appendChild(linkBtn(m.attempted ? 'Continue lesson' : 'Start lesson', function () { openModule(m.key); }));
    card.appendChild(act);
    return card;
  }

  function miniSection(r) {
    var m = dash.mini;
    var sec = el('section', 'ln-final' + (m.unlocked ? '' : ' is-locked')); sec.setAttribute('aria-labelledby', 'ln-final-h');
    var left = el('div', 'ln-final-text');
    var h = el('h3', 'ln-h2', 'Foundations Assessment'); h.id = 'ln-final-h';
    var tag = el('p', 'ln-eyebrow'); add(tag, icon('flag'), document.createTextNode('Assessment'));
    add(left, tag, h, el('p', 'ln-final-sub', 'A guided 10 to 15 minute mini case that applies structure, numbers and judgment from Introduction to Case Solving. It measures foundation skills only, not overall interview readiness.'));
    if (m.unlocked) {
      left.appendChild(add(el('div', 'ln-final-cta'), ctaBtn(m.finished ? 'View results' : (m.started ? 'Continue the case' : 'Start challenge'), function () { miniOpen(); })));
    } else {
      var lock = el('p', 'ln-final-lock'); add(lock, icon('lock'), document.createTextNode(dash.entitlement.full ? 'Complete all six lessons to unlock it.' : 'Needs a pass and all six lessons complete.'));
      left.appendChild(lock);
    }
    sec.appendChild(left);
    if (r) {
      var sc = el('div', 'ln-final-score');
      add(sc, el('span', 'ln-final-label', m.finished ? 'Foundations Score' : 'Your last Foundations Score'),
        add(el('span', 'ln-final-n'), document.createTextNode(String(Math.round(r.overall))), el('small', null, '/100')),
        r.band ? el('span', 'ln-final-band', r.band.label) : null);
      sec.appendChild(sc);
    }
    return sec;
  }

  function upgradeCard() {
    var card = el('div', 'card mx-card ln-upgrade'); card.id = 'ln-upgrade';
    add(card, el('span', 'tag', 'Full course'), el('h3', null, 'Lessons 3 to 6 and the Foundations Assessment'),
      el('p', 'muted', 'The introduction is free. The rest of the course, with AI feedback on every exercise and your Foundations Score, is $' + PASS_FROM + ' for 90 days.'));
    var ul = el('ul');
    ['All 20 modules, the videos and Nour, your voice coach.', 'Case maths drills. To practise interviews as well, take a pass.', 'One payment for 90 days. Nothing renews.'].forEach(function (t) { ul.appendChild(el('li', null, t)); });
    var go = el('a', 'btn btn-primary', 'See prices'); go.href = PRICING;
    var terms = el('p', 'muted small');
    terms.appendChild(document.createTextNode('See the '));
    var a1 = el('a', null, 'terms'); a1.href = TERMS; terms.appendChild(a1);
    terms.appendChild(document.createTextNode(' and '));
    var a2 = el('a', null, 'refund policy'); a2.href = REFUNDS; terms.appendChild(a2);
    terms.appendChild(document.createTextNode('.'));
    add(card, ul, go, terms);
    return card;
  }
  function rubricBox() {
    var d = document.createElement('details'); d.className = 'ln-rubric';
    var s = el('summary', null, 'How your Foundations Score works'); d.appendChild(s);
    var ol = el('ul');
    ((dash.rubric && dash.rubric.steps) || []).forEach(function (t) { ol.appendChild(el('li', null, t)); });
    d.appendChild(ol);
    return d;
  }

  // ---------------------------------------------------------------- readiness
  function dimBars(dims) {
    var wrap = el('div', 'ln-dims');
    dims.forEach(function (d) {
      var row = el('div', 'ln-dim');
      var label = el('span', 'ln-dim-label', d.label);
      var t = el('div', 'ln-track small'); var f = el('div', 'ln-fill'); f.style.width = (d.score === null ? 0 : Math.max(2, d.score)) + '%'; t.appendChild(f);
      add(row, label, t, el('span', 'ln-dim-score', d.score === null ? 'No evidence yet' : String(Math.round(d.score))));
      wrap.appendChild(row);
    });
    return wrap;
  }
  function readinessCard(r, result) {
    var card = el('div', 'card ln-readiness');
    add(card, el('p', 'eyebrow', 'Your latest result'));
    var big = el('div', 'ln-score'); add(big, el('span', 'ln-score-n', String(Math.round(r.overall))), el('span', 'ln-score-of', '/ 100'));
    add(card, big, el('h3', null, r.band ? r.band.label : ''), el('p', 'muted', r.band ? r.band.note : ''), dimBars(r.dimensions));
    return card;
  }

  // ---------------------------------------------------------------- module page
  function openModule(key, goTo) {
    spin('Opening the lesson…');
    fn('learn-state', { action: 'module', module: key }).then(function (r) {
      if (r.status === 401) return expired();
      if (r.status === 403) return lockedLesson(key);
      if (!r.ok) return failed(function () { openModule(key, goTo); }, errText(r));
      moduleCache[key] = r.json.module; moduleCache[key].practice = r.json.practice || []; remember('lesson', key);
      draw(function () { showModule(key); top(); }, function () { openModule(key, goTo); });
      if (goTo === 'exercise') { var ex = app.querySelector('.ln-exercise'); if (ex) ex.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
    });
  }
  /** A lesson the server will not open on this plan, reached by a link (an interview report suggests lessons to everyone). Say so, and offer a way on. */
  function lockedLesson(key) {
    draw(function () {
      clear(app); focusMode(false);
      var info = infoFor(key), c = el('div', 'card mx-card ln-lockedpage');
      add(c, el('p', 'eyebrow', 'Part of Mada Academy'), el('h2', 'ln-title', info ? info.title : 'This lesson is part of the full course'));
      if (info && info.objective) c.appendChild(el('p', 'lede', info.objective));
      c.appendChild(el('p', 'muted', 'This lesson is not part of the free introduction. Full access opens every lesson, with feedback on your exercises.'));
      var go = el('a', 'btn btn-primary', 'See prices'); go.href = PRICING;
      add(c, add(el('div', 'btn-row'), go, btn('Go to the free lessons', 'btn btn-ghost', function () { load(); })));
      app.appendChild(c); top();
    }, load);
  }
  function infoFor(key) {
    var all = dash.modules.concat(dash.extraLessons || []);
    for (var i = 0; i < all.length; i++) if (all[i].key === key) return all[i];
    return null;
  }

  // Where a lesson sits: its module, its position, and its neighbours. Built from the curriculum map the server sent.
  function lessonPlace(key) {
    var found = null;
    dash.curriculum.stages.forEach(function (st) {
      st.modules.forEach(function (mod) {
        var i = mod.lessons.indexOf(key);
        if (i >= 0) found = { module: mod, stage: st, index: i, total: mod.lessons.length, prev: mod.lessons[i - 1] || null, next: mod.lessons[i + 1] || null };
      });
    });
    return found;
  }
  function stateOf(key) { var i = infoFor(key); return i && i.completed ? 'done' : (i && i.attempted ? 'prog' : 'todo'); }

  function lessonSide(key, place) {
    var side = el('aside', 'ln-side'); side.setAttribute('aria-label', 'In this module');
    var card = el('div', 'ln-side-card');
    add(card, el('p', 'ln-side-eyebrow', place.module.title), el('p', 'ln-side-count', place.module.completedLessons + ' of ' + place.total + ' lessons complete'));
    var ol = el('ol', 'ln-side-list');
    place.module.lessons.forEach(function (k, i) {
      var inf = infoFor(k); if (!inf) return;
      var li = el('li', 'is-' + stateOf(k) + (k === key ? ' is-here' : ''));
      var b = el('button', 'ln-side-item'); b.type = 'button'; if (k === key) b.setAttribute('aria-current', 'page');
      var dot = el('span', 'ln-side-dot'); if (stateOf(k) === 'done') dot.appendChild(icon('check')); else dot.appendChild(document.createTextNode(String(i + 1)));
      add(b, dot, el('span', 'ln-side-t', inf.title));
      if (k !== key) b.addEventListener('click', function () { openModule(k); });
      li.appendChild(b); ol.appendChild(li);
    });
    card.appendChild(ol);
    side.appendChild(card);
    return side;
  }

  function showModule(key) {
    var m = moduleCache[key], info = infoFor(key), place = lessonPlace(key);
    focusMode(true);
    clear(app);
    // ---- where am I: breadcrumb, position, module progress
    var nav = el('nav', 'ln-crumbs'); nav.setAttribute('aria-label', 'Breadcrumb');
    var back = btn('Mada Academy', 'ln-crumb', function () { load(); });
    add(nav, back);
    if (place) {
      add(nav, el('span', 'ln-crumb-sep', '/'), el('span', 'ln-crumb-now', place.module.title), el('span', 'ln-crumb-sep', '/'), el('span', 'ln-crumb-now', 'Lesson ' + (place.index + 1) + ' of ' + place.total));
    }
    app.appendChild(nav);
    if (place) {
      var seg = el('div', 'ln-segs'); seg.setAttribute('role', 'img'); seg.setAttribute('aria-label', 'Lesson ' + (place.index + 1) + ' of ' + place.total + ' in ' + place.module.title);
      place.module.lessons.forEach(function (k, i) { seg.appendChild(el('span', 'is-' + (k === key ? 'here' : stateOf(k)))); });
      app.appendChild(seg);
    }
    add(app, el('h2', 'ln-title', m.title));

    // ---- what you will learn
    var goal = el('div', 'ln-goal');
    var gi = el('span', 'ln-goal-ic'); gi.appendChild(icon('target'));
    var gt = el('div', 'ln-goal-tx');
    add(gt, el('p', 'ln-goal-k', 'What you will learn'), el('p', 'ln-goal-v', m.objective));
    var gm = el('p', 'ln-goal-meta');
    add(gm, icon('clock'), document.createTextNode('About ' + m.minutes + ' minutes'), el('span', 'ln-dotsep', '·'), document.createTextNode(m.exercises.length + (m.exercises.length === 1 ? ' exercise' : ' exercises')));
    gt.appendChild(gm);
    add(goal, gi, gt);
    app.appendChild(goal);

    var read = el('div', 'ln-read'), watch = el('div', 'ln-watch'); watch.hidden = true;
    var fmt = formatSwitch(key, read, watch, m.videos || []);
    app.appendChild(fmt);
    if (VOICE_SRC) { var sums = el('div', 'ln-sums-holder'); app.appendChild(sums); savedSummaries(key, sums); }

    var body = el('div', 'ln-body');
    m.blocks.forEach(function (b) { var n = block(b); if (n) body.appendChild(n); });
    read.appendChild(body);

    m.exercises.forEach(function (ex) { read.appendChild(exerciseCard(key, ex)); });

    var foot = el('div', 'card ln-complete');
    var attempted = m.exercises.every(function (e) { return dash.exercises[e.key]; });
    var complete = btn(info && info.completed ? 'Completed. Back to the course' : 'Mark lesson complete', 'btn btn-primary', function () {
      if (info && info.completed) return load();
      complete.disabled = true;
      fn('learn-state', { action: 'complete', module: key }).then(function (r) {
        if (r.status === 401) return expired();
        if (!r.ok) { complete.disabled = false; note.textContent = errText(r); return; }
        load();
      });
    });
    var note = el('p', 'muted small ln-complete-rule', (attempted ? '' : 'Try the exercise first. ') + completionRule(m));
    complete.disabled = !attempted && !(info && info.completed);
    foot.appendChild(el('h3', null, 'Finished this lesson?'));
    add(foot, complete, note);
    read.appendChild(foot);

    function openChat() {
      chat.open = true; chat.scrollIntoView({ behavior: 'smooth', block: 'center' });
      var ta = chat.querySelector('textarea'); if (ta) try { ta.focus({ preventScroll: true }); } catch (e) { ta.focus(); }
    }
    if (m.practice && m.practice.length && app.getAttribute('data-start')) {
      var pc = el('div', 'card ln-practice');
      pc.appendChild(el('h3', null, 'Practise this in a case interview'));
      if (practiceNote()) pc.appendChild(el('p', 'muted small', 'These cases are in Mada AI Interviews, which comes with the Essential Pass. Everyone\u2019s first interview is free.'));
      var pl = el('ul');
      m.practice.forEach(function (c) { var li = el('li'); var a = el('a', null, c.title); a.href = app.getAttribute('data-start') + '?case=' + encodeURIComponent(c.id); li.appendChild(a); pl.appendChild(li); });
      pc.appendChild(pl); read.appendChild(pc);
    }
    read.appendChild(lessonNext(key, place, openChat));

    // ---- previous / next
    if (place && (place.prev || place.next)) {
      var pn = el('div', 'ln-prevnext');
      if (place.prev) { var pi = infoFor(place.prev); if (pi) pn.appendChild(pnBtn('Previous', pi.title, place.prev, 'prev')); }
      if (place.next) { var ni = infoFor(place.next); if (ni) pn.appendChild(pnBtn('Next', ni.title, place.next, 'next')); }
      read.appendChild(pn);
    }
    var chat = chatBox(key); chat.id = 'ln-chat';
    read.appendChild(chat);

    // ---- layout: lesson column + (desktop) outline sidebar with Ask Nour
    var layout = el('div', 'ln-lesson' + (place ? ' has-side' : ''));
    var main = el('div', 'ln-main'); add(main, read, watch);
    layout.appendChild(main);
    if (place) {
      var side = lessonSide(key, place);
      var ask = btn('Practise with ' + COACH, 'btn btn-ghost ln-side-ask', openChat);
      var ic = icon('chat'); ask.insertBefore(ic, ask.firstChild);
      side.appendChild(ask);
      layout.appendChild(side);
    }
    app.appendChild(layout);
  }
  /** What it takes to complete a lesson, in words that match the server's rule for its kind of exercise. */
  function triesPerExercise() { return (dash.limits && dash.limits.exerciseAttempts) || null; }   // null: a server that does not say
  function completionRule(m) {
    var numeric = m.exercises.some(function (e) { return e.numeric; }), written = m.exercises.some(function (e) { return !e.numeric; }), n = triesPerExercise();
    var t = [];
    if (numeric) t.push('To complete this lesson, get every number right. You can try again as often as you need.');
    if (written) t.push('To complete this lesson, score 75% or more on the written exercise.' + (n ? ' You have ' + n + ' tries. If you use them all, you can still complete the lesson and move on with the score you have.' : ' Use the hints and try again if you need to.'));
    return t.join(' ');
  }
  function pnBtn(label, title, key, dir) {
    var b = el('button', 'ln-pn ' + dir); b.type = 'button';
    add(b, el('span', 'ln-pn-k', label), el('span', 'ln-pn-t', title));
    b.addEventListener('click', function () { openModule(key); });
    return b;
  }

  // Three ways into one module, one progress: Read & practice, Talk with Nour, Watch & learn. Watch only appears when the module
  // really has a video (nothing placeholder is ever shown), and no format is required to complete a module.
  function videoPlayer(v) {
    var box = el('div', 'ln-video card');
    box.appendChild(el('h3', null, v.title));
    var vid = document.createElement('video');
    vid.controls = true; vid.preload = 'metadata'; vid.setAttribute('playsinline', '');
    if (v.poster) vid.poster = v.poster;
    vid.src = v.src;
    (v.captions || []).forEach(function (c, i) {
      var t = document.createElement('track'); t.kind = 'captions'; t.srclang = c.lang; t.label = c.label; t.src = c.src; if (i === 0) t.default = true; vid.appendChild(t);
    });
    box.appendChild(vid);
    if (v.durationSec) box.appendChild(el('p', 'muted small', 'About ' + Math.max(1, Math.round(v.durationSec / 60)) + ' min'));
    if (v.transcript) {
      var d = document.createElement('details'); d.className = 'ln-transcript';
      add(d, el('summary', null, 'Transcript'), el('p', null, v.transcript));
      box.appendChild(d);
    }
    return box;
  }

  function formatSwitch(key, read, watch, videos) {
    var wrap = el('div', 'ln-formats'); wrap.setAttribute('role', 'group'); wrap.setAttribute('aria-label', 'How would you like to learn this module?');
    var bRead = el('button', 'ln-fmt'), bTalk = el('button', 'ln-fmt'), bWatch = videos.length ? el('button', 'ln-fmt') : null;
    [bRead, bTalk, bWatch].forEach(function (b) { if (b) b.type = 'button'; });
    add(bRead, icon('book'), el('span', null, 'Read & Learn'));
    add(bTalk, icon('mic'), el('span', null, 'Talk with ' + COACH));
    function show(which) {
      read.hidden = which !== 'read'; watch.hidden = which !== 'watch';
      bRead.setAttribute('aria-pressed', String(which === 'read'));
      if (bWatch) bWatch.setAttribute('aria-pressed', String(which === 'watch'));
    }
    bRead.addEventListener('click', function () { show('read'); });
    if (VOICE_SRC) bTalk.addEventListener('click', function () { coachIntro(key); });
    else { bTalk.disabled = true; bTalk.appendChild(el('small', 'ln-soon', 'Soon')); }
    bTalk.setAttribute('aria-pressed', 'false');
    add(wrap, bRead, bTalk);
    if (bWatch) {
      add(bWatch, icon('play'), el('span', null, 'Watch & Learn'));
      bWatch.addEventListener('click', function () { show('watch'); });
      videos.forEach(function (v) { watch.appendChild(videoPlayer(v)); });
      add(watch, add(el('div', 'btn-row'), btn('Back to reading', 'btn btn-ghost', function () { show('read'); })));
      wrap.appendChild(bWatch);
    }
    if (!bWatch) {
      // Videos for this lesson come from the catalog. With none published, no tab is shown.
      var first = videosFor(key)[0];
      if (first) {
        var see = el('button', 'ln-fmt'); see.type = 'button';
        add(see, icon('play'), el('span', null, 'Watch & Learn'));
        see.addEventListener('click', function () { openWatch(first, see); });
        wrap.appendChild(see);
      }
    }
    show('read');
    return wrap;
  }

  // ---------------------------------------------------------------- voice coach ("Talk it through"): teaches, never scores
  // A second way to learn a module: a voice coach walks the candidate through it and takes any question. Nothing said is scored and nothing
  // here touches the Foundations Score. The server (learn-voice) decides access, the module level and the daily limit; this only asks and
  // shows. The voice library is large, so it loads only when the candidate starts a call. Off unless the build sets data-voice-src.
  var VOICE_SRC = app.getAttribute('data-voice-src') || '';
  // While the coach is private it only shows for someone who opened the page from the private link (?coach=nour), remembered for the session.
  if (VOICE_SRC && app.getAttribute('data-voice-private')) {
    var coachOk = false;
    try { if (/[?&]coach=nour\b/.test(location.search)) sessionStorage.setItem('mada_coach', '1'); coachOk = sessionStorage.getItem('mada_coach') === '1'; } catch (e) { coachOk = /[?&]coach=nour\b/.test(location.search); }
    if (!coachOk) VOICE_SRC = '';
  }
  var COACH = 'Nour';
  var COACH_CONSENT_VERSION = '2026-11-coach-v1'; // must match VOICE_CONSENT_VERSION on the server
  var COACH_CAP_SECS = 30 * 60;                   // matches the maximum conversation duration on the coach agent in ElevenLabs
  var COACH_NOTICE = 'This is a voice call with an AI coach. Your voice is recorded and transcribed to run the conversation, and kept for up to 90 days. It is a teaching conversation: nothing you say is scored. You must be 18 or over.';

  function loadVoice() {
    return new Promise(function (resolve, reject) {
      if (window.MadaVoice && window.MadaVoice.Conversation) return resolve();
      var s = document.createElement('script');
      s.src = VOICE_SRC; s.async = true;
      s.onload = function () { if (window.MadaVoice && window.MadaVoice.Conversation) resolve(); else reject(new Error('voice')); };
      s.onerror = function () { reject(new Error('voice')); };
      document.head.appendChild(s);
    });
  }

  function coachScreen(key, title, text, primary) {
    clear(app);
    var box = el('div', 'card ln-coach-screen');
    add(box, el('h2', null, title), el('p', 'lede', text));
    var row = el('div', 'btn-row');
    if (primary) row.appendChild(btn(primary.label, 'btn btn-primary', primary.go));
    row.appendChild(btn('← Back to the module', 'btn btn-ghost', function () { draw(function () { showModule(key); top(); }, function () { openModule(key); }); }));
    box.appendChild(row);
    app.appendChild(box);
    top();
  }

  function fmtDay(iso) { try { return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' }); } catch (e) { return ''; } }
  function monthlyCapScreen(key, text) {
    coachScreen(key, 'Monthly call limit reached', text + ' You can keep learning with the lesson text and practise with ' + COACH + ' in writing until then.');
  }
  function passMinutesUsed(key) {
    try { if (window.MadaEvent) window.MadaEvent('nour_allowance_exhausted', { kind: 'nour' }); } catch (e) {}
    setTimeout(function () { if (window.MadaUpgrade) window.MadaUpgrade.open({ context: 'allowance', kind: 'nour' }); }, 400);
    coachScreen(key, 'You have used the live voice time with ' + COACH + ' on your pass', 'You can keep learning in writing with ' + COACH + '. Lessons, videos, written practice and your interviews are not affected.');
  }

  function trialUsed(key) {
    coachScreen(key, 'You have used your free call with ' + COACH,
      'The free trial is one call. Mada Academy, $' + PASS_FROM + ' for 90 days, includes live voice time with ' + COACH + ' and the full course.',
      { label: 'See prices', go: function () { location.href = PRICING; } });
  }

  // Ask first, so a candidate whose free call is gone never sees the recording notice or the microphone prompt. If the check fails, carry on:
  // the server decides again when the call starts.
  var coachFocus = null;   // the video the learner launched the call from, if any
  function coachIntro(key, videoId) {
    coachKey = key; coachFocus = videoId || null;
    spin('One moment…');
    fn('learn-voice', { action: 'status' }, 15000).then(function (r) {
      if (r.status === 401) return expired();
      var j = r.ok && r.json ? r.json : null;
      if (j && j.free_call_used) return trialUsed(key);
      var mo = j && j.monthly;
      if (mo && mo.used_minutes >= mo.cap_minutes) return mo.pass ? passMinutesUsed(key) : monthlyCapScreen(key, 'You have used your ' + mo.cap_minutes + ' coach minutes for this month. Your minutes reset on ' + fmtDay(mo.resets_on) + '.');
      if (j && j.available === false) return coachScreen(key, COACH + ' is not available right now', 'Please try again later. You can still read the lesson and practise with Nour in writing.');
      coachIntroScreen(key, j && j.full === false, mo);
    });
  }

  function coachIntroScreen(key, oneFree, monthly) {
    var m = moduleCache[key];
    coachScreen(key, 'Talk through "' + m.title + '" with ' + COACH,
      COACH + ' teaches this module one idea at a time and asks you to answer the exercises out loud. Ask anything you like. ' + (oneFree ? 'This is your one free call, up to 10 minutes: it counts once it has run for a minute.' : 'Sessions run up to 30 minutes.'),
      { label: 'Agree and start the call', go: function () { coachMic(function () { coachBegin(key); }); } });
    var notice = el('p', 'muted small'); notice.textContent = COACH_NOTICE;
    var box = app.querySelector('.ln-coach-screen');
    box.insertBefore(notice, box.querySelector('.btn-row'));
    if (monthly && monthly.cap_minutes) {
      var used = Math.min(monthly.used_minutes || 0, monthly.cap_minutes);
      var meter = el('div', 'ln-meter');
      var track = el('div', 'ln-track small'); track.setAttribute('role', 'progressbar'); track.setAttribute('aria-label', monthly.pass ? 'Voice minutes used in your pass' : 'Coach minutes used this month');
      track.setAttribute('aria-valuemin', '0'); track.setAttribute('aria-valuemax', String(monthly.cap_minutes)); track.setAttribute('aria-valuenow', String(used));
      var fill = el('div', 'ln-fill'); fill.style.width = Math.round(used / monthly.cap_minutes * 100) + '%'; track.appendChild(fill);
      add(meter, el('p', 'small', monthly.pass ? used + ' of ' + monthly.cap_minutes + ' voice minutes used · your pass ends on ' + fmtDay(monthly.resets_on)
        : used + ' of ' + monthly.cap_minutes + ' coach minutes used this month · resets on ' + fmtDay(monthly.resets_on)), track);
      box.insertBefore(meter, box.querySelector('.btn-row'));
    }
  }

  function coachMic(onReady) {
    var md = navigator.mediaDevices;
    if (!md || !md.getUserMedia) return coachBack('This browser cannot use a microphone', 'Open this page in an up-to-date Chrome, Safari, Edge or Firefox, on https. Nothing has been started.');
    spin('Allow your microphone. Your browser will ask to use it. Nothing is used until you do.');
    md.getUserMedia({ audio: true }).then(function (stream) {
      try { stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {}
      onReady();
    }, function (err) {
      var n = err && err.name;
      if (n === 'NotFoundError' || n === 'OverconstrainedError') return coachBack('No microphone found', 'Plug in or turn on a microphone, then try again.');
      if (n === 'NotReadableError' || n === 'AbortError') return coachBack('Your microphone is busy', 'Another app or tab may be using it. Close it, then try again.');
      coachBack('Microphone access is blocked', 'Click the lock or microphone icon next to the address bar, set Microphone to Allow, then try again. On a phone, also check the browser’s microphone permission in Settings.');
    });
  }

  // A screen that returns to the module, with the module key found from the current module.
  var coachKey = null;
  function coachBack(title, text) { coachScreen(coachKey, title, text, { label: 'Try again', go: function () { coachIntro(coachKey, coachFocus); } }); }

  function coachBegin(key) {
    coachKey = key;
    spin('Getting ' + COACH + ' ready…');
    loadVoice().then(function () {
      fn('learn-voice', { action: 'start', module: key, video: coachFocus || undefined, consent: true, consent_version: COACH_CONSENT_VERSION }, 30000).then(function (r) {
        if (r.status === 401) return expired();
        if (r.status === 0) return coachBack('We could not start the call', 'Check your connection and try again. If it keeps happening, wait a minute first.');
        if (!r.ok) {
          var code = r.json && r.json.error && r.json.error.code;
          if (code === 'trial_used') return trialUsed(key);
          if (code === 'locked') { coachScreen(key, 'This lesson is part of full access', 'Lessons 1 and 2 are free. The rest come with full Academy access.'); if (window.MadaUpgrade) window.MadaUpgrade.open({ context: 'academy_lesson' }); return; }
          if (code === 'monthly_cap') return monthlyCapScreen(key, errText(r));
          if (code === 'pass_minutes_used') return passMinutesUsed(key);
          if (code === 'fair_use' || code === 'call_in_progress') return coachScreen(key, code === 'fair_use' ? 'That is enough talking for today' : 'A call is already in progress', errText(r), code === 'call_in_progress' ? { label: 'Try again', go: function () { coachBegin(key); } } : null);
          if (code === 'not_configured') return coachScreen(key, COACH + ' is not available right now', 'Please try again later. You can still read the lesson and practise with Nour in writing.');
          return coachBack('We could not start the call', errText(r, 'Please try again shortly.'));
        }
        coachConnect(key, r.json);
      });
    }, function () {
      coachBack('We could not load the voice call', 'Turn off any ad blocker or VPN for this page, check your connection, and try again.');
    });
  }

  // ---- summary cards: a written reminder of each coach call (what was covered, takeaways, what to revisit, one next step)
  function summaryCard(sum) {
    var card = el('div', 'ln-sum');
    function section(title, items, ordered) {
      if (!items || !items.length) return;
      var h = el('h4', null, title), ul = el(ordered ? 'ol' : 'ul');
      items.forEach(function (t) { ul.appendChild(el('li', null, String(t))); });
      add(card, h, ul);
    }
    section('What we covered', sum.covered);
    section('Key takeaways', sum.takeaways);
    section('Worth another look', sum.revisit);
    if (sum.next_step) add(card, el('h4', null, 'Next step'), el('p', null, String(sum.next_step)));
    return card;
  }

  // Waits for the card of a finished call. ElevenLabs needs a short while to finish the transcript, so this polls (every 5 s, about a minute).
  function loadSummary(slot, sid, tries) {
    tries = tries || 0;
    function say(msg, retry) {
      clear(slot);
      add(slot, el('p', 'muted small', msg));
      if (retry) slot.appendChild(btn('Try again', 'btn btn-ghost btn-sm', function () { loadSummary(slot, sid, 0); }));
    }
    if (!tries) { clear(slot); add(slot, el('p', 'muted small', 'Writing your summary…')); }
    setTimeout(function () {
      if (!slot.isConnected) return;
      fn('learn-voice', { action: 'summary', session_id: sid }, 60000).then(function (r) {
        if (!slot.isConnected) return;
        var st = r.ok && r.json && r.json.status;
        if (st === 'ready' && r.json.summary) { clear(slot); add(slot, el('h3', null, 'Your summary'), summaryCard(r.json.summary), el('p', 'muted small', 'Saved under this module, in “Your calls with ' + COACH + '”.')); return; }
        if (st === 'none') return say('This call was too short for a summary.');
        if (st === 'pending' && tries < 12) return loadSummary(slot, sid, tries + 1);
        say('We could not write your summary just now.', true);
      });
    }, tries ? 5000 : 3000);
  }

  // The candidate's saved cards for one module, collapsed under the coach card.
  function savedSummaries(key, holder) {
    fn('learn-voice', { action: 'summaries', module: key }, 20000).then(function (r) {
      var items = r.ok && r.json && r.json.items;
      if (!items || !items.length || !holder.isConnected) return;
      var d = el('details', 'ln-sums'), sm = el('summary', null, 'Your calls with ' + COACH + ' (' + items.length + ')');
      d.appendChild(sm);
      items.forEach(function (it) {
        var when = '';
        try { when = new Date(it.at).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }); } catch (e) {}
        var mins = it.duration_secs ? Math.max(1, Math.round(it.duration_secs / 60)) + ' min' : '';
        add(d, el('h4', 'ln-sum-when', [when, mins].filter(Boolean).join(' · ')), summaryCard(it.summary));
      });
      holder.appendChild(d);
    });
  }

  function coachConnect(key, s) {
    clear(app);
    var stage = el('div', 'call-stage call-grid');
    var orbWrap = el('div', 'orb-wrap');
    var orb = el('div', 'orb is-connecting');
    orbWrap.appendChild(el('div', 'orb-ring'));
    orbWrap.appendChild(orb);
    var name = el('p', 'call-name', COACH);
    var stat = el('p', 'call-status', 'Connecting… allow the microphone when your browser asks.');
    var clock = el('p', 'call-clock', '0:00');
    var cap = Math.min(COACH_CAP_SECS, s.max_seconds > 0 ? s.max_seconds : COACH_CAP_SECS), capMin = Math.round(cap / 60);
    var left = el('p', 'call-left', 'Ends automatically at ' + capMin + ':00');
    var warn = el('p', 'call-warn'); warn.setAttribute('role', 'alert'); warn.hidden = true;
    var tr = el('div', 'call-transcript'); tr.setAttribute('aria-live', 'off');
    tr.appendChild(el('p', 'call-tr-empty', 'The conversation will appear here as you speak.'));
    var mute = el('button', 'call-btn', 'Mute'); mute.type = 'button'; mute.disabled = true;
    var end = el('button', 'call-btn call-btn-end', 'End call'); end.type = 'button'; end.disabled = true;
    var bar = el('div', 'call-bar'); add(bar, mute, end);
    var side = el('div', 'call-side'); add(side, orbWrap, name, stat, clock, left, bar);
    var main = el('div', 'call-main'); add(main, warn, el('p', 'call-tr-title', 'Live transcript'), tr);
    add(stage, side, main);
    app.appendChild(stage);
    top();

    var conv = null, connected = false, done = false, muted = false, mode = 'listening', t0 = 0, timer = null, raf = null, stall = null;

    function stopTimers() {
      if (timer) { clearInterval(timer); timer = null; }
      if (stall) { clearTimeout(stall); stall = null; }
      if (raf) { cancelAnimationFrame(raf); raf = null; }
    }
    function tellServer(secs) {
      fn('learn-voice', { action: 'end', session_id: s.session_id, duration_secs: secs }, 15000);
    }
    // The call never connected: free the slot at once and say so. Nothing was used, so there is nothing to give back.
    function giveUp() {
      if (done || connected) return;
      done = true; stopTimers();
      try { if (conv && conv.endSession) conv.endSession().catch(function () {}); } catch (e) {}
      tellServer(0);
      coachBack('The call could not connect', 'Check that the browser can use your microphone, turn off any VPN or ad blocker for this page, then try again.');
    }
    function finish() {
      if (done) return;
      done = true; stopTimers();
      var secs = t0 ? Math.round((Date.now() - t0) / 1000) : 0;
      tellServer(secs);
      var capped = secs >= cap - 5;
      coachScreen(key, capped ? 'Your session has ended' : 'Call ended',
        (capped ? 'The session reached its ' + capMin + '-minute limit. ' : '') + 'When you are ready, write up the exercise on the page for written feedback, or move on to the next module.',
        { label: 'Talk again', go: function () { coachIntro(key, coachFocus); } });
      if (secs >= 60) {
        var slot = el('div', 'ln-sum-slot'), box = app.querySelector('.ln-coach-screen');
        if (box) { box.insertBefore(slot, box.querySelector('.btn-row')); loadSummary(slot, s.session_id); }
      }
    }
    function setMode(m) {
      mode = m;
      orb.className = 'orb is-' + (m === 'speaking' ? 'speaking' : 'listening');
      stat.textContent = m === 'speaking' ? COACH + ' is speaking' : 'Listening… your turn';
    }
    function addLine(source, text) {
      if (!text) return;
      var empty = tr.querySelector('.call-tr-empty');
      if (empty) tr.removeChild(empty);
      var line = el('p', 'call-line ' + (source === 'user' ? 'is-you' : 'is-coach'));
      add(line, el('span', 'call-who', source === 'user' ? 'You' : COACH), el('span', 'call-text', text));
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
    function mmss(n) { n = Math.max(0, n); return Math.floor(n / 60) + ':' + ('0' + (n % 60)).slice(-2); }

    // Not connected after a while (a blocked microphone prompt gets longer, once): give up and say so.
    stall = setTimeout(function () { stall = null; giveUp(); }, 60000);

    window.MadaVoice.Conversation.startSession({
      conversationToken: s.token,
      connectionType: 'webrtc',
      dynamicVariables: s.dynamic_variables,
      onConnect: function () {
        if (done) { try { if (conv && conv.endSession) conv.endSession(); } catch (e) {} return; }
        connected = true;
        if (stall) { clearTimeout(stall); stall = null; }
        setMode('listening');
        end.disabled = false; mute.disabled = false;
        t0 = Date.now();
        var fired = {};
        var CHECKS = [
          { at: 300, text: 'About 5 minutes left.', tell: 'TIME CHECK: about five minutes remain; the session ends automatically at ' + capMin + ' minutes. At your next natural pause, tell the candidate in one short sentence, then carry on.' },
          { at: 60, text: '1 minute left. The session ends automatically at ' + capMin + ':00.', tell: 'TIME CHECK: one minute remains. Wrap up now: give three short takeaways and one next step.' }
        ];
        timer = setInterval(function () {
          var sec = Math.floor((Date.now() - t0) / 1000), remain = cap - sec;
          clock.textContent = mmss(sec);
          left.textContent = remain > 0 ? mmss(remain) + ' left' : 'Time is up';
          left.classList.toggle('is-low', remain <= 300);
          if (remain <= 0 && cap < COACH_CAP_SECS && conv && conv.endSession) { clearInterval(timer); timer = null; end.disabled = true; conv.endSession().then(finish, finish); return; }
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
        // The voice model may add delivery tags such as [warm] or [slow]. They steer the voice, so they are not shown in the transcript.
        var t = String(m.message).replace(/\[[A-Za-z][A-Za-z ,'-]{0,30}\]\s*/g, '').trim();
        if (t) addLine(m.source === 'user' ? 'user' : 'ai', t);
      },
      onDisconnect: function () { if (connected) finish(); else giveUp(); },
      onError: function () { if (!connected) giveUp(); else stat.textContent = 'There was a connection problem.'; }
    }).then(function (c) {
      conv = c;
      if (done) { try { c.endSession().catch(function () {}); } catch (e) {} return; }
      mute.addEventListener('click', function () {
        muted = !muted;
        try { c.setMicMuted(muted); } catch (e) { muted = !muted; return; }
        mute.textContent = muted ? 'Unmute' : 'Mute';
        mute.classList.toggle('is-on', muted);
      });
      end.addEventListener('click', function () { end.disabled = true; c.endSession().then(finish, finish); });
    }, function () { giveUp(); });
  }


  // ---- Exhibits: an accessible SVG chart (bar, stacked, line) with the same data as a table. Drawn here, no library. ----
  var CHART_COLORS = ['#2B4BEE', '#FF7A45', '#0F1F4B', '#8A93B2'];
  function fmtNum(v) { var r = Math.round(v * 100) / 100; return String(r); }
  function niceStep(raw) {
    var p = Math.pow(10, Math.floor(Math.log(raw) / Math.LN10)), f = raw / p;
    return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p;
  }
  function chartEl(c) {
    var NS = 'http://www.w3.org/2000/svg', narrow = window.innerWidth < 560, W = narrow ? 400 : 640, H = narrow ? 320 : 310, L = narrow ? 40 : 54, R = 12, T = 22, B = 46;
    function s(tag, attrs, text) { var n = document.createElementNS(NS, tag); for (var k in attrs) n.setAttribute(k, attrs[k]); if (text != null) n.textContent = text; return n; }
    var nC = c.categories.length, nS = c.series.length, i, j;
    var lo = 0, hi = 0;
    for (i = 0; i < nC; i++) {
      var pos = 0, neg = 0;
      for (j = 0; j < nS; j++) {
        var v = c.series[j].values[i];
        if (c.kind === 'stacked') { if (v >= 0) pos += v; else neg += v; } else { pos = Math.max(pos, v); neg = Math.min(neg, v); }
      }
      hi = Math.max(hi, pos); lo = Math.min(lo, neg);
    }
    if (hi === lo) hi = lo + 1;
    var step = niceStep((hi - lo) / 5); lo = Math.floor(lo / step) * step; hi = Math.ceil(hi / step) * step;
    function y(v) { return T + (hi - v) / (hi - lo) * (H - T - B); }
    var desc = c.title + (c.unit ? ' (' + c.unit + ')' : '') + '. ' + c.series.map(function (se) { return se.name + ': ' + c.categories.map(function (cat, k) { return cat + ' ' + fmtNum(se.values[k]); }).join(', '); }).join('. ');

    var fig = el('figure', 'ln-chart');
    add(fig, el('figcaption', 'ln-chart-title', c.title + (c.unit ? ' (' + c.unit + ')' : '')));
    var svg = s('svg', { viewBox: '0 0 ' + W + ' ' + H, role: 'img', 'aria-label': desc, class: 'ln-chart-svg' });
    for (var t = lo; t <= hi + step / 1000; t += step) {
      svg.appendChild(s('line', { x1: L, x2: W - R, y1: y(t), y2: y(t), class: t === 0 ? 'ln-ch-zero' : 'ln-ch-grid' }));
      svg.appendChild(s('text', { x: L - 8, y: y(t) + 4, 'text-anchor': 'end', class: 'ln-ch-tick' }, fmtNum(t)));
    }
    var band = (W - L - R) / nC, labels = nC * nS <= 12;
    for (i = 0; i < nC; i++) svg.appendChild(s('text', { x: L + band * (i + 0.5), y: H - B + 20, 'text-anchor': 'middle', class: 'ln-ch-cat' }, c.categories[i]));
    if (c.kind === 'line') {
      for (j = 0; j < nS; j++) {
        var pts = c.series[j].values.map(function (v, k) { return (L + band * (k + 0.5)) + ',' + y(v); }).join(' ');
        svg.appendChild(s('polyline', { points: pts, fill: 'none', stroke: CHART_COLORS[j % 4], 'stroke-width': 3, 'stroke-linejoin': 'round' }));
        c.series[j].values.forEach(function (v, k) {
          var cx = L + band * (k + 0.5);
          svg.appendChild(s('circle', { cx: cx, cy: y(v), r: 4.5, fill: CHART_COLORS[j % 4] }));
          if (labels) svg.appendChild(s('text', { x: cx, y: y(v) - 10, 'text-anchor': 'middle', class: 'ln-ch-val' }, fmtNum(v)));
        });
      }
    } else if (c.kind === 'stacked') {
      for (i = 0; i < nC; i++) {
        var up = 0, down = 0, bw = Math.min(band * 0.6, 90);
        for (j = 0; j < nS; j++) {
          var sv = c.series[j].values[i], y0 = sv >= 0 ? up : down, y1 = y0 + sv;
          if (sv >= 0) up = y1; else down = y1;
          svg.appendChild(s('rect', { x: L + band * i + (band - bw) / 2, y: y(Math.max(y0, y1)), width: bw, height: Math.abs(y(y0) - y(y1)), fill: CHART_COLORS[j % 4] }));
        }
      }
    } else {
      var gw = Math.min(band * 0.74, 140), bwid = gw / nS;
      for (i = 0; i < nC; i++) for (j = 0; j < nS; j++) {
        var bv = c.series[j].values[i], bx = L + band * i + (band - gw) / 2 + j * bwid;
        svg.appendChild(s('rect', { x: bx + 1, y: y(Math.max(bv, 0)), width: Math.max(bwid - 2, 2), height: Math.max(Math.abs(y(bv) - y(0)), 1), fill: CHART_COLORS[j % 4], rx: 2 }));
        if (labels) svg.appendChild(s('text', { x: bx + bwid / 2, y: bv >= 0 ? y(bv) - 6 : y(bv) + 14, 'text-anchor': 'middle', class: 'ln-ch-val' }, fmtNum(bv)));
      }
    }
    fig.appendChild(svg);
    if (nS > 1) {
      var lg = el('ul', 'ln-chart-legend');
      c.series.forEach(function (se, k) { var li = el('li'); var sw = el('span', 'ln-chart-sw'); sw.style.background = CHART_COLORS[k % 4]; add(li, sw, document.createTextNode(se.name)); lg.appendChild(li); });
      fig.appendChild(lg);
    }
    var det = el('details', 'ln-chart-data'); det.appendChild(el('summary', null, 'View the data as a table'));
    var tb = el('table', 'ln-table'), th = el('thead'), hr = el('tr'); hr.appendChild(el('th', null, ''));
    c.categories.forEach(function (cat) { hr.appendChild(el('th', null, cat)); }); th.appendChild(hr); tb.appendChild(th);
    var tbd = el('tbody'); c.series.forEach(function (se) { var tr = el('tr'); tr.appendChild(el('th', null, se.name)); se.values.forEach(function (v) { tr.appendChild(el('td', null, fmtNum(v))); }); tbd.appendChild(tr); });
    tb.appendChild(tbd); det.appendChild(tb); fig.appendChild(det);
    if (c.note) fig.appendChild(el('p', 'ln-chart-note', c.note));
    return fig;
  }

  function block(b) {
    if (b.type === 'p') return paragraphs(b.text);
    if (b.type === 'callout') { var c = el('div', 'ln-callout'); add(c, el('p', 'ln-kicker', 'Key idea'), paragraphs(b.text, 'ln-text')); return c; }
    if (b.type === 'list') {
      var w = el('div', 'ln-block'); if (b.title) w.appendChild(el('h4', null, b.title));
      var ul = el('ul'); b.items.forEach(function (t) { ul.appendChild(el('li', null, t)); }); w.appendChild(ul); return w;
    }
    if (b.type === 'steps') {
      var s = el('div', 'ln-block'); if (b.title) s.appendChild(el('h4', null, b.title));
      var ol = el('ol', 'ln-steps');
      b.items.forEach(function (it) { var li = el('li'); add(li, el('b', null, it.title), el('span', null, it.text)); ol.appendChild(li); });
      s.appendChild(ol); return s;
    }
    if (b.type === 'twocol') {
      var t = el('div', 'ln-block'); if (b.title) t.appendChild(el('h4', null, b.title));
      var g = el('div', 'ln-two');
      [['ln-col weak', b.left], ['ln-col strong', b.right]].forEach(function (p) {
        var col = el('div', p[0]); add(col, el('b', 'ln-col-h', p[1].heading), paragraphs(p[1].text)); g.appendChild(col);
      });
      t.appendChild(g); return t;
    }
    if (b.type === 'example') {
      var e = el('div', 'ln-example');
      var t = String(b.title).replace(/^worked example:\s*/i, ''); t = t.charAt(0).toUpperCase() + t.slice(1);
      add(e, el('p', 'ln-kicker', 'Worked example'), el('h4', 'ln-ex-t', t), paragraphs(b.text));
      return e;
    }
    if (b.type === 'chart') return chartEl(b);
    if (b.type === 'quiz') return quiz(b);
    return null;
  }

  /** The numbers 0 to n-1 in a random order. In the lesson files the right answer is nearly always the same option. */
  function shuffled(list) {
    var a = list.map(function (_, i) { return i; });
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  function quiz(b) {
    var box = el('div', 'ln-quiz');
    add(box, el('b', 'ln-col-h', 'Quick check'), el('p', 'ln-q', b.question));
    var out = el('p', 'ln-quiz-out'); out.setAttribute('aria-live', 'polite');
    var opts = el('div', 'ln-opts');
    var right = null;
    shuffled(b.options).forEach(function (i) {
      var ob = btn(b.options[i], 'ln-opt', function () {
        var all = opts.querySelectorAll('.ln-opt');
        for (var k = 0; k < all.length; k++) { all[k].disabled = true; if (all[k] === right) all[k].classList.add('is-right'); }
        if (i !== b.answer) ob.classList.add('is-wrong');
        out.textContent = (i === b.answer ? 'Correct. ' : 'Not quite. ') + b.why;
      });
      if (i === b.answer) right = ob;
      opts.appendChild(ob);
    });
    add(box, opts, out);
    return box;
  }

  // ---------------------------------------------------------------- calculator (no eval: a small parser)
  function calc(expr) {
    var s = String(expr).replace(/×/g, '*').replace(/÷/g, '/').replace(/,/g, '').replace(/\s+/g, '');
    if (!s) return null;
    var i = 0;
    function num() {
      var m = /^(\d+\.?\d*|\.\d+)/.exec(s.slice(i)); if (!m) throw new Error('number');
      i += m[0].length; var v = parseFloat(m[0]);
      while (s[i] === '%') { v = v / 100; i++; }
      return v;
    }
    function atom() {
      if (s[i] === '(') { i++; var v = expr1(); if (s[i] !== ')') throw new Error('paren'); i++; while (s[i] === '%') { v = v / 100; i++; } return v; }
      if (s[i] === '-') { i++; return -atom(); }
      if (s[i] === '+') { i++; return atom(); }
      return num();
    }
    function pow() { var b = atom(); if (s[i] === '^') { i++; return Math.pow(b, pow()); } return b; }
    function term() {
      var v = pow();
      while (s[i] === '*' || s[i] === '/') { var op = s[i++]; var r = pow(); if (op === '/' && r === 0) throw new Error('zero'); v = op === '*' ? v * r : v / r; }
      return v;
    }
    function expr1() { var v = term(); while (s[i] === '+' || s[i] === '-') { var op = s[i++]; var r = term(); v = op === '+' ? v + r : v - r; } return v; }
    var out = expr1(); if (i !== s.length || !isFinite(out)) throw new Error('syntax');
    return out;
  }
  function fmtNum(n) {
    if (Math.abs(n) >= 1e15 || (Math.abs(n) > 0 && Math.abs(n) < 1e-6)) return n.toExponential(4);
    return (Math.round(n * 1e6) / 1e6).toLocaleString('en-US', { maximumFractionDigits: 6 });
  }
  function scratchpad() {
    var d = document.createElement('details'); d.className = 'ln-tool';
    d.appendChild(el('summary', null, 'Calculator'));
    var row = el('div', 'ln-calc');
    var input = el('input'); input.type = 'text'; input.placeholder = 'e.g. 1.5m x 25% x 24 x 150'; input.setAttribute('aria-label', 'Calculation'); input.inputMode = 'text';
    var out = el('output', 'ln-calc-out'); out.setAttribute('aria-live', 'polite');
    var hist = el('ul', 'ln-calc-hist');
    function run() {
      var raw = input.value.replace(/(\d+\.?\d*|\.\d+)\s*([kKmMbB])(?![a-zA-Z])/g, function (_, n, u) { return '(' + n + '*' + ({ k: 1e3, m: 1e6, b: 1e9 })[u.toLowerCase()] + ')'; }).replace(/[xX]/g, '*');
      try {
        var v = calc(raw); if (v === null) return;
        out.textContent = '= ' + fmtNum(v);
        var li = el('li', null, input.value + '  ' + out.textContent); hist.insertBefore(li, hist.firstChild);
        while (hist.children.length > 5) hist.removeChild(hist.lastChild);
      } catch (e) { out.textContent = 'Check the calculation'; }
    }
    input.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); run(); } });
    add(row, input, btn('Calculate', 'btn btn-ghost btn-sm', run));
    add(d, row, out, hist, el('p', 'muted small', 'Use + - x / ( ) % and k, m, b for thousands, millions, billions. Nothing here is saved or sent.'));
    return d;
  }

  // ---------------------------------------------------------------- outline helper
  function outlineTools(ta) {
    var row = el('div', 'ln-outline');
    function lineRange() {
      var v = ta.value, a = v.lastIndexOf('\n', ta.selectionStart - 1) + 1, e = v.indexOf('\n', ta.selectionEnd); if (e < 0) e = v.length;
      return [a, e];
    }
    function shift(dir) {
      var r = lineRange(), v = ta.value, chunk = v.slice(r[0], r[1]);
      var out = chunk.split('\n').map(function (ln) { return dir > 0 ? '   ' + ln : ln.replace(/^( {1,3}|\t)/, ''); }).join('\n');
      ta.value = v.slice(0, r[0]) + out + v.slice(r[1]);
      ta.setSelectionRange(r[0], r[0] + out.length); ta.focus(); ta.dispatchEvent(new Event('input'));
    }
    add(row, btn('Indent', 'btn btn-ghost btn-sm', function () { shift(1); }), btn('Outdent', 'btn btn-ghost btn-sm', function () { shift(-1); }),
      el('span', 'muted small', 'Select the lines for a branch, then indent it under its parent.'));
    return row;
  }

  // ---------------------------------------------------------------- exercise
  // A numeric exercise: one box per part, marked on the server against a private key. Nothing about the answers is in this page.
  function numericCard(modKey, ex, card, saved) {
    var inputs = {};
    var form = el('div', 'ln-fields ln-numeric');
    ex.numeric.parts.forEach(function (p) {
      var lab = el('label', 'ln-field'); lab.appendChild(el('span', 'ln-field-l', p.label + (p.unit ? ' (' + p.unit + ')' : '')));
      var inp = el('input'); inp.type = 'text'; inp.inputMode = 'decimal'; inp.autocomplete = 'off'; inp.maxLength = 40;
      var d = draftGet(ex.key + '.' + p.id); if (d) inp.value = d;
      inp.addEventListener('input', function () { draftSet(ex.key + '.' + p.id, inp.value); });
      lab.appendChild(inp); form.appendChild(lab); inputs[p.id] = inp;
    });
    card.appendChild(form);
    card.appendChild(el('p', 'muted small', 'Rounded answers are fine: anything within about 2% counts. Check the unit in brackets. Use the calculator if it helps.'));
    var status = el('p', 'ln-status muted small'); status.setAttribute('aria-live', 'polite');
    var result = el('div', 'ln-feedback'), hintBox = el('div', 'ln-hints'), model = el('div', 'ln-model');
    var hintsShown = 0;
    function showResult(r, n) {
      clear(result);
      add(result, el('h4', null, 'Attempt ' + n + ': ' + r.summary));
      var ul = el('ul', 'ln-numres');
      r.parts.forEach(function (p) {
        var li = el('li', p.correct ? 'ok' : 'no');
        add(li, el('b', null, (p.correct ? 'Correct · ' : 'Not yet · ') + p.label));
        if (!p.correct && p.hint) li.appendChild(el('span', 'muted small', ' ' + p.hint));
        ul.appendChild(li);
      });
      result.appendChild(ul);
    }
    var check = btn(saved ? 'Check a new attempt' : 'Check my answers', 'btn btn-primary', function () {
      var answers = {}; ex.numeric.parts.forEach(function (p) { answers[p.id] = inputs[p.id].value; });
      check.disabled = true; status.textContent = 'Checking…';
      fn('learn-state', { action: 'check', exercise: ex.key, answers: answers }).then(function (r) {
        check.disabled = false;
        if (r.status === 401) return expired();
        if (!r.ok) { status.textContent = errText(r, 'Could not check just now. Your answers are kept; try again.'); return; }
        status.textContent = '';
        dash.exercises[ex.key] = { count: r.json.attempt_no, latest: { attempt_no: r.json.attempt_no } };
        showResult(r.json.result, r.json.attempt_no);
        check.textContent = 'Check a new attempt';
        result.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        refreshComplete();
      });
    });
    var hintBtn = btn('Give me a hint', 'btn btn-ghost', function () {
      if (hintsShown >= ex.hints.length) { status.textContent = 'That is all the hints. Try the worked answer if you are stuck.'; return; }
      hintBox.appendChild(el('p', 'ln-hint', 'Hint ' + (hintsShown + 1) + ': ' + ex.hints[hintsShown])); hintsShown++;
      if (hintsShown >= ex.hints.length) hintBtn.textContent = 'No more hints';
    });
    var reveal = btn('Show the worked answer', 'btn btn-ghost', function () {
      var tried = !!dash.exercises[ex.key];
      if (!tried && !window.confirm('You have not tried this yet. You will learn more if you attempt it first. Show the worked answer anyway?')) return;
      reveal.disabled = true;
      fn('learn-state', { action: 'reveal', exercise: ex.key, explicit: !tried }).then(function (r) {
        reveal.disabled = false;
        if (r.status === 401) return expired();
        if (!r.ok) { status.textContent = errText(r); return; }
        clear(model); add(model, el('h4', null, 'Worked answer'), paragraphs(r.json.modelAnswer, 'ln-text'));
      });
    });
    var row = el('div', 'btn-row ln-actions'); add(row, check, hintBtn, reveal);
    add(card, row, status, hintBox, result, model);
    return card;
  }

  function exerciseCard(modKey, ex) {
    var card = el('section', 'card ln-exercise');
    var saved = dash.exercises[ex.key];
    add(card, el('p', 'eyebrow', 'Exercise'), el('h3', null, ex.title), paragraphs(ex.prompt, 'ln-prompt'));

    (ex.exhibits || []).forEach(function (c) { card.appendChild(chartEl(c)); });
    if (ex.table) {
      var tb = el('table', 'ln-table'); tb.appendChild(el('caption', null, ex.table.caption));
      var thead = el('thead'), hr = el('tr'); ex.table.head.forEach(function (h) { hr.appendChild(el('th', null, h)); }); thead.appendChild(hr); tb.appendChild(thead);
      var tbody = el('tbody'); ex.table.rows.forEach(function (r) { var tr = el('tr'); r.forEach(function (c) { tr.appendChild(el('td', null, c)); }); tbody.appendChild(tr); }); tb.appendChild(tbody);
      card.appendChild(tb);
    }
    if (ex.tools.indexOf('scratchpad') >= 0) card.appendChild(scratchpad());
    if (ex.numeric) return numericCard(modKey, ex, card, saved);

    var inputs = {};   // field id -> textarea
    var form = el('div', 'ln-fields');
    var single = null;
    if (ex.fields) {
      ex.fields.forEach(function (f) {
        var lab = el('label', 'ln-field'); lab.appendChild(el('span', 'ln-field-l', f.label));
        if (f.hint) lab.appendChild(el('span', 'muted small', f.hint));
        var ta = el('textarea'); ta.rows = f.rows || 3; ta.maxLength = 2500;
        var d = draftGet(ex.key + '.' + f.id); if (d) ta.value = d;
        ta.addEventListener('input', function () { draftSet(ex.key + '.' + f.id, ta.value); });
        lab.appendChild(ta); form.appendChild(lab); inputs[f.id] = ta;
      });
    } else {
      var lab = el('label', 'ln-field'); lab.appendChild(el('span', 'ln-field-l', 'Your answer'));
      single = el('textarea'); single.rows = ex.tools.indexOf('tree') >= 0 ? 12 : 8; single.maxLength = 6000;
      if (ex.placeholder) single.placeholder = ex.placeholder;
      var d2 = draftGet(ex.key) || (saved && saved.latest ? '' : ''); if (d2) single.value = d2;
      single.addEventListener('input', function () { draftSet(ex.key, single.value); });
      if (ex.tools.indexOf('tree') >= 0) lab.appendChild(outlineTools(single));
      lab.appendChild(single); form.appendChild(lab);
    }
    card.appendChild(form);

    var status = el('p', 'ln-status muted small'); status.setAttribute('aria-live', 'polite');
    var result = el('div', 'ln-feedback');
    var hintBox = el('div', 'ln-hints');
    var model = el('div', 'ln-model');
    var hintsShown = 0;

    var send = btn(saved ? 'Get feedback on a new attempt' : 'Get feedback', 'btn btn-primary', function () {
      var payload = { action: 'feedback', exercise: ex.key };
      if (ex.fields) { var o = {}; ex.fields.forEach(function (f) { o[f.id] = inputs[f.id].value; }); payload.fields = o; } else { payload.submission = single.value; }
      send.disabled = true; status.textContent = 'Reviewing your answer. This usually takes 15 to 40 seconds…';
      fn('learn-tutor', payload, 90000).then(function (r) {
        send.disabled = false;
        if (r.status === 401) return expired();
        if (!r.ok) { status.textContent = errText(r, 'Feedback could not be written just now. Your work is kept; try again.'); return; }
        status.textContent = savedLine(r.json.attempt_no);
        if (outOfTries(r.json.attempt_no)) { send.disabled = true; }
        dash.exercises[ex.key] = { count: r.json.attempt_no, latest: { attempt_no: r.json.attempt_no, feedback: r.json.feedback } };
        showFeedback(result, r.json.feedback, r.json.attempt_no);
        send.textContent = outOfTries(r.json.attempt_no) ? 'No tries left' : 'Get feedback on a new attempt';
        result.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        refreshComplete();
      });
    });
    function outOfTries(n) { var max = triesPerExercise(); return !!(max && n >= max); }
    function savedLine(n) {
      var max = triesPerExercise();
      if (!max) return 'Attempt ' + n + ' saved.';
      return n >= max ? 'That was your last try. Read the model answer, then complete the lesson below.' : 'Attempt ' + n + ' of ' + max + ' saved.';
    }
    if (saved && outOfTries(saved.count)) { send.disabled = true; send.textContent = 'No tries left'; status.textContent = 'You have used all ' + triesPerExercise() + ' tries. Read the model answer, then complete the lesson below.'; }
    var hintBtn = btn('Give me a hint', 'btn btn-ghost', function () {
      if (hintsShown >= ex.hints.length) { status.textContent = 'That is all the hints. Try the model answer if you are stuck.'; return; }
      hintBox.appendChild(el('p', 'ln-hint', 'Hint ' + (hintsShown + 1) + ': ' + ex.hints[hintsShown])); hintsShown++;
      if (hintsShown >= ex.hints.length) hintBtn.textContent = 'No more hints';
    });
    var reveal = btn('Show the model answer', 'btn btn-ghost', function () {
      var tried = !!dash.exercises[ex.key];
      if (!tried && !window.confirm('You have not tried this yet. You will learn more if you attempt it first. Show the model answer anyway?')) return;
      reveal.disabled = true;
      fn('learn-state', { action: 'reveal', exercise: ex.key, explicit: !tried }).then(function (r) {
        reveal.disabled = false;
        if (r.status === 401) return expired();
        if (!r.ok) { status.textContent = errText(r); return; }
        clear(model); add(model, el('h4', null, 'Model answer'), paragraphs(r.json.modelAnswer, 'ln-text'), el('p', 'muted small', 'Yours does not need to match it word for word. Look at the structure and the reasoning.'));
      });
    });
    add(card, el('div', 'btn-row ln-actions'), status);
    card.querySelector('.ln-actions').appendChild(send); card.querySelector('.ln-actions').appendChild(hintBtn); card.querySelector('.ln-actions').appendChild(reveal);
    add(card, hintBox, result, model);

    if (saved && saved.latest && saved.latest.feedback) {
      showFeedback(result, saved.latest.feedback, saved.latest.attempt_no, true);
      if (saved.latest.submission) {
        var d3 = document.createElement('details'); d3.className = 'ln-last';
        d3.appendChild(el('summary', null, 'Your last attempt'));
        d3.appendChild(paragraphs(saved.latest.submission, 'ln-text')); result.appendChild(d3);
      }
    }
    return card;
  }
  function refreshComplete() {
    // Enable "Mark module complete" once every exercise has an attempt.
    var cur = document.querySelector('.ln-complete button.btn-primary');
    if (!cur) return;
    for (var key in moduleCache) {
      var m = moduleCache[key]; if (!m) continue;
      var ok = m.exercises.every(function (e) { return dash.exercises[e.key]; });
      var info = infoFor(key); if (info) info.attempted = ok;
    }
    cur.disabled = false;
    var rule = document.querySelector('.ln-complete-rule');
    if (rule) rule.textContent = rule.textContent.replace('Try the exercise first. ', '');
  }
  // Feedback, structured: the verdict in one line, what worked and what to improve side by side, one thing to try next,
  // and the per-skill ratings tucked behind a disclosure so the first view is short.
  function showFeedback(box, f, n, resumed) {
    clear(box);
    var wrap = el('div', 'ln-fbx');
    var head = el('div', 'ln-fbx-head');
    add(head, el('span', 'ln-fbx-k', 'Feedback · attempt ' + n), el('p', 'ln-fbx-sum', f.summary));
    wrap.appendChild(head);

    function col(title, items, cls, ic) {
      if (!items || !items.length) return null;
      var c = el('div', 'ln-fbx-col ' + cls);
      var h = el('p', 'ln-fbx-h'); add(h, icon(ic), document.createTextNode(title)); c.appendChild(h);
      var ul = el('ul'); items.forEach(function (t) { ul.appendChild(el('li', null, t)); }); c.appendChild(ul); return c;
    }
    var good = col('What worked', f.strengths, 'good', 'check'), todo = col('To improve', f.improvements, 'todo', 'arrow');
    if (good || todo) { var cols = el('div', 'ln-fbx-cols'); add(cols, good, todo); wrap.appendChild(cols); }

    if (f.nextHint || f.followUp) {
      var nx = el('div', 'ln-fbx-next');
      var nh = el('p', 'ln-fbx-h'); add(nh, icon('target'), document.createTextNode('Try next')); nx.appendChild(nh);
      if (f.nextHint) nx.appendChild(el('p', null, f.nextHint));
      if (f.followUp) nx.appendChild(el('p', 'ln-follow', 'Think about this: ' + f.followUp));
      wrap.appendChild(nx);
    }
    if (f.dimensions && f.dimensions.length) {
      var d = document.createElement('details'); d.className = 'ln-fbx-dims';
      d.appendChild(el('summary', null, 'How each skill was rated'));
      var chips = el('div', 'ln-chips');
      f.dimensions.forEach(function (dm) {
        var c = el('div', 'ln-chip'); add(c, el('b', null, dm.label), el('span', null, dm.rating || 'Not enough to judge'), dm.note ? el('small', 'muted', dm.note) : null); chips.appendChild(c);
      });
      d.appendChild(chips); wrap.appendChild(d);
    }
    box.appendChild(wrap);
  }

  // ---------------------------------------------------------------- practising with Nour in writing
  function chatPanel(histKey, opener, payload) {
    var wrap = el('div', 'ln-chat-panel');
    var log = el('div', 'ln-chat-log'); log.setAttribute('aria-live', 'polite');
    var hist = chatHistory[histKey] = chatHistory[histKey] || [];
    function draw(role, text) { var m = el('div', 'ln-msg ' + role); m.appendChild(paragraphs(text, 'ln-text')); log.appendChild(m); log.scrollTop = log.scrollHeight; }
    if (opener) draw('assistant', opener);
    hist.forEach(function (t) { draw(t.role, t.content); });
    var form = el('form', 'ln-chat-form');
    var ta = el('textarea'); ta.rows = 2; ta.maxLength = 800; ta.placeholder = opener ? 'Type your answer, or ask a question' : 'For example: how do I know which branch to start with?'; ta.setAttribute('aria-label', 'Your message to ' + COACH);
    var go = el('button', 'btn btn-primary btn-sm', 'Send'); go.type = 'submit';
    var note = el('p', 'muted small', COACH + ' is an AI coach. It gives hints rather than doing the work for you, and nothing here is scored.');
    add(form, ta, go);
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var q = ta.value.trim(); if (!q) return;
      go.disabled = true; draw('user', q); ta.value = '';
      var pending = el('div', 'ln-msg assistant muted', 'Thinking…'); log.appendChild(pending);
      var body = payload(); body.message = q; body.history = hist.slice(-8); if (opener) body.practice = true;
      fn('learn-tutor', body, 60000).then(function (r) {
        go.disabled = false; log.removeChild(pending);
        if (r.status === 401) return expired();
        if (!r.ok) { ta.value = q; draw('assistant', errText(r, COACH + ' could not answer just now. Try again.')); return; }
        hist.push({ role: 'user', content: q }); hist.push({ role: 'assistant', content: r.json.reply }); draw('assistant', r.json.reply);
      });
    });
    add(wrap, log, form, note);
    return wrap;
  }
  function chatBox(key) {
    var d = document.createElement('details'); d.className = 'card ln-chat';
    d.appendChild(el('summary', null, 'Practise with ' + COACH));
    var m = dash.map && dash.map.lessons[key];
    d.appendChild(chatPanel(key, m ? m.opener : null, function () { return { action: 'chat', module: key }; }));
    return d;
  }

  // ---------------------------------------------------------------- Mini Case Challenge
  var mini = null;   // working state of the case in this page: { stage: 0..4, saved: {...} }
  function miniOpen() {
    var m = dash.mini;
    if (m.finished) return miniResult(m.result, true);
    if (!m.started) {
      clear(app);
      var c = el('div', 'card mx-card');
      add(c, el('h3', null, m.title), paragraphs(m.case.intro), el('p', 'muted', 'About ' + m.case.minutes + ' minutes, in five short stages. Guidance is minimal here: this is where you show what you have learned. Your Foundations Score comes from this and your exercises.'),
        btn('Start the case', 'btn btn-primary', function () { miniStart(); }), btn('Back', 'btn btn-ghost', home));
      app.appendChild(c); return;
    }
    mini = { stage: firstOpenStage(), saved: m.saved }; miniStage();
  }
  function miniStart() {
    spin('Starting the case…');
    fn('learn-tutor', { action: 'mini_start' }, 30000).then(function (r) {
      if (r.status === 401) return expired();
      if (!r.ok) return failed(load, errText(r));
      fn('learn-state', { action: 'get' }).then(function (g) { if (g.ok) dash = g.json; dash.mini.started = true; mini = { stage: 0, saved: dash.mini.saved }; miniStage(); });
    });
  }
  function firstOpenStage() {
    var s = dash.mini.saved;
    if (!s.framework) return (s.questions && s.questions.length) ? 1 : 0;
    if (!s.quant) return 2; if (!s.interpret) return 3; return 4;
  }
  function stageHeader(i) {
    var c = dash.mini.case;
    var nav = el('div', 'ln-bar'); add(nav, btn('← Course', 'btn btn-ghost btn-sm', function () { load(); }), el('span', 'muted small', 'Stage ' + (i + 1) + ' of ' + c.stages.length));
    app.appendChild(nav);
    var dots = el('ol', 'ln-path ln-stages');
    c.stages.forEach(function (s, k) { var li = el('li', k === i ? 'is-now' : (k < i ? 'is-done' : '')); li.textContent = s.title; dots.appendChild(li); });
    add(app, dots, el('h2', 'ln-title', dash.mini.title), paragraphs(c.intro, 'ln-prompt'));
    var st = c.stages[i]; add(app, el('h3', null, st.title), el('p', 'lede', st.instruction));
  }
  function miniStage() {
    clear(app); var c = dash.mini.case, i = mini.stage;
    stageHeader(i);
    var key = c.stages[i].key;
    if (key === 'clarify') return miniClarify();
    if (key === 'framework') return miniText('framework', true);
    if (key === 'quant') return miniQuant();
    if (key === 'interpret') return miniFields('interpret', c.interpretFields);
    if (key === 'recommend') return miniFields('recommend', c.recommendFields);
  }
  function miniNext() { mini.stage = Math.min(mini.stage + 1, dash.mini.case.stages.length - 1); miniStage(); top(); }
  function miniPrev(box) { if (mini.stage > 0) box.appendChild(btn('Back', 'btn btn-ghost', function () { mini.stage--; miniStage(); top(); })); }

  function miniClarify() {
    var qs = (mini.saved.questions || []).slice(), left = dash.mini.maxQuestions - qs.length;
    var log = el('div', 'ln-chat-log'); log.setAttribute('aria-live', 'polite');
    function draw(role, text) { var m = el('div', 'ln-msg ' + role); m.appendChild(paragraphs(text, 'ln-text')); log.appendChild(m); }
    qs.forEach(function (q) { draw('user', q.q); draw('assistant', q.a); });
    var counter = el('p', 'muted small', left + ' question' + (left === 1 ? '' : 's') + ' left');
    var form = el('form', 'ln-chat-form');
    var ta = el('textarea'); ta.rows = 2; ta.maxLength = 300; ta.placeholder = 'One specific question…'; ta.setAttribute('aria-label', 'Your question');
    var go = el('button', 'btn btn-primary btn-sm', 'Ask'); go.type = 'submit';
    var note = el('p', 'muted small');
    add(form, ta, go);
    if (left <= 0) { form.hidden = true; counter.textContent = 'You have asked all your questions.'; }
    form.addEventListener('submit', function (e) {
      e.preventDefault(); var q = ta.value.trim(); if (q.length < 3) return;
      go.disabled = true; note.textContent = '';
      fn('learn-tutor', { action: 'mini_ask', question: q }, 60000).then(function (r) {
        go.disabled = false;
        if (r.status === 401) return expired();
        if (!r.ok) { note.textContent = errText(r); return; }
        draw('user', q); draw('assistant', r.json.answer); ta.value = '';
        qs.push({ q: q, a: r.json.answer }); mini.saved.questions = qs;
        left = r.json.remaining; counter.textContent = left + ' question' + (left === 1 ? '' : 's') + ' left';
        if (left <= 0) { form.hidden = true; counter.textContent = 'You have asked all your questions.'; }
      });
    });
    var row = el('div', 'btn-row'); add(row, btn('Done asking', 'btn btn-primary', miniNext)); miniPrev(row);
    add(app, log, counter, form, note, row);
  }
  function miniText(stage, tree) {
    var lab = el('label', 'ln-field'); lab.appendChild(el('span', 'ln-field-l', 'Your structure'));
    var ta = el('textarea'); ta.rows = 12; ta.maxLength = 4000; ta.value = mini.saved[stage] || draftGet('mini.' + stage);
    ta.placeholder = '1. First main branch\n   - sub-branch\n2. Second main branch\n\nHypothesis: ...\nI would start with: ... because ...';
    ta.addEventListener('input', function () { draftSet('mini.' + stage, ta.value); });
    if (tree) lab.appendChild(outlineTools(ta));
    lab.appendChild(ta);
    var note = el('p', 'ln-status muted small'); note.setAttribute('aria-live', 'polite');
    var row = el('div', 'btn-row');
    var save = btn('Save and continue', 'btn btn-primary', function () {
      save.disabled = true;
      fn('learn-tutor', { action: 'mini_save', stage: stage, data: ta.value }, 30000).then(function (r) {
        save.disabled = false;
        if (r.status === 401) return expired();
        if (!r.ok) { note.textContent = errText(r); return; }
        mini.saved[stage] = ta.value.trim(); draftSet('mini.' + stage, ''); miniNext();
      });
    });
    add(row, save); miniPrev(row); add(app, lab, note, row);
  }
  function dataPack() {
    var t = dash.mini.case.dataPack, tb = el('table', 'ln-table'); tb.appendChild(el('caption', null, t.caption));
    var thead = el('thead'), hr = el('tr'); t.head.forEach(function (h) { hr.appendChild(el('th', null, h)); }); thead.appendChild(hr); tb.appendChild(thead);
    var tbody = el('tbody'); t.rows.forEach(function (r) { var tr = el('tr'); r.forEach(function (c) { tr.appendChild(el('td', null, c)); }); tbody.appendChild(tr); }); tb.appendChild(tbody);
    return tb;
  }
  function miniQuant() {
    var q = mini.saved.quant || {};
    app.appendChild(dataPack()); app.appendChild(scratchpad());
    var rev = el('input'); rev.type = 'text'; rev.inputMode = 'decimal'; rev.value = q.revenue_m != null ? q.revenue_m : draftGet('mini.rev');
    var pay = el('input'); pay.type = 'text'; pay.inputMode = 'decimal'; pay.value = q.payback_years != null ? q.payback_years : draftGet('mini.pay');
    var work = el('textarea'); work.rows = 5; work.maxLength = 2500; work.value = q.working || draftGet('mini.work');
    function keep() { draftSet('mini.rev', rev.value); draftSet('mini.pay', pay.value); draftSet('mini.work', work.value); }
    [rev, pay, work].forEach(function (n) { n.addEventListener('input', keep); });
    function field(label, hint, node) { var l = el('label', 'ln-field'); add(l, el('span', 'ln-field-l', label), el('span', 'muted small', hint), node); return l; }
    var note = el('p', 'ln-status muted small'); note.setAttribute('aria-live', 'polite');
    var row = el('div', 'btn-row');
    var save = btn('Save and continue', 'btn btn-primary', function () {
      save.disabled = true;
      fn('learn-tutor', { action: 'mini_save', stage: 'quant', data: { revenue_m: rev.value, payback_years: pay.value, working: work.value } }, 30000).then(function (r) {
        save.disabled = false;
        if (r.status === 401) return expired();
        if (!r.ok) { note.textContent = errText(r); return; }
        mini.saved.quant = { revenue_m: parseFloat(rev.value), payback_years: parseFloat(pay.value), working: work.value.trim() };
        ['mini.rev', 'mini.pay', 'mini.work'].forEach(function (k) { draftSet(k, ''); }); miniNext();
      });
    });
    add(row, save); miniPrev(row);
    add(app, field('Annual revenue (AED millions)', 'A number such as 2.7', rev), field('Simple payback (years)', 'A number such as 7.5', pay), field('Your working', 'Show the steps.', work), note, row);
  }
  function miniFields(stage, fields) {
    var vals = mini.saved[stage] || {}, inputs = {};
    fields.forEach(function (f) {
      var l = el('label', 'ln-field'); l.appendChild(el('span', 'ln-field-l', f.label));
      var ta = el('textarea'); ta.rows = f.rows || 3; ta.maxLength = 2500; ta.value = vals[f.id] || draftGet('mini.' + stage + '.' + f.id);
      ta.addEventListener('input', function () { draftSet('mini.' + stage + '.' + f.id, ta.value); });
      l.appendChild(ta); app.appendChild(l); inputs[f.id] = ta;
    });
    var note = el('p', 'ln-status muted small'); note.setAttribute('aria-live', 'polite');
    var row = el('div', 'btn-row'); var last = stage === 'recommend';
    var save = btn(last ? 'Save and see my result' : 'Save and continue', 'btn btn-primary', function () {
      var data = {}; fields.forEach(function (f) { data[f.id] = inputs[f.id].value; });
      save.disabled = true;
      fn('learn-tutor', { action: 'mini_save', stage: stage, data: data }, 30000).then(function (r) {
        if (r.status === 401) return expired();
        if (!r.ok) { save.disabled = false; note.textContent = errText(r); return; }
        mini.saved[stage] = data; fields.forEach(function (f) { draftSet('mini.' + stage + '.' + f.id, ''); });
        if (!last) { save.disabled = false; return miniNext(); }
        spin('Your tutor is assessing the whole case. This usually takes 30 to 60 seconds…'); // the shared ring, replaced by the result
        fn('learn-tutor', { action: 'mini_finish' }, 120000).then(function (f) {
          if (f.status === 401) return expired();
          if (!f.ok) {
            // put the last step back (answers are restored from mini.saved) and show the error under it
            var msg = errText(f, 'The tutor could not finish just now. Your answers are saved; try again.');
            miniStage();
            var st = app.querySelector('.ln-status'); if (st) st.textContent = msg;
            return;
          }
          fn('learn-state', { action: 'get' }).then(function (g) { if (g.ok) dash = g.json; miniResult(f.json.result, false); });
        });
      });
    });
    add(row, save); miniPrev(row); add(app, note, row);
  }
  function miniResult(res, fromHome) {
    clear(app); top();
    var nav = el('div', 'ln-bar'); add(nav, btn('← Course', 'btn btn-ghost btn-sm', function () { load(); })); app.appendChild(nav);
    var r = res.readiness;
    var head = el('div', 'card ln-readiness');
    add(head, el('p', 'eyebrow', 'Foundations Assessment result'));
    if (r.overall === null) {
      add(head, el('h3', null, 'Not enough evidence for a score yet'), el('p', 'muted', 'A Foundations Score needs evidence in at least five of the six skills. Complete the exercises you skipped, then run the case again.'));
    } else {
      var big = el('div', 'ln-score'); add(big, el('span', 'ln-score-n', String(Math.round(r.overall))), el('span', 'ln-score-of', '/ 100'));
      add(head, big, el('h3', null, r.band.label), el('p', 'muted', r.band.note));
    }
    add(head, el('p', 'ln-summary', res.summary), dimBars(r.dimensions));
    app.appendChild(head);

    var q = el('div', 'card'); q.appendChild(el('h4', null, 'Your numbers'));
    var qn = res.quant || {};
    var years = typeof qn.paybackYears === 'number' ? qn.paybackYears : null;
    var need = typeof qn.requirementYears === 'number' ? qn.requirementYears : 5;
    add(q, el('p', null, 'Annual revenue: ' + (qn.revenueOk ? 'correct.' : 'not quite right. Check the order of operations: courts x hours x days x occupancy x price.')),
      el('p', null, 'Payback calculation: ' + (qn.paybackOk ? 'correct.' : 'not quite right. Payback is the investment divided by annual profit after fixed and variable costs.')));
    if (years !== null) {
      var meets = years <= need;
      add(q, el('p', null, 'Against the board: your payback of ' + (Math.round(years * 10) / 10) + ' years ' + (meets ? 'meets' : 'misses') + ' the ' + need + '-year requirement' + (meets || !qn.paybackOk ? '.' : '. That is a finding, not a mistake: spotting the gap is the heart of this case.')));
    }
    app.appendChild(q);

    function list(title, items, strengths) {
      var c = el('div', 'card'); c.appendChild(el('h4', null, title));
      if (!items.length) c.appendChild(el('p', 'muted', 'Nothing to show yet.'));
      items.forEach(function (it) {
        var d = el('div', 'ln-pri'); add(d, el('b', null, it.label + ' · ' + Math.round(it.score) + '/100'));
        if (it.note) d.appendChild(el('p', 'muted', it.note));
        if (!strengths) { d.appendChild(el('p', null, it.action)); var m = infoFor(it.module); if (m && !m.locked) d.appendChild(btn('Revisit ' + m.title, 'btn btn-ghost btn-sm', function () { openModule(it.module); })); }
        c.appendChild(d);
      });
      return c;
    }
    add(app, list('Top strengths', res.strengths, true), list('Your improvement priorities', res.priorities, false));

    var next = el('div', 'card mx-card');
    add(next, el('h3', null, 'Next: test it under pressure'), el('p', 'muted', 'Practise a full case with an AI interviewer, then come back to the exercises behind your lowest scores.'));
    var a = el('a', 'btn btn-primary', 'Practise a full case'); a.href = START; next.appendChild(a);
    next.appendChild(btn('Try the Mini Case again', 'btn btn-ghost', function () {
      if (window.confirm('Start the Mini Case again? Your current result will be replaced when you finish the new attempt.')) miniStart();
    }));
    app.appendChild(next);
    app.appendChild(rubricBox());
  }

  // ---------------------------------------------------------------- start
  function init() {
    if (!ready()) { clear(app); app.appendChild(el('p', 'muted', 'This course is not available yet.')); return; }
    S.restore(API, KEY).then(function (s) {
      if (s) { token = s.token; email = s.email; load(); } else { signIn(); }
    });
  }
  init();
})();
