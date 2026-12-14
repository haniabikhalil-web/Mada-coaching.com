// Case library: cards and filters, in-call exhibits and the post-interview model solution.
// Every string is written with textContent. Illustrations are Mada's own line drawings.
(function () {
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = text;
    return n;
  }
  var NS = 'http://www.w3.org/2000/svg';
  function svg(tag, attrs, text) {
    var n = document.createElementNS(NS, tag);
    Object.keys(attrs || {}).forEach(function (k) { n.setAttribute(k, attrs[k]); });
    if (text !== undefined) n.textContent = text;
    return n;
  }

  // ---- illustrations: one simple drawing and one tint per case
  var ART = {
    collectible: ['#F3E8FF', ['M20 24h24v22H20z', 'M24 24v-6h16v6', 'M28 32v2M36 32v2', 'M28 40c2 2 6 2 8 0']],
    pet: ['#FFEFD9', ['M32 34c-7 0-11 8-8 12s5 1 8 1 5 3 8-1-1-12-8-12z', 'M20 30a3 4 0 1 0 .1 0M28 20a3 4 0 1 0 .1 0M36 20a3 4 0 1 0 .1 0M44 30a3 4 0 1 0 .1 0']],
    leaf: ['#E3F6E8', ['M18 46C18 26 30 18 48 18c0 20-10 30-30 28z', 'M18 46l20-18']],
    bowl: ['#FFE6E1', ['M14 32h36c0 10-8 16-18 16s-18-6-18-16z', 'M24 26c-3-4 3-6 0-10M32 26c-3-4 3-6 0-10M40 26c-3-4 3-6 0-10']],
    gear: ['#E4E9F2', ['M32 22a10 10 0 1 0 .1 0', 'M32 14v8M32 42v8M14 32h8M42 32h8M19 19l6 6M39 39l6 6M45 19l-6 6M25 39l-6 6']],
    bottle: ['#DFF3FA', ['M27 14h10v8l4 6v20a3 3 0 0 1-3 3H26a3 3 0 0 1-3-3V28l4-6z', 'M23 34h18']],
    school: ['#FFF4CC', ['M12 28l20-12 20 12', 'M18 28v20h28V28', 'M28 48V36h8v12']],
    chat: ['#E6E9FF', ['M14 18h30v20H26l-8 8v-8h-4z', 'M22 28h.1M29 28h.1M36 28h.1', 'M44 28h6v18h-4v6l-6-6h-8']],
    people: ['#FDE7F1', ['M24 22a6 6 0 1 0 .1 0M42 24a5 5 0 1 0 .1 0', 'M12 48c0-10 6-14 12-14s12 4 12 14', 'M38 36c8-1 14 3 14 12']],
    parachute: ['#E0F2FF', ['M12 30c0-10 9-16 20-16s20 6 20 16z', 'M12 30l18 18M52 30L34 48M32 30v18', 'M29 48h6v6h-6z']],
    crates: ['#F5E9DA', ['M14 34h16v16H14zM34 34h16v16H34zM24 16h16v16H24z', 'M14 34l16 16M34 34l16 16M24 16l16 16']],
    hand: ['#E2F5F3', ['M24 50V34l-6-8c-2-3 2-5 4-3l4 5V16c0-3 5-3 5 0v12-15c0-3 5-3 5 0v15-12c0-3 5-3 5 0v14-8c0-3 5-3 5 0v18c0 6-4 10-10 10z']],
    ticket: ['#FFF0DB', ['M14 22h36v7a4 4 0 0 0 0 8v7H14v-7a4 4 0 0 0 0-8z', 'M38 24v3M38 32v3M38 39v3']],
    globe: ['#E1F1FF', ['M32 14a18 18 0 1 0 .1 0', 'M14 32h36', 'M32 14c-12 10-12 26 0 36M32 14c12 10 12 26 0 36']],
    building: ['#ECE9F7', ['M18 50V16h18v34', 'M36 28h10v22', 'M12 50h40', 'M24 23h6M24 31h6M24 39h6M41 35h.1M41 42h.1']],
    train: ['#E3EEF9', ['M20 16h24a4 4 0 0 1 4 4v20a4 4 0 0 1-4 4H20a4 4 0 0 1-4-4V20a4 4 0 0 1 4-4z', 'M16 30h32', 'M23 37h.1M41 37h.1', 'M22 44l-5 8M42 44l5 8']],
    plane: ['#E6F4FF', ['M32 12c2 0 3 3 3 6v8l17 11v4l-17-6v10l5 4v3l-8-2-8 2v-3l5-4V35l-17 6v-4l17-11v-8c0-3 1-6 3-6z']],
    car: ['#FFE9E3', ['M12 40v-8l6-2 6-10h16l8 10 4 2v8z', 'M22 30h22M32 20v10', 'M21 40a4 4 0 1 0 .1 0M43 40a4 4 0 1 0 .1 0']],
    chip: ['#EAE7FF', ['M20 20h24v24H20z', 'M27 27h10v10H27z', 'M26 20v-7M32 20v-7M38 20v-7M26 51v-7M32 51v-7M38 51v-7M20 26h-7M20 32h-7M20 38h-7M51 26h-7M51 32h-7M51 38h-7']],
    bolt: ['#FFF6CF', ['M36 12L18 36h11l-3 16 20-26H34z']],
    health: ['#E2F7EE', ['M32 14a18 18 0 1 0 .1 0', 'M28 23h8v5h5v8h-5v5h-8v-5h-5v-8h5z']],
    coffee: ['#F4E8DE', ['M16 28h26v12a10 10 0 0 1-10 10h-6a10 10 0 0 1-10-10z', 'M42 31h4a5 5 0 0 1 0 10h-4', 'M24 22c-3-4 3-6 0-10M33 22c-3-4 3-6 0-10']]
  };
  function art(kind) {
    var a = ART[kind] || ART.gear;
    var box = el('span', 'lib-art'); box.style.background = a[0]; box.setAttribute('aria-hidden', 'true');
    var s = svg('svg', { viewBox: '0 0 64 64', width: '64', height: '64', fill: 'none', stroke: '#0F1F4B', 'stroke-width': '2.2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
    a[1].forEach(function (d) { s.appendChild(svg('path', { d: d })); });
    box.appendChild(s);
    return box;
  }

  // ---- the library: filters and cards
  var filters = { difficulty: '', industry: '', geography: '', type: '', skill: '', minutes: '', status: '' };
  function uniq(xs) { return xs.filter(function (x, i) { return xs.indexOf(x) === i; }).sort(); }
  function typeName(types, id) { for (var i = 0; i < types.length; i++) if (types[i].id === id) return types[i].name; return id; }

  function picker(data, types, chosen, onPick) {
    var wrap = el('div', 'lib');
    var practised = data.practised || [];
    var bar = el('div', 'lib-filters');
    var grid = el('div', 'lib-grid');
    var count = el('p', 'muted lib-count'); count.setAttribute('role', 'status');
    function select(key, label, options) {
      var l = el('label', 'lib-f');
      l.appendChild(el('span', null, label));
      var s = el('select');
      [['', 'All']].concat(options).forEach(function (o) { var op = el('option', null, o[1]); op.value = o[0]; s.appendChild(op); });
      s.value = filters[key];
      s.addEventListener('change', function () { filters[key] = s.value; draw(); });
      l.appendChild(s); bar.appendChild(l);
    }
    function same(x) { return [x, x]; }
    var all = data.cases || [];
    select('difficulty', 'Difficulty', ['Beginner', 'Intermediate', 'Advanced'].map(same));
    select('industry', 'Industry', uniq(all.map(function (c) { return c.industry; })).map(same));
    select('geography', 'Geography', uniq(all.map(function (c) { return c.geography; })).map(same));
    select('type', 'Case type', uniq(all.map(function (c) { return c.type; })).map(function (t) { return [t, typeName(types, t)]; }));
    select('skill', 'Skill to improve', uniq([].concat.apply([], all.map(function (c) { return c.skills; }))).map(same));
    select('minutes', 'Length', uniq(all.map(function (c) { return String(c.minutes); })).map(function (m) { return [m, 'About ' + m + ' min']; }));
    select('status', 'Status', [['new', 'Not practised yet'], ['done', 'Practised']]);

    function draw() {
      var at = grid.scrollTop;
      grid.textContent = '';
      var shown = all.filter(function (c) {
        var done = practised.indexOf(c.id) >= 0;
        return (!filters.difficulty || c.difficulty === filters.difficulty) && (!filters.industry || c.industry === filters.industry) &&
          (!filters.geography || c.geography === filters.geography) &&
          (!filters.type || c.type === filters.type) && (!filters.skill || c.skills.indexOf(filters.skill) >= 0) &&
          (!filters.minutes || String(c.minutes) === filters.minutes) && (!filters.status || (filters.status === 'done') === done);
      });
      count.textContent = shown.length + ' of ' + all.length + ' cases';
      shown.forEach(function (c) {
        var on = c.id === chosen;
        var b = el('button', 'lib-card' + (on ? ' is-on' : '')); b.type = 'button';
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
        var head = el('span', 'lib-head');
        head.appendChild(art(c.art));
        var t = el('span', 'lib-titles');
        t.appendChild(el('strong', null, c.title));
        t.appendChild(el('span', 'lib-sub', c.subtitle));
        head.appendChild(t); b.appendChild(head);
        b.appendChild(el('span', 'lib-desc', c.summary));
        b.appendChild(el('span', 'lib-meta', typeName(types, c.type) + ' · ' + c.difficulty + ' · ' + c.minutes + ' min'));
        b.appendChild(el('span', 'lib-meta', c.industry + ' · ' + c.geography));
        var tags = el('span', 'lib-tags');
        c.skills.forEach(function (s) { tags.appendChild(el('span', 'lib-tag', s)); });
        if (practised.indexOf(c.id) >= 0) tags.appendChild(el('span', 'lib-tag lib-done', 'Practised'));
        if (on) tags.appendChild(el('span', 'lib-tag lib-sel', 'Selected'));
        b.appendChild(tags);
        b.addEventListener('click', function () { chosen = c.id; onPick(c.id); draw(); });
        grid.appendChild(b);
      });
      grid.scrollTop = at;
    }
    draw();
    // The list scrolls on its own, so bring a case chosen earlier into view once it is on the page.
    requestAnimationFrame(function () {
      var on = grid.querySelector('.is-on');
      if (on) grid.scrollTop += on.getBoundingClientRect().top - grid.getBoundingClientRect().top - 3;
    });
    wrap.appendChild(bar); wrap.appendChild(count); wrap.appendChild(grid);
    if (data.disclaimer) wrap.appendChild(el('p', 'muted small', data.disclaimer));
    return wrap;
  }

  // ---- exhibits: a chart for series data, and always a table (readable on any screen and by screen readers)
  function fmt(v) { return typeof v === 'number' ? v.toLocaleString('en-US') : String(v); }
  function table(head, rows) {
    var scroll = el('div', 'ex-scroll');
    var t = el('table', 'ex-table');
    var tr = el('tr'); head.forEach(function (h) { var th = el('th', null, h); th.scope = 'col'; tr.appendChild(th); });
    var th0 = el('thead'); th0.appendChild(tr); t.appendChild(th0);
    var tb = el('tbody');
    rows.forEach(function (r) {
      var x = el('tr');
      r.forEach(function (v, i) { var c = el(i ? 'td' : 'th', null, fmt(v)); if (!i) c.scope = 'row'; x.appendChild(c); });
      tb.appendChild(x);
    });
    t.appendChild(tb); scroll.appendChild(t);
    return scroll;
  }
  var COLORS = ['#0F1F4B', '#3B5BDB', '#9DB0FF'];
  function bars(ex) {
    var W = 360, H = 200, top = 16, bottom = 26;
    var all = [].concat.apply([0], ex.series.map(function (s) { return s.values; }));
    var max = Math.max.apply(null, all), min = Math.min.apply(null, all);
    var span = (max - min) || 1;
    function y(v) { return top + (H - top - bottom) * (max - v) / span; }
    var s = svg('svg', { viewBox: '0 0 ' + W + ' ' + H, 'class': 'ex-chart', role: 'img', 'aria-label': ex.title });
    var group = W / ex.categories.length, bw = Math.min(30, group * 0.8 / ex.series.length);
    ex.categories.forEach(function (c, i) {
      var x0 = i * group + (group - bw * ex.series.length) / 2;
      ex.series.forEach(function (ser, k) {
        var v = ser.values[i], x = x0 + k * bw;
        s.appendChild(svg('rect', { x: x, y: Math.min(y(v), y(0)), width: bw - 2, height: Math.max(1, Math.abs(y(v) - y(0))), rx: 2, fill: COLORS[k % COLORS.length] }));
      });
      s.appendChild(svg('text', { x: i * group + group / 2, y: H - 8, 'text-anchor': 'middle', 'font-size': '10', fill: '#0F1F4B' }, c.length > 16 ? c.slice(0, 15) + '…' : c));
    });
    s.appendChild(svg('line', { x1: 0, x2: W, y1: y(0), y2: y(0), stroke: '#0F1F4B', 'stroke-width': 1 }));
    return s;
  }
  function exhibit(ex) {
    var box = el('figure', 'ex card');
    var cap = el('figcaption');
    cap.appendChild(el('strong', null, 'Exhibit ' + ex.n + ': ' + ex.title));
    cap.appendChild(el('span', 'ex-unit', ex.unit));
    box.appendChild(cap);
    if (ex.kind === 'bar') {
      box.appendChild(bars(ex));
      if (ex.series.length > 1) {
        var key = el('p', 'ex-key');
        ex.series.forEach(function (s, k) { var i = el('span', null, s.name); i.style.setProperty('--k', COLORS[k % COLORS.length]); key.appendChild(i); });
        box.appendChild(key);
      }
      box.appendChild(table([''].concat(ex.series.map(function (s) { return s.name; })), ex.categories.map(function (c, i) { return [c].concat(ex.series.map(function (s) { return s.values[i]; })); })));
    } else box.appendChild(table(ex.columns, ex.rows));
    if (ex.note) box.appendChild(el('p', 'muted small', ex.note));
    return box;
  }

  // ---- after the interview: the model solution, next cases and lessons
  function debrief(d) {
    var box = el('div', 'card lib-debrief');
    box.appendChild(el('span', 'tag', 'Case solution'));
    box.appendChild(el('h3', null, d.title));
    box.appendChild(el('p', null, d.insight));
    function fold(title, fill) {
      var det = el('details', 'lib-fold');
      det.appendChild(el('summary', null, title));
      fill(det);
      box.appendChild(det);
    }
    function ul(parent, items) { var u = el('ul'); items.forEach(function (t) { u.appendChild(el('li', null, t)); }); parent.appendChild(u); }
    fold('Model solution', function (f) {
      f.appendChild(el('h4', null, 'A good structure')); ul(f, d.structure);
      f.appendChild(el('h4', null, 'The working')); ul(f, d.working.map(function (w) { return w.step + ': ' + w.working; }));
      f.appendChild(el('h4', null, 'The twist')); f.appendChild(el('p', null, d.twist.say)); f.appendChild(el('p', null, d.twist.answer));
    });
    fold('Charts', function (f) { d.exhibits.forEach(function (x) { f.appendChild(exhibit(x)); }); });
    fold('Recommendation', function (f) {
      f.appendChild(el('p', null, d.recommendation));
      f.appendChild(el('h4', null, 'A strong way to say it')); f.appendChild(el('p', 'lib-quote', d.model_close));
      f.appendChild(el('h4', null, 'Also defensible')); ul(f, d.alternatives);
    });
    fold('What to check yourself against', function (f) {
      f.appendChild(el('h4', null, 'Questions worth asking')); ul(f, d.questions_worth_asking);
      f.appendChild(el('h4', null, 'Ideas to have raised')); ul(f, d.ideas);
      f.appendChild(el('h4', null, 'Other valid structures')); ul(f, d.other_structures);
      f.appendChild(el('h4', null, 'Common mistakes')); ul(f, d.common_mistakes);
    });
    function links(title, items, href, text) {
      if (!items.length) return;
      box.appendChild(el('h4', null, title));
      var u = el('ul');
      items.forEach(function (it) { var li = el('li'); var a = el('a', null, text(it)); a.href = href(it); li.appendChild(a); u.appendChild(li); });
      box.appendChild(u);
    }
    links('Lessons for this case', d.lessons, function (l) { return '/ai/learn/?lesson=' + encodeURIComponent(l.key); }, function (l) { return l.title; });
    links('Practise next', d.next, function (c) { return '/ai/case-practice/start/?case=' + encodeURIComponent(c.id); }, function (c) { return c.title; });
    var row = el('p', 'lib-row');
    if (d.lessons.length) { var n = el('a', 'btn btn-outline btn-sm', 'Talk it through with Nour'); n.href = '/ai/learn/?lesson=' + encodeURIComponent(d.lessons[0].key) + '&coach=nour'; row.appendChild(n); }
    var x = el('a', 'btn btn-ghost btn-sm', 'Work with a Mada Expert'); x.href = '/expert/'; row.appendChild(x);
    box.appendChild(row);
    box.appendChild(el('p', 'muted small', d.disclaimer));
    return box;
  }

  // Exhibit numbers the interviewer just named ("Exhibit 1", "exhibit two").
  function mentioned(text) {
    var words = { one: 1, two: 2, three: 3 }, out = [], re = /exhibit\s+(number\s+)?(\d|one|two|three)\b/gi, m;
    while ((m = re.exec(String(text)))) out.push(words[m[2].toLowerCase()] || Number(m[2]));
    return out;
  }

  window.MadaLibrary = { picker: picker, exhibit: exhibit, debrief: debrief, mentioned: mentioned, art: art };
})();
