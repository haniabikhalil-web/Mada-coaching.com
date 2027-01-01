// Shared by the two fit interview preparation pages (Craft Your Stories with Nour, and the Fit Interview): DOM helpers,
// the one-time-code sign-in and calls to Mada's functions. Every string from a server is written with textContent.
(function () {
  // The database is in Frankfurt. Without this, someone in the Gulf gets a server in Mumbai and every read crosses the world twice.
  function near(p) { return p.indexOf('/functions/') === 0 ? p + '?forceFunctionRegion=eu-central-1' : p; }
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = text;
    return n;
  }
  function add(parent) {
    for (var i = 1; i < arguments.length; i++) if (arguments[i]) parent.appendChild(arguments[i]);
    return parent;
  }
  function btn(label, cls, onClick) {
    var b = el('button', cls || 'btn btn-primary btn-sm', label); b.type = 'button';
    if (onClick) b.addEventListener('click', function () { onClick(b); });
    return b;
  }
  function link(label, href, cls) { var a = el('a', cls || 'btn btn-ghost btn-sm', label); a.href = href; return a; }
  function fmtDate(iso) { var d = new Date(iso); return isNaN(d) ? '' : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }); }

  // mount(app, { title, lede, start(client) }) signs the candidate in and hands the page a client.
  function mount(app, o) {
    var API = app.getAttribute('data-api') || '', KEY = app.getAttribute('data-key') || '';
    var S = window.MadaSession;
    var client = { app: app, email: '', token: null };

    function clear() { while (app.firstChild) app.removeChild(app.firstChild); }
    function say(msg) { clear(); app.appendChild(el('p', 'muted', msg)); }
    function loader(title, text) {
      clear();
      var box = el('div', 'mada-loader'); box.setAttribute('role', 'status');
      var ring = el('div', 'mada-loader-ring'); ring.setAttribute('aria-hidden', 'true');
      add(box, ring, el('h2', null, title), text ? el('p', null, text) : null);
      app.appendChild(box);
    }
    function failed(text, retry) {
      clear();
      var box = el('div', 'mada-loader'); box.setAttribute('role', 'alert');
      add(box, el('h2', null, 'That did not work'), el('p', null, text), btn('Try again', 'btn btn-primary', retry));
      app.appendChild(box);
    }
    function post(path, body, bearer, timeoutMs) {
      var h = { 'content-type': 'application/json', apikey: KEY };
      if (bearer) h.authorization = 'Bearer ' + bearer;
      var ctl = timeoutMs && window.AbortController ? new AbortController() : null;
      var t = ctl ? setTimeout(function () { ctl.abort(); }, timeoutMs) : null;
      var done = function () { if (t) clearTimeout(t); };
      return fetch(API.replace(/\/+$/, '') + near(path), { method: 'POST', headers: h, body: JSON.stringify(body), signal: ctl ? ctl.signal : undefined })
        .then(function (r) { done(); return r; }, function (e) { done(); throw e; });
    }

    // Resolves { ok, status, data, code, message }. A 401 gets one quiet refresh, then the sign-in form.
    function call(fn, body, timeoutMs, retried) {
      return post('/functions/v1/' + fn, body, client.token, timeoutMs || 30000).then(function (r) {
        if (r.status === 401) {
          if (retried) return signOut('Your session expired. Sign in again.');
          return (S ? S.refresh(API, KEY) : Promise.resolve(null)).then(function (s) {
            if (!s) return signOut('Your session expired. Sign in again.');
            client.token = s.token;
            return call(fn, body, timeoutMs, true);
          });
        }
        return r.json().catch(function () { return {}; }).then(function (j) {
          var e = j && j.error;
          return { ok: r.ok, status: r.status, data: j, code: e && e.code, message: e && e.message };
        });
      }, function () { return { ok: false, status: 0, data: {}, code: 'network', message: 'Could not reach the service. Check your connection and try again.' }; });
    }
    // For a call that ended in sign-out: the page is already showing the sign-in form, so nothing more should happen.
    function signOut(msg) { if (S) S.clear(); client.token = null; signIn(msg); return new Promise(function () {}); }

    function signIn(msg) {
      clear();
      var form = el('form', 'rp-form card');
      add(form, el('h3', null, 'Sign in to My Mada'), el('p', 'muted', msg || o.signInText));
      var input = el('input'); input.type = 'email'; input.required = true; input.autocomplete = 'email'; input.placeholder = 'you@example.com';
      input.setAttribute('aria-label', 'Email address');
      var b = el('button', 'btn btn-primary', 'Email me a code'); b.type = 'submit';
      add(form, input, b, el('p', 'small muted', 'New here? This creates your account. You must be 18 or over.'));
      form.addEventListener('submit', function (e) {
        e.preventDefault(); b.disabled = true; client.email = input.value.trim();
        post('/auth/v1/otp', { email: client.email, create_user: true }).then(function (r) {
          if (r.status === 429) return signIn('Please wait a minute before asking for another code, then try again.');
          if (!r.ok) return signIn('Could not send a code. Check the email address and try again.');
          codeForm();
        }, function () { signIn('Could not reach the sign-in service. Try again.'); });
      });
      app.appendChild(form);
    }
    function codeForm() {
      clear();
      var form = el('form', 'rp-form card');
      add(form, el('h3', null, 'Enter your code'), el('p', 'muted', 'We emailed a code to ' + client.email + '.'));
      var input = el('input'); input.type = 'text'; input.inputMode = 'numeric'; input.required = true; input.autocomplete = 'one-time-code';
      input.setAttribute('aria-label', 'One-time code');
      var b = el('button', 'btn btn-primary', 'Continue'); b.type = 'submit';
      add(form, input, b);
      form.addEventListener('submit', function (e) {
        e.preventDefault(); b.disabled = true;
        post('/auth/v1/verify', { type: 'email', email: client.email, token: input.value.trim() }).then(function (r) {
          return r.ok ? r.json() : Promise.reject();
        }).then(function (j) { client.token = j.access_token; if (S) S.save(client.token, client.email, j.refresh_token, j.expires_in); o.start(client); },
          function () { signIn('That code did not work. Request a new one.'); });
      });
      app.appendChild(form);
    }

    client.clear = clear; client.say = say; client.loader = loader; client.failed = failed; client.post = post; client.call = call;
    client.signOut = function () { signOut(); };

    if (!(API.indexOf('https://') === 0 && KEY)) { say('This is not available yet.'); return; }
    (S ? S.restore(API, KEY) : Promise.resolve(null)).then(function (saved) {
      if (saved) { client.token = saved.token; client.email = saved.email; o.start(client); } else signIn();
    });
  }

  window.MadaFit = { el: el, add: add, btn: btn, link: link, fmtDate: fmtDate, mount: mount };
})();
