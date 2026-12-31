// Mada Academy: Craft Your Stories with Nour, and the My Stories bank. Everything a candidate sees comes from the
// `stories` function, which only ever returns the signed-in candidate's own rows.
(function () {
  var app = document.getElementById('stories-app');
  if (!app || !window.MadaFit) return;
  var F = window.MadaFit, el = F.el, add = F.add, btn = F.btn, link = F.link;
  var FIT = app.getAttribute('data-fit') || '';          // empty while the fit interview is not listed
  var ACADEMY = app.getAttribute('data-academy') || '../learn/';
  var PRICING = app.getAttribute('data-pricing') || '../../pricing/';
  var EXPERT = app.getAttribute('data-expert') || '../../expert/';
  var VOICE_SRC = app.getAttribute('data-voice-src') || '';
  var mode = 'type', call = null;                        // how the candidate is answering Nour, and the talk in progress
  var STATUS = { not_started: 'Not started', in_progress: 'In progress', draft_completed: 'Draft completed', ready_for_practice: 'Ready for practice', needs_refinement: 'Needs refinement', practised: 'Practised' };
  var C, data = null, tab = 'stories', filter = { q: '', status: '', competency: '', archived: false };

  function api(body, timeout) { return C.call('stories', body, timeout); }
  function competency(id) { return (data && data.competencies[id]) || id; }
  function go(params) {
    try { history.replaceState(null, '', location.pathname + (params ? '?' + params : '')); } catch (e) {}
  }
  function pill(text, cls) { return el('span', 'fit-pill' + (cls ? ' ' + cls : ''), text); }
  function statusPill(s) { return pill(STATUS[s] || s, 'is-' + s); }
  function meter(pct, label) {
    var box = el('div', 'fit-meter');
    var bar = el('div', 'fit-meter-bar'); bar.setAttribute('role', 'progressbar'); bar.setAttribute('aria-valuemin', '0'); bar.setAttribute('aria-valuemax', '100');
    bar.setAttribute('aria-valuenow', String(pct)); bar.setAttribute('aria-label', label);
    var i = el('i'); i.style.width = pct + '%'; bar.appendChild(i);
    add(box, el('span', 'fit-meter-l', label + ': ' + pct + '%'), bar);
    return box;
  }
  function locked(text) {
    var box = el('div', 'fit-note');
    add(box, el('p', null, text), link('See the passes', PRICING, 'btn btn-primary btn-sm'));
    return box;
  }
  function oops(r, into) {
    if (r.code === 'academy_required') {
      into.appendChild(locked(r.message));
      // A second story (or a locked guide) was asked for: say what a pass adds, in the shared dialog.
      if (window.MadaUpgrade) window.MadaUpgrade.open({ context: 'second_story' });
      return;
    }
    var p = el('p', 'fit-error', r.message || 'Something went wrong. Please try again.'); p.setAttribute('role', 'alert');
    into.appendChild(p);
  }
  function top(back) {
    var bar = el('div', 'fit-top');
    if (back) add(bar, btn('← ' + back.label, 'fit-textbtn', back.go));
    else add(bar, el('span', 'muted small', 'Signed in as ' + C.email));
    var right = el('span', 'fit-top-r');
    if (FIT) right.appendChild(link('Fit Interview', FIT, 'fit-textbtn'));
    right.appendChild(btn('Sign out', 'fit-textbtn', function () { C.signOut(); }));
    bar.appendChild(right);
    return bar;
  }

  // ---------------------------------------------------------------- home
  function load(then) {
    hangUp(true);
    C.loader('Opening your stories…');
    api({ action: 'overview' }).then(function (r) {
      if (!r.ok) return C.failed(r.message || 'We could not load your stories.', function () { load(then); });
      // An answer without the parts this page draws from would leave a half-built page: say so instead.
      if (!r.data || !r.data.access || !Array.isArray(r.data.stories)) return C.failed('We could not load your stories.', function () { load(then); });
      data = r.data;
      (then || home)();
    });
  }

  function home() {
    hangUp(true);
    go('');
    C.clear();
    var root = el('div', 'fit');
    root.appendChild(top());
    var intro = el('div', 'fit-intro');
    add(intro, el('h2', null, 'My Stories'), el('p', 'muted', 'Your experiences. Your achievements. Your interview-ready stories. All in one place.'));
    root.appendChild(intro);
    if (!data.access.full) {
      root.appendChild(locked(data.access.free_stories_left > 0
        ? 'Your first story with Nour is free, with two question guides. A pass opens every guide and more stories.'
        : 'You have used your free story. A pass opens every question guide and more stories. Your story stays here either way.'));
    }
    var tabs = el('div', 'lib-tabs fit-tabs'); tabs.setAttribute('role', 'group'); tabs.setAttribute('aria-label', 'Sections');
    [['stories', 'My stories'], ['guides', 'Questions and guides'], ['progress', 'My progress']].forEach(function (t) {
      var b = btn(t[1], 'lib-tab' + (tab === t[0] ? ' is-on' : ''), function () { tab = t[0]; home(); });
      b.setAttribute('aria-pressed', tab === t[0] ? 'true' : 'false');
      tabs.appendChild(b);
    });
    root.appendChild(tabs);
    root.appendChild(tab === 'guides' ? guides() : tab === 'progress' ? progressView() : storiesView());
    C.app.appendChild(root);
  }

  function storiesView() {
    var box = el('div');
    var live = data.stories.filter(function (s) { return !s.archived; });
    if (!data.stories.length) {
      var empty = el('div', 'card fit-empty');
      add(empty, el('h3', null, 'Start with one experience'),
        el('p', 'muted', 'Choose a question. Nour asks you one thing at a time and turns what you say into answers you can use.'),
        btn('Choose a question', 'btn btn-primary', function () { tab = 'guides'; home(); }));
      box.appendChild(empty);
      return box;
    }
    var cov = data.coverage;
    var covBox = el('div', 'card fit-cov');
    add(covBox, el('strong', null, 'Competency coverage: ' + cov.covered + ' of ' + cov.total));
    var chips = el('div', 'fit-chips');
    cov.competencies.forEach(function (c) { chips.appendChild(pill((c.stories ? '✓ ' : '') + c.label, c.stories ? 'is-on' : '')); });
    covBox.appendChild(chips);
    cov.warnings.forEach(function (w) { covBox.appendChild(el('p', 'fit-warn', w)); });
    box.appendChild(covBox);

    var tools = el('div', 'fit-tools');
    var search = el('input'); search.type = 'search'; search.placeholder = 'Search your stories'; search.value = filter.q; search.setAttribute('aria-label', 'Search your stories');
    var st = select('Status', [['', 'Any status']].concat(Object.keys(STATUS).filter(function (k) { return k !== 'not_started'; }).map(function (k) { return [k, STATUS[k]]; })), filter.status);
    var cp = select('Competency', [['', 'Any competency']].concat(Object.keys(data.competencies).map(function (k) { return [k, data.competencies[k]]; })), filter.competency);
    var arch = el('label', 'fit-check'); var cb = el('input'); cb.type = 'checkbox'; cb.checked = filter.archived; add(arch, cb, el('span', null, 'Archived'));
    add(tools, search, st, cp, arch, btn('New story', 'btn btn-primary btn-sm', function () { tab = 'guides'; home(); }));
    box.appendChild(tools);

    var list = el('div', 'fit-list');
    function draw() {
      list.textContent = '';
      var rows = data.stories.filter(function (s) {
        return s.archived === filter.archived && (!filter.status || s.status === filter.status) &&
          (!filter.competency || s.competencies.indexOf(filter.competency) >= 0) && (!filter.q || s.search.indexOf(filter.q.toLowerCase()) >= 0);
      });
      rows.forEach(function (s) { list.appendChild(card(s)); });
      if (!rows.length) list.appendChild(el('p', 'muted', live.length || filter.archived ? 'No story matches.' : 'No stories yet.'));
    }
    search.addEventListener('input', function () { filter.q = search.value; draw(); });
    st.addEventListener('change', function () { filter.status = st.value; draw(); });
    cp.addEventListener('change', function () { filter.competency = cp.value; draw(); });
    cb.addEventListener('change', function () { filter.archived = cb.checked; draw(); });
    draw();
    box.appendChild(list);
    return box;
  }

  function select(label, options, value) {
    var s = el('select'); s.setAttribute('aria-label', label);
    options.forEach(function (o) { var op = el('option', null, o[1]); op.value = o[0]; s.appendChild(op); });
    s.value = value || '';
    return s;
  }

  function card(s) {
    var c = el('article', 'card fit-story');
    var head = el('div', 'fit-row');
    add(head, statusPill(s.status), el('span', 'muted small', 'Updated ' + F.fmtDate(s.updated_at)));
    add(c, head, el('h3', null, s.title || s.question), el('p', 'muted small', s.question + (s.experience ? ' · ' + s.experience : '')));
    var chips = el('div', 'fit-chips');
    s.competencies.forEach(function (x) { chips.appendChild(pill(competency(x))); });
    c.appendChild(chips);
    if (!s.approved) c.appendChild(meter(s.completeness, 'Information gathered'));
    var foot = el('div', 'fit-actions');
    foot.appendChild(btn('Open', 'btn btn-primary btn-sm', function () { open(s.id); }));
    if (FIT && s.approved && !s.archived) foot.appendChild(link('Practise in a fit interview', FIT + '?mode=story&story=' + encodeURIComponent(s.id)));
    c.appendChild(foot);
    return c;
  }

  // ---------------------------------------------------------------- questions and guides
  function guides() {
    var box = el('div');
    Object.keys(data.categories).forEach(function (cat) {
      box.appendChild(el('h3', 'fit-h', data.categories[cat]));
      var list = el('div', 'fit-qs');
      data.questions.filter(function (q) { return q.category === cat; }).forEach(function (q) {
        var row = el('div', 'fit-q');
        var text = el('div');
        add(text, el('strong', null, q.label), el('p', 'muted small', q.ask));
        var acts = el('div', 'fit-actions');
        add(acts, btn(q.open ? 'Read the guide' : 'Guide (with a pass)', 'btn btn-ghost btn-sm', function () { guide(q.id); }),
          btn('Craft with Nour', 'btn btn-primary btn-sm', function (b) { start(q.id, null, b); }));
        add(row, text, acts);
        list.appendChild(row);
      });
      box.appendChild(list);
    });
    var s = el('div', 'card fit-struct');
    s.appendChild(el('h3', null, 'Structures, and when to use them'));
    var ul = el('ul');
    data.structures.forEach(function (x) { var li = el('li'); add(li, el('strong', null, x.name + '. '), document.createTextNode(x.use)); ul.appendChild(li); });
    add(s, ul, el('p', 'muted small', 'Not every question needs STAR. A motivation answer is a reason, its evidence and a link to the job.'));
    box.appendChild(s);
    return box;
  }

  function guide(id) {
    C.loader('Opening the guide…');
    api({ action: 'guide', question_id: id }).then(function (r) {
      C.clear();
      var root = el('div', 'fit');
      root.appendChild(top({ label: 'All questions', go: function () { tab = 'guides'; home(); } }));
      if (!r.ok) { oops(r, root); C.app.appendChild(root); return; }
      var q = r.data.question, g = r.data.guide;
      go('guide=' + q.id);
      add(root, el('h2', null, q.label), el('p', 'lede', '“' + q.asks[0] + '”'));
      function section(title, body) {
        var s = el('section', 'card fit-guide');
        s.appendChild(el('h3', null, title));
        if (Array.isArray(body)) { var ul = el('ul'); body.forEach(function (x) { ul.appendChild(el('li', null, x)); }); s.appendChild(ul); }
        else s.appendChild(el('p', null, body));
        return s;
      }
      add(root, section('What the interviewer is assessing', g.assessed));
      var two = el('div', 'fit-two');
      add(two, section('A strong answer', g.strong), section('A weak answer', g.weak));
      add(root, two, section('How to structure it', g.structure), section('How long', g.duration), section('Common mistakes', g.mistakes),
        section('Strong example (invented, to show the shape)', g.strong_example), section('Weak example', g.weak_example),
        section('Likely follow-ups', g.follow_ups), section('Advice', g.advice));
      var acts = el('div', 'fit-actions');
      add(acts, btn('Craft this story with Nour', 'btn btn-primary', function (b) { start(q.id, null, b); }),
        FIT ? link('Practise this in a fit interview', FIT + '?mode=quick&q=' + encodeURIComponent(q.id), 'btn btn-ghost') : null);
      root.appendChild(acts);
      C.app.appendChild(root);
      window.scrollTo(0, Math.max(0, C.app.getBoundingClientRect().top + window.scrollY - 90));
    });
  }

  function start(questionId, reportId, b) {
    if (b) b.disabled = true;
    C.loader('Getting Nour ready…');
    api({ action: 'start', question_id: questionId, report_id: reportId || undefined }).then(function (r) {
      if (!r.ok) {
        return load(function () { tab = 'guides'; home(); var box = C.app.querySelector('.fit'); var holder = el('div'); oops(r, holder); box.insertBefore(holder, box.children[2]); });
      }
      showStory(r.data.story, [], 'chat');
    });
  }

  // ---------------------------------------------------------------- one story
  function open(id, view) {
    C.loader('Opening your story…');
    api({ action: 'story', id: id }).then(function (r) {
      if (!r.ok) return C.failed(r.message || 'We could not open that story.', function () { open(id, view); });
      showStory(r.data.story, r.data.versions, view || (r.data.story.draft || r.data.story.content ? 'answer' : 'chat'));
    });
  }

  function showStory(story, versions, view, note) {
    hangUp(true);
    go('story=' + story.id);
    C.clear();
    var root = el('div', 'fit');
    root.appendChild(top({ label: 'My stories', go: function () { tab = 'stories'; load(); } }));
    var head = el('div', 'fit-head');
    var t = el('div');
    add(t, statusPill(story.status), el('h2', null, story.title || story.question), el('p', 'muted', '“' + story.ask + '”'));
    head.appendChild(t);
    root.appendChild(head);
    root.appendChild(manage(story));
    if (note) { var n = el('p', 'fit-ok', note); n.setAttribute('role', 'status'); root.appendChild(n); }
    var hasAnswer = story.draft || story.content;
    if (hasAnswer) {
      var tabs = el('div', 'lib-tabs fit-tabs');
      [['answer', 'My answer'], ['chat', 'Conversation with Nour']].forEach(function (x) {
        tabs.appendChild(btn(x[1], 'lib-tab' + (view === x[0] ? ' is-on' : ''), function () { showStory(story, versions, x[0]); }));
      });
      root.appendChild(tabs);
    }
    root.appendChild(hasAnswer && view === 'answer' ? editor(story, versions) : chat(story, versions));
    C.app.appendChild(root);
  }

  function manage(story) {
    var d = el('details', 'fit-manage');
    d.appendChild(el('summary', null, 'Manage this story'));
    var row = el('div', 'fit-actions');
    var msg = el('div');
    function set(patch, done) {
      var body = { action: 'set', id: story.id };
      for (var k in patch) body[k] = patch[k];
      api(body).then(function (r) { if (r.ok) done(r.data.story); else { msg.textContent = ''; oops(r, msg); } });
    }
    row.appendChild(btn('Rename', 'btn btn-ghost btn-sm', function () {
      var t = window.prompt('A short title for this story', story.title || '');
      if (t && t.trim()) set({ title: t.trim() }, function (s) { showStory(s, [], 'chat'); open(s.id); });
    }));
    if (story.approved && story.status !== 'needs_refinement') row.appendChild(btn('Mark as needing work', 'btn btn-ghost btn-sm', function () { set({ status: 'needs_refinement' }, function (s) { open(s.id); }); }));
    var adapt = select('Use this experience for another question', [['', 'Use for another question…']].concat(data.questions.filter(function (q) { return q.id !== story.question_id; }).map(function (q) { return [q.id, q.label]; })), '');
    adapt.addEventListener('change', function () {
      if (!adapt.value) return;
      api({ action: 'duplicate', id: story.id, question_id: adapt.value }).then(function (r) {
        if (r.ok) showStory(r.data.story, [], 'chat', 'Copied. Your own words came with it; the answer is written again for this question.');
        else { msg.textContent = ''; oops(r, msg); }
      });
    });
    row.appendChild(adapt);
    row.appendChild(btn(story.archived ? 'Restore from archive' : 'Archive', 'btn btn-ghost btn-sm', function () { set({ archived: !story.archived }, function () { tab = 'stories'; load(); }); }));
    row.appendChild(btn('Delete', 'btn btn-ghost btn-sm fit-danger', function () {
      if (!window.confirm('Delete this story and all its versions? This cannot be undone.')) return;
      api({ action: 'remove', id: story.id }).then(function (r) { if (r.ok) { tab = 'stories'; load(); } else { msg.textContent = ''; oops(r, msg); } });
    }));
    add(d, row, msg);
    return d;
  }

  // ---------------------------------------------------------------- coaching with Nour
  function chat(story, versions) {
    var grid = el('div', 'fit-coach');
    var main = el('div', 'card fit-chat');
    var log = el('div', 'fit-log'); log.setAttribute('aria-live', 'polite');
    story.conversation.forEach(function (m) { log.appendChild(bubble(m)); });
    main.appendChild(log);
    var msg = el('div');
    var form = el('form', 'fit-compose');
    var input = el('textarea'); input.rows = 3; input.maxLength = 4000; input.placeholder = 'Answer in your own words. Rough is fine.'; input.setAttribute('aria-label', 'Your answer to Nour');
    var draftKey = 'mada_story_' + story.id;
    try { input.value = sessionStorage.getItem(draftKey) || ''; } catch (e) {}
    input.addEventListener('input', function () { try { sessionStorage.setItem(draftKey, input.value); } catch (e) {} });
    var send = el('button', 'btn btn-primary btn-sm', 'Send'); send.type = 'submit';
    add(form, input, send);
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var text = input.value.trim();
      if (!text || send.disabled) return;
      send.disabled = true; msg.textContent = '';
      var mine = bubble({ role: 'candidate', text: text }), wait = el('p', 'fit-thinking', 'Nour is thinking…');
      add(log, mine, wait); log.scrollTop = log.scrollHeight; input.value = '';
      api({ action: 'message', id: story.id, text: text }, 90000).then(function (r) {
        if (!r.ok) {
          log.removeChild(mine); log.removeChild(wait); input.value = text; send.disabled = false; oops(r, msg);
          if (r.code === 'conflict') msg.appendChild(btn('Reload', 'btn btn-ghost btn-sm', function () { open(story.id, 'chat'); }));
          return;
        }
        try { sessionStorage.removeItem(draftKey); } catch (e2) {}
        showStory(r.data.story, versions, 'chat');
        var box = C.app.querySelector('.fit-compose textarea'); if (box) box.focus();
      });
    });
    input.addEventListener('keydown', function (e) { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); send.click(); } });
    var talk = canTalk() ? talkPanel(story, versions, log) : null;
    if (talk) {
      var switcher = el('div', 'fit-how'); switcher.setAttribute('role', 'group'); switcher.setAttribute('aria-label', 'How to answer Nour');
      var pick = function (m) {
        if (mode === 'talk' && m === 'type') hangUp();
        mode = m; form.hidden = m !== 'type'; talk.hidden = m !== 'talk';
        [typeBtn, talkBtn].forEach(function (x) { var on = x === (m === 'type' ? typeBtn : talkBtn); x.classList.toggle('is-on', on); x.setAttribute('aria-pressed', on ? 'true' : 'false'); });
      };
      var typeBtn = btn('Type it out', 'fit-how-b', function () { pick('type'); });
      var talkBtn = btn('Talk it out', 'fit-how-b', function () { pick('talk'); });
      add(switcher, typeBtn, talkBtn);
      add(main, switcher, msg, form, talk);
      pick(mode);
    } else add(main, msg, form);

    var side = el('aside', 'card fit-side');
    add(side, el('h3', null, 'Your story so far'), meter(story.completeness, 'Information gathered'),
      el('p', 'muted small', 'This shows how much Nour has to work with. It is not a score.'));
    var ul = el('ul', 'fit-elements');
    story.elements.forEach(function (x) {
      var li = el('li', 'is-' + x.state);
      var head = el('div', 'fit-row'); add(head, el('strong', null, x.label), el('span', 'small muted', x.state === 'covered' ? 'Covered' : x.state === 'partial' ? 'Partly' : 'Not yet'));
      add(li, head, x.note ? el('p', 'small muted', x.note) : null);
      ul.appendChild(li);
    });
    side.appendChild(ul);
    var draftMsg = el('div');
    var make = btn(story.draft || story.content ? 'Rewrite my answer' : 'Write my answer', 'btn btn-primary', function (b) { draft(story, versions, b, draftMsg); });
    make.disabled = !story.can_draft;
    add(side, make, story.can_draft ? null : el('p', 'small muted', 'Keep going. Nour still needs: ' + story.draft_needs.join(', ') + '.'), draftMsg, cvPanel(), feedbackPanel(story));
    add(grid, main, side);
    setTimeout(function () { log.scrollTop = log.scrollHeight; }, 0);
    return grid;
  }

  function bubble(m) {
    var b = el('div', 'fit-msg ' + (m.role === 'nour' ? 'is-nour' : 'is-you'));
    add(b, el('span', 'fit-who', m.role === 'nour' ? 'Nour' : 'You'), el('p', null, m.text));
    return b;
  }

  function draft(story, versions, b, msg) {
    if (call) { msg.textContent = ''; msg.appendChild(el('p', 'fit-error', 'End your talk with Nour first, so it is included.')); return; }
    b.disabled = true; msg.textContent = '';
    b.textContent = 'Writing from what you said…';
    api({ action: 'draft', id: story.id }, 120000).then(function (r) {
      if (!r.ok) { b.disabled = false; b.textContent = 'Write my answer'; return oops(r, msg); }
      showStory(r.data.story, versions, 'answer', 'Draft ready. Check every line: keep only what is true and sounds like you.');
    });
  }

  function feedbackPanel(story) {
    if (!story.feedback.length) return null;
    var box = el('div', 'fit-feedback');
    box.appendChild(el('strong', null, 'From your interview report'));
    var ul = el('ul');
    story.feedback.slice(-4).forEach(function (f) { ul.appendChild(el('li', 'small', f.note)); });
    box.appendChild(ul);
    return box;
  }

  // ---------------------------------------------------------------- talking it out
  function canTalk() { return !!(data && data.voice && VOICE_SRC && window.isSecureContext !== false && navigator.mediaDevices && navigator.mediaDevices.getUserMedia); }

  // What was said is kept in the tab until the server has it, so a dropped connection loses nothing.
  function talkKey(id) { return 'mada_talk_' + id; }
  function keep(id, turns) { try { sessionStorage.setItem(talkKey(id), JSON.stringify(turns)); } catch (e) {} }
  function kept(id) { try { return JSON.parse(sessionStorage.getItem(talkKey(id)) || '[]'); } catch (e) { return []; } }
  function forget(id) { try { sessionStorage.removeItem(talkKey(id)); } catch (e) {} }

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

  function hangUp(leaving) { if (call) call.end(!!leaving); }

  function talkPanel(story, versions, log) {
    var box = el('div', 'fit-talk');
    var minutes = Math.round(data.voice.max_seconds / 60);
    function idle(problem) {
      box.textContent = '';
      var unsaved = kept(story.id);
      if (unsaved.some(function (x) { return x.role === 'candidate'; })) {
        var pending = el('div', 'fit-note');
        add(pending, el('p', null, 'Your last talk is not saved yet.'),
          btn('Save it now', 'btn btn-primary btn-sm', function (b) { b.disabled = true; save(unsaved); }),
          btn('Discard it', 'fit-textbtn', function () { forget(story.id); idle(); }));
        box.appendChild(pending);
      }
      if (problem) { var p = el('p', 'fit-error', problem); p.setAttribute('role', 'alert'); box.appendChild(p); }
      add(box, el('p', 'small', 'Talk to Nour out loud, one question at a time, for up to ' + minutes + ' minutes. What you say is added to this story.'),
        el('p', 'small muted', 'This is a voice call with an AI coach. Your voice is recorded and transcribed to run the conversation, and kept for up to 90 days. Nothing you say is scored. You must be 18 or over.'),
        btn('Agree and start talking', 'btn btn-primary', start));
    }
    function save(turns) {
      box.textContent = '';
      var wait = el('p', 'fit-thinking', 'Saving what you said…'); wait.setAttribute('role', 'status'); box.appendChild(wait);
      return api({ action: 'voice_save', id: story.id, turns: turns }, 90000).then(function (r) {
        if (!r.ok) return idle(r.message || 'We could not save your talk. Try again.');
        forget(story.id);
        if (!box.isConnected) return;
        if (!r.data.saved) return idle('We did not catch anything from you. Check your microphone and try again.');
        showStory(r.data.story, versions, 'chat', 'Added to your story. Keep talking, or type the next part.');
      });
    }
    function start() {
      box.textContent = '';
      var wait = el('p', 'fit-thinking', 'Connecting to Nour… Allow the microphone if your browser asks.'); wait.setAttribute('role', 'status'); box.appendChild(wait);
      var turns = kept(story.id), conv = null, over = false, begun = false, timer = null, stall = null;
      var me = { end: finish };
      call = me;
      var stat = el('p', 'fit-call-stat', 'Connecting…'); stat.setAttribute('role', 'status');
      var clock = el('span', 'small muted', '');
      var mute = btn('Mute', 'btn btn-ghost btn-sm', function (b) {
        var off = b.getAttribute('aria-pressed') !== 'true';
        try { conv.setMicMuted(off); } catch (e) { return; }
        b.setAttribute('aria-pressed', off ? 'true' : 'false'); b.textContent = off ? 'Unmute' : 'Mute';
      });
      var end = btn('End and save', 'btn btn-primary btn-sm', function () { finish(false); });

      function finish(leaving) {
        if (over) return;
        over = true;
        if (call === me) call = null;
        if (timer) clearInterval(timer);
        if (stall) clearTimeout(stall);
        try { if (conv) conv.endSession(); } catch (e) {}
        var said = turns.some(function (x) { return x.role === 'candidate'; });
        if (!said) { ended(); forget(story.id); if (!leaving) idle(); return; }
        // Leaving the page saves in the background; the story shows it next time it is opened.
        if (leaving) api({ action: 'voice_save', id: story.id, turns: turns }, 90000).then(function (r) { if (r.ok) forget(story.id); });
        else save(turns);
      }
      function fail(text) { if (over) return; over = true; if (call === me) call = null; if (timer) clearInterval(timer); if (stall) clearTimeout(stall); try { if (conv) conv.endSession(); } catch (e) {} ended(); idle(text); }
      // Nothing to save: tell the server the talk is over, so only the time it really took counts against the Nour time.
      function ended() { if (begun) api({ action: 'voice_end', id: story.id }).then(null, function () {}); }
      function live() {
        box.textContent = '';
        var row = el('div', 'fit-actions'); add(row, mute, end, clock);
        add(box, stat, row);
      }

      navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream) {
        stream.getTracks().forEach(function (x) { x.stop(); });
        if (over) return;
        return loadVoice().then(function () { return api({ action: 'voice_start', id: story.id, consent: true, consent_version: data.voice.consent_version }); }).then(function (r) {
          begun = !!r.ok;
          if (over) { ended(); return; }
          if (!r.ok) return fail(r.message || 'Could not start the call. Try again shortly, or type instead.');
          var max = r.data.max_seconds || data.voice.max_seconds;
          stall = setTimeout(function () { fail('The call did not connect. Check your connection and try again, or type instead.'); }, 45000);
          return window.MadaVoice.Conversation.startSession({
            conversationToken: r.data.token,
            connectionType: 'webrtc',
            dynamicVariables: r.data.dynamic_variables,
            onConnect: function () {
              if (over) return;
              clearTimeout(stall); stall = null;
              live(); stat.textContent = 'Nour is listening';
              var t0 = Date.now();
              timer = setInterval(function () {
                var left = max - Math.floor((Date.now() - t0) / 1000);
                if (left <= 0) return finish(false);
                clock.textContent = Math.floor(left / 60) + ':' + ('0' + (left % 60)).slice(-2) + ' left';
              }, 1000);
            },
            onModeChange: function (m) { if (!over) stat.textContent = m && m.mode === 'speaking' ? 'Nour is speaking' : 'Nour is listening'; },
            onMessage: function (m) {
              if (over || !m || !m.message) return;
              var text = String(m.message).replace(/\[[A-Za-z][A-Za-z ,'-]{0,30}\]\s*/g, '').trim();
              if (!text) return;
              var turn = { role: m.source === 'user' ? 'candidate' : 'nour', text: text };
              turns.push(turn); keep(story.id, turns);
              log.appendChild(bubble(turn)); log.scrollTop = log.scrollHeight;
            },
            onDisconnect: function () { if (over) return; if (stall) fail('The call did not connect. Try again, or type instead.'); else finish(false); },
            onError: function () { if (over) return; if (stall) fail('The call did not connect. Try again, or type instead.'); else stat.textContent = 'There was a connection problem.'; }
          }).then(function (c) { conv = c; if (over) try { c.endSession(); } catch (e) {} });
        });
      }).catch(function (e) {
        fail(e && (e.name === 'NotAllowedError' || e.name === 'NotFoundError')
          ? 'Nour could not use your microphone. Allow it in your browser, or type instead.'
          : 'Could not start the call. Try again shortly, or type instead.');
      });
    }
    idle();
    return box;
  }

  // ---------------------------------------------------------------- CV
  var CV_MAX = 4 * 1024 * 1024;

  function cvPanel(said) {
    var d = el('details', 'fit-cv');
    d.appendChild(el('summary', null, data.has_cv ? 'Your CV is shared' : 'Upload your CV (optional)'));
    var msg = el('div'); msg.setAttribute('aria-live', 'polite');
    function redraw(note) { var next = cvPanel(note); next.open = true; d.replaceWith(next); }
    function done(r, note) { msg.textContent = ''; if (!r.ok) return oops(r, msg); data.has_cv = r.data.has_cv; redraw(note); }
    if (said) msg.appendChild(el('p', 'fit-ok', said));
    d.appendChild(el('p', 'small muted', data.has_cv
      ? 'Nour uses it to ask better questions. The fit interviewer sees it only if you choose a CV interview.'
      : 'PDF or Word, up to 4 MB. We keep the text, not the file, and take out your contact details.'));

    var label = el('label', 'fit-check'); var cb = el('input'); cb.type = 'checkbox';
    add(label, cb, el('span', 'small', 'I agree that Mada keeps the text of my CV and that Nour and the fit interviewer may read it, processed by our AI providers. I can remove it at any time.'));
    var file = el('input'); file.type = 'file'; file.hidden = true; file.setAttribute('aria-label', 'CV file');
    file.accept = '.pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    function agreed() { if (cb.checked) return true; msg.textContent = ''; msg.appendChild(el('p', 'fit-error', 'Tick the box first to share your CV.')); cb.focus(); return false; }
    var upload = btn(data.has_cv ? 'Upload a newer CV' : 'Upload your CV', 'btn btn-primary btn-sm', function () { if (agreed()) file.click(); });
    file.addEventListener('change', function () {
      var f = file.files && file.files[0];
      file.value = '';
      if (!f || !agreed()) return;
      msg.textContent = '';
      if (f.size > CV_MAX) return msg.appendChild(el('p', 'fit-error', 'That file is larger than 4 MB. Save a smaller copy and upload it again.'));
      var reader = new FileReader();
      reader.onerror = function () { msg.textContent = ''; msg.appendChild(el('p', 'fit-error', 'We could not open that file. Try again.')); };
      reader.onload = function () {
        upload.disabled = true; upload.textContent = 'Reading your CV…';
        api({ action: 'cv_upload', file: String(reader.result).split(',')[1] || '', consent: true }, 90000).then(function (r) {
          upload.disabled = false; upload.textContent = data.has_cv ? 'Upload a newer CV' : 'Upload your CV';
          done(r, 'Uploaded. Nour will use it from your next message.');
        });
      };
      reader.readAsDataURL(f);
    });
    var row = el('div', 'fit-actions'); add(row, upload, file);
    if (data.has_cv) row.appendChild(btn('Remove my CV', 'btn btn-ghost btn-sm', function () { api({ action: 'cv_remove' }).then(function (r) { done(r, 'Removed.'); }); }));
    else row.appendChild(btn('Use the CV from my AI CV Review', 'fit-textbtn', function () { if (agreed()) api({ action: 'cv_import', consent: true }).then(function (r) { done(r, 'Added from your CV review.'); }); }));
    add(d, label, row, msg);
    return d;
  }

  // ---------------------------------------------------------------- the answer: review, edit, approve
  function editor(story, versions) {
    var src = story.draft || story.content;
    var box = el('div', 'fit-editor');
    if (story.draft && story.content) box.appendChild(el('p', 'fit-note', 'This is a newer draft. Your approved version stays in place until you approve this one.'));
    var fields = {};
    function field(key, label, value, rows, help) {
      var w = el('label', 'fit-field');
      var head = el('span', 'fit-row'); add(head, el('strong', null, label)); var count = el('span', 'small muted'); head.appendChild(count);
      var input = rows ? el('textarea') : el('input');
      if (rows) input.rows = rows; else input.type = 'text';
      input.value = value || '';
      function words() {
        if (!/^answer_/.test(key)) return;
        var n = (input.value.match(/\S+/g) || []).length;
        count.textContent = n + ' words, about ' + Math.round(n / 140 * 60) + ' seconds spoken';
      }
      input.addEventListener('input', words); words();
      add(w, head, help ? el('span', 'small muted', help) : null, input);
      fields[key] = input;
      return w;
    }
    add(box, field('title', 'Title', src.title, 0), field('answer_30s', '30-second answer', src.answer_30s, 4), field('answer_90s', '90-second answer', src.answer_90s, 9));
    if (src.answer_3min !== null && src.answer_3min !== undefined) box.appendChild(field('answer_3min', '3-minute answer', src.answer_3min, 12));
    box.appendChild(field('master_story', 'Master story (everything, in order)', src.master_story, 12));
    var structure = (src.structure || []).map(function (s, i) { return { heading: s.heading, input: field('structure' + i, s.heading, s.text, 3) }; });
    if (structure.length) { var sd = el('details', 'fit-sub'); sd.appendChild(el('summary', null, 'Structured answer')); structure.forEach(function (s) { sd.appendChild(s.input); }); box.appendChild(sd); }
    box.appendChild(field('talking_points', 'Talking points (one per line)', (src.talking_points || []).join('\n'), 5));
    var fus = (src.follow_ups || []).map(function (f, i) { return { q: f.question, input: field('fu' + i, f.question, f.answer || '', 3, f.answer ? null : 'Nour has nothing from you on this yet. Think about it before your interview.') }; });
    if (fus.length) { var fd = el('details', 'fit-sub'); fd.appendChild(el('summary', null, 'Likely follow-ups')); fus.forEach(function (f) { fd.appendChild(f.input); }); box.appendChild(fd); }
    if (src.other_uses && src.other_uses.length) {
      var u = el('div', 'fit-note'); u.appendChild(el('strong', null, 'This experience can also answer'));
      var ul = el('ul');
      src.other_uses.forEach(function (x) { var q = data.questions.filter(function (y) { return y.id === x.question_id; })[0]; if (q) ul.appendChild(el('li', null, q.label + ': ' + x.how)); });
      u.appendChild(ul); box.appendChild(u);
    }
    if (src.gaps && src.gaps.length) {
      var g = el('div', 'fit-note is-gap'); g.appendChild(el('strong', null, 'Still missing'));
      var gl = el('ul'); src.gaps.forEach(function (x) { gl.appendChild(el('li', null, x)); });
      add(g, gl, btn('Fill these with Nour', 'btn btn-ghost btn-sm', function () { showStory(story, versions, 'chat'); }));
      box.appendChild(g);
    }

    function content() {
      return {
        title: fields.title.value.trim() || story.question, experience_label: src.experience_label || story.experience || '', competencies: src.competencies || story.competencies,
        master_story: fields.master_story.value, answer_30s: fields.answer_30s.value, answer_90s: fields.answer_90s.value,
        answer_3min: fields.answer_3min ? fields.answer_3min.value : null,
        structure: structure.map(function (s, i) { return { heading: s.heading, text: fields['structure' + i].value }; }),
        talking_points: fields.talking_points.value.split('\n').map(function (x) { return x.trim(); }).filter(Boolean).slice(0, 10),
        follow_ups: fus.map(function (f, i) { return { question: f.q, answer: fields['fu' + i].value.trim() || null }; }),
        other_uses: src.other_uses || [], gaps: src.gaps || []
      };
    }
    var msg = el('div');
    function save(approve, b) {
      b.disabled = true; msg.textContent = '';
      api({ action: 'save', id: story.id, content: content(), approve: approve }).then(function (r) {
        b.disabled = false;
        if (!r.ok) return oops(r, msg);
        showStory(r.data.story, r.data.versions, 'answer', approve ? 'Approved. This story is ready for practice.' : 'Saved.');
        window.scrollTo(0, Math.max(0, C.app.getBoundingClientRect().top + window.scrollY - 90));
      });
    }
    var acts = el('div', 'fit-actions fit-sticky');
    add(acts, btn('Approve and save', 'btn btn-primary', function (b) { save(true, b); }), btn('Save draft', 'btn btn-ghost', function (b) { save(false, b); }),
      btn('Rewrite from our conversation', 'btn btn-ghost', function (b) { if (window.confirm('Write a new draft? Your unsaved edits on this screen will be replaced.')) draft(story, versions, b, msg); }),
      FIT && story.approved ? link('Practise in a fit interview', FIT + '?mode=story&story=' + encodeURIComponent(story.id), 'btn btn-ghost') : null);
    add(box, msg, acts);
    if (versions && versions.length) {
      var vd = el('details', 'fit-sub'); vd.appendChild(el('summary', null, 'Version history (' + versions.length + ')'));
      versions.forEach(function (v) {
        var row = el('div', 'fit-row fit-version');
        add(row, el('span', null, 'Version ' + v.version + ' · ' + (v.source === 'approved' ? 'Approved' : 'Saved') + ' ' + F.fmtDate(v.created_at)),
          btn('Load into editor', 'fit-textbtn', function () {
            var copy = {}; for (var k in story) copy[k] = story[k];
            copy.draft = v.content;
            showStory(copy, versions, 'answer', 'Version ' + v.version + ' loaded. Approve or save it to keep it.');
          }));
        vd.appendChild(row);
      });
      box.appendChild(vd);
    }
    box.appendChild(el('p', 'muted small', 'Speak it, do not recite it. A Mada coach can help you test it: '));
    box.lastChild.appendChild(link('book a session', EXPERT, 'fit-textlink'));
    return box;
  }

  // ---------------------------------------------------------------- progress
  function progressView() {
    var p = data.progress, box = el('div');
    var stats = el('div', 'fit-stats');
    [[p.stories, 'stories'], [data.coverage.covered + ' / ' + data.coverage.total, 'core competencies covered'], [p.interviews, 'fit interviews'],
      [p.latest === null ? '–' : p.latest, 'latest score'], [p.average === null ? '–' : p.average, 'average score']].forEach(function (x) {
      var s = el('div', 'card fit-stat'); add(s, el('b', null, String(x[0])), el('span', 'muted small', x[1])); stats.appendChild(s);
    });
    box.appendChild(stats);
    if (p.next) {
      var n = el('div', 'card fit-next');
      add(n, el('strong', null, 'Next: ' + p.next.label));
      var row = el('div', 'fit-actions');
      if (p.next.kind === 'story' && p.next.question_id) row.appendChild(btn('Craft it with Nour', 'btn btn-primary btn-sm', function (b) { start(p.next.question_id, null, b); }));
      else if (p.next.kind === 'story') row.appendChild(btn('Choose a question', 'btn btn-primary btn-sm', function () { tab = 'guides'; home(); }));
      else if (FIT) row.appendChild(link('Practise in a fit interview', FIT + (p.next.competency ? '?mode=competency&competency=' + encodeURIComponent(p.next.competency) : p.next.question_id ? '?mode=quick&q=' + encodeURIComponent(p.next.question_id) : ''), 'btn btn-primary btn-sm'));
      n.appendChild(row);
      box.appendChild(n);
    }
    if (!p.interviews) { box.appendChild(el('p', 'muted', 'Scores and trends appear here after your first fit interview report.')); return box; }
    if (p.most_improved) box.appendChild(el('p', 'fit-ok', 'Most improved: ' + p.most_improved));
    if (p.competencies.length) {
      var table = el('table', 'fit-table');
      var tr = el('tr'); ['Competency', 'First', 'Latest', 'Change', 'Times tested'].forEach(function (h) { var th = el('th', null, h); th.scope = 'col'; tr.appendChild(th); });
      var head = el('thead'); head.appendChild(tr); table.appendChild(head);
      var body = el('tbody');
      p.competencies.forEach(function (c) {
        var row = el('tr');
        [c.label, c.first, c.latest, c.times > 1 ? (c.change > 0 ? '+' : '') + c.change : '–', c.times].forEach(function (v) { row.appendChild(el('td', null, v === null ? '–' : String(v))); });
        body.appendChild(row);
      });
      table.appendChild(body);
      var wrap = el('div', 'fit-scroll'); wrap.appendChild(table); box.appendChild(wrap);
      box.appendChild(el('p', 'muted small', 'Scores from different questions are not like for like. Read the trend, not single points.'));
    }
    if (p.recurring.length) {
      var rc = el('div', 'card'); rc.appendChild(el('strong', null, 'Recurring things to work on'));
      var ul = el('ul'); p.recurring.forEach(function (x) { ul.appendChild(el('li', null, x)); }); rc.appendChild(ul); box.appendChild(rc);
    }
    var hist = el('div', 'card'); hist.appendChild(el('strong', null, 'Interview history'));
    p.history.forEach(function (h) {
      var row = el('div', 'fit-row fit-version');
      add(row, el('span', null, F.fmtDate(h.at) + ' · ' + h.mode_label + ' · ' + (h.overall === null ? 'not scored' : h.overall + ' / 100')),
        link('Open report', '../report/?id=' + encodeURIComponent(h.report_id), 'fit-textlink'));
      hist.appendChild(row);
    });
    box.appendChild(hist);
    return box;
  }

  // ---------------------------------------------------------------- start
  F.mount(app, {
    signInText: 'Your stories are private to your account. Enter your email and we will send you a one-time code.',
    start: function (client) {
      C = client;
      var p = new URLSearchParams(location.search);
      load(function () {
        if (p.get('story')) return open(p.get('story'));
        if (p.get('q')) return start(p.get('q'), p.get('report'));
        if (p.get('guide')) return guide(p.get('guide'));
        if (p.get('tab')) tab = p.get('tab');
        home();
      });
    }
  });
})();
