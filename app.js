/* SEND IT! No build step. The board lives in Supabase (see supabase/schema.sql); this file only
   talks to the functions there. The browser keeps the private keys a neighbor is handed:
   the token for each project they are in on, and the key for each project they floated. */
(function () {
  'use strict';

  var KEY = 'sendit.v2';
  var SB = window.SENDIT;
  var app = document.getElementById('app');
  var dlg = document.getElementById('dlg');
  var roleBtn = document.getElementById('role');

  var state = { backed: {}, keys: [], briefs: {}, me: {}, session: null, lang: '' };
  try { Object.assign(state, JSON.parse(localStorage.getItem(KEY)) || {}); } catch (e) { /* start fresh */ }
  function commit() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* private mode: keep going in memory */ } }

  // ---- Languages ----
  // The site is drawn in English, then whatever is on the page is translated in place (see i18n.js).
  // Project names and descriptions are not in the dictionary, so they stay as their neighbors wrote them.
  var I18N = window.SENDIT_I18N;
  var lang = I18N[state.lang] || state.lang === 'en' ? state.lang : (function () {
    var n = (navigator.language || 'en').toLowerCase();
    return n.indexOf('zh') === 0 ? 'zh' : n.indexOf('es') === 0 ? 'es' : 'en';
  })();
  var english = new WeakMap(); // each text node's original English, so switching languages never compounds
  function say(text) {
    var d = I18N[lang];
    if (!d) return text;
    var m = text.match(/^(\s*)([\s\S]*?)(\s*)$/), key = m[2].replace(/\s+/g, ' ');
    if (!key) return text;
    if (d.exact[key] != null) return m[1] + d.exact[key] + m[3];
    for (var i = 0; i < d.patterns.length; i++) if (d.patterns[i][0].test(key)) return m[1] + key.replace(d.patterns[i][0], d.patterns[i][1]) + m[3];
    return text;
  }
  function translate(rootNode) {
    if (rootNode.nodeType === 3) return node(rootNode);
    if (rootNode.nodeType !== 1) return;
    var w = document.createTreeWalker(rootNode, NodeFilter.SHOW_TEXT), n, list = [];
    while ((n = w.nextNode())) list.push(n);
    list.forEach(node);
    [rootNode].concat([].slice.call(rootNode.querySelectorAll('[placeholder],[aria-label]'))).forEach(function (el) {
      ['placeholder', 'aria-label'].forEach(function (a) {
        if (!el.hasAttribute || !el.hasAttribute(a)) return;
        var en = el.getAttribute('data-en-' + a) || el.getAttribute(a);
        el.setAttribute('data-en-' + a, en);
        el.setAttribute(a, say(en));
      });
    });
  }
  function node(n) {
    var el = n.parentElement;
    // Leave alone: code, what people typed, and the privacy and terms text (English only for now).
    if (!el || el.closest('script,style,svg,textarea,.lang,[data-keep]')) return;
    if (el.closest('.legal') && !el.closest('.lang-note,h1')) return;
    if (!english.has(n)) english.set(n, n.nodeValue);
    var out = say(english.get(n));
    if (n.nodeValue !== out) n.nodeValue = out;
  }
  function setLang(next) {
    lang = next; state.lang = next; commit();
    document.documentElement.lang = next === 'zh' ? 'zh-Hant' : next;
    [].forEach.call(document.querySelectorAll('.lang button'), function (b) { b.setAttribute('aria-pressed', String(b.dataset.lang === next)); });
  }
  new MutationObserver(function (changes) {
    changes.forEach(function (c) { [].forEach.call(c.addedNodes, translate); });
  }).observe(document.body, { childList: true, subtree: true });
  document.addEventListener('click', function (e) {
    var b = e.target.closest('.lang button');
    if (!b) return;
    setLang(b.dataset.lang);
    render();                    // dates and anything drawn fresh
    translate(document.body);    // the header, menu and footer, which are never redrawn
  });

  // ---- The server ----
  function token() { return state.session ? state.session.access_token : SB.key; }
  function call(fn, args) {
    return fetch(SB.url + '/rest/v1/rpc/' + fn, {
      method: 'POST', headers: { apikey: SB.key, Authorization: 'Bearer ' + token(), 'content-type': 'application/json' },
      body: JSON.stringify(args || {}),
    }).then(function (r) {
      return r.json().then(function (d) {
        if (!r.ok) throw new Error((d && d.message) || 'Something went wrong. Try again.');
        return d;
      });
    });
  }
  function auth(path, body) {
    return fetch(SB.url + '/auth/v1/' + path, { method: 'POST', headers: { apikey: SB.key, 'content-type': 'application/json' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json().then(function (d) { if (!r.ok) throw new Error(d.msg || d.error_description || d.message || 'That did not work.'); return d; }); });
  }
  function keepSession(d) { state.session = { access_token: d.access_token, refresh_token: d.refresh_token, at: Date.now() + (d.expires_in - 60) * 1000 }; commit(); }
  function freshSession() {
    if (!state.session || Date.now() < state.session.at) return Promise.resolve();
    return auth('token?grant_type=refresh_token', { refresh_token: state.session.refresh_token }).then(keepSession, function () { state.session = null; commit(); });
  }

  // What the server last told us. render() only ever reads these.
  var board = null, own = [], desk = null, offline = false;
  function load() {
    return freshSession().then(function () {
      return Promise.all([
        call('board').then(function (d) { offline = false; return d; }, function () { offline = true; return window.SEED.map(function (p) { return Object.assign({ count: 0 }, p); }); }),
        state.keys.length ? call('mine', { keys: state.keys }).catch(function () { return own; }) : [],
        state.session ? call('steward_desk').catch(function () { state.session = null; commit(); return null; }) : null,
      ]);
    }).then(function (r) { board = r[0]; own = r[1]; desk = r[2]; });
  }
  function reload() { return load().then(render); }
  function steward() { return !!desk; }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function initials(name) {
    return String(name || '?').trim().split(/\s+/).slice(0, 2).map(function (w) { return w[0]; }).join('').toUpperCase();
  }

  function iso(d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function today() { return iso(new Date()); }
  function plus(n) { return iso(new Date(Date.now() + n * 864e5)); }
  function day(s) {
    var p = String(s).slice(0, 10).split('-');
    return new Date(+p[0], p[1] - 1, +p[2]).toLocaleDateString(I18N.locale[lang] || 'en-US', { month: 'short', day: 'numeric' });
  }

  // ---- Projects ----
  function all() {
    var seen = {}, list = [];
    function add(p) {
      if (seen[p.id] || p.passed) return;
      seen[p.id] = true;
      // All or nothing: it is "sent" the moment it reaches its number. With-whoever-signs-up: it stays open until its date.
      var over = !!p.until && p.until < today(), any = p.mode === 'any', has = made(p);
      var status = p.pending ? 'pending' : p.live && has ? 'live' : any ? (!over ? 'building' : has ? 'sent' : 'missed') : has ? 'sent' : over ? 'missed' : 'building';
      list.push(Object.assign({}, p, { status: status, mineBacked: !!state.backed[p.id] }));
    }
    // The steward's and the floater's copies carry more (who is in, how to reach them), so they go first.
    (desk || []).forEach(function (p) { add(Object.assign({}, p, { pending: p.status === 'pending' })); });
    own.forEach(function (p) { add(Object.assign({ floatedByMe: true }, p)); });
    (board || []).forEach(add);
    return list;
  }
  function made(p) { return p.mode === 'any' ? p.count >= 1 : p.count >= p.goal; }
  function full(p) { return p.cap != null && p.count >= p.cap; }
  function find(key) { return all().filter(function (p) { return p.id === key || p.slug === key; })[0]; }
  // A project's own address, short enough to say out loud.
  function at(p) { return '/' + encodeURIComponent(p.slug || p.id); }
  function go(url) { if (dlg.open) dlg.close(); history.pushState(null, '', url); route(); }
  function toGo(p) { return Math.max(0, p.goal - p.count); }

  // Every project rides its own board. Hand-drawn glyphs on a 40x40 grid, one per kind of project.
  var ICONS = window.SENDIT_ICONS;

  // How neighbors can get in on a project, beyond adding their name. The floater picks which apply.
  var WAYS = {
    ticket: ['Buy a ticket', 'Say you would buy one. You settle up with each other, not here.'],
    money: ['Chip in', 'Pledge a few dollars. You settle up with each other, not here.'],
    help: ['Lend a hand', 'Offer your time.'],
    gear: ['Lend gear or a space', 'A board, a garage, a sound system.'],
    word: ['Spread the word', 'Tell your block. Put up a flyer.'],
  };
  function waysOf(p) {
    var list = (Array.isArray(p.ways) ? p.ways : []).filter(function (k) { return WAYS[k]; }).map(function (k) {
      return { key: k, label: WAYS[k][0], hint: (p.hints && p.hints[k]) || WAYS[k][1] };
    });
    if (p.wayCustom) list.push({ key: 'custom', label: p.wayCustom, hint: 'Added by ' + p.by + '.' });
    return list;
  }

  // What makes a project its own is its name and its icon. The wave is only a ripple along the bottom edge.
  function wave() {
    return '<svg class="ride" viewBox="0 0 320 24" preserveAspectRatio="none" aria-hidden="true">' +
      '<path class="sea" d="M0 24V13c20-9 40-9 60-2s40 9 60 2 40-9 60-2 40 9 60 2 40-9 60-2 20 6 20 6v9z"/></svg>';
  }
  // The icon again, huge and faint, running off the corner: every card gets its own silhouette.
  function ghost(icon) {
    return '<svg class="ghost glyph" viewBox="0 0 40 40" aria-hidden="true">' + (ICONS[icon] || ICONS.wave) + '</svg>';
  }
  function badge(icon) {
    return '<svg class="badge glyph" viewBox="0 0 40 40" aria-hidden="true">' + (ICONS[icon] || ICONS.wave) + '</svg>';
  }
  // The project name is the star: big type in a patch of sky, with its board on the wave below.
  function poster(p, inner) {
    var stamp = p.status === 'live' ? '<span class="stamp stamp-live">Live</span>' : full(p) ? '<span class="stamp stamp-flag">Full</span>'
      : p.status === 'sent' ? '<span class="stamp">Sent</span>' : p.mode === 'any' && made(p) ? '<span class="stamp">It\'s on</span>' : flag(p);
    return '<div class="scene c-' + esc(p.color) + '">' + ghost(p.icon) + wave() + stamp + '<div class="title-row">' + badge(p.icon) + inner + '</div></div>';
  }
  function meter(p) {
    var any = p.mode === 'any', spots = p.cap != null && (any || made(p)), text, of = spots ? p.cap : any ? 0 : p.goal;
    if (spots) text = '<b>' + p.count + '</b> of ' + p.cap + ' spots';
    else if (any) text = p.count ? '<b>' + p.count + '</b> ' + esc(p.unit) + ' in so far' : '<b>Be first.</b> It\'s on with whoever is in';
    else text = p.count ? '<b>' + p.count + '</b> of ' + p.goal + ' ' + esc(p.unit) : '<b>Be first.</b> Needs ' + p.goal + ' ' + esc(p.unit);
    if (p.waiting) text += ' · ' + p.waiting + ' waiting';
    return '<div class="meter"><p>' + text + '</p>' + (of ? '<div class="bar" role="img" aria-label="' + p.count + ' of ' + of + '"><i style="width:' +
      Math.min(100, Math.round((p.count / of) * 100)) + '%"></i></div>' : '') + '</div>';
  }

  function daysLeft(p) {
    if (!p.until) return null;
    var a = p.until.split('-'), t = new Date(); t.setHours(0, 0, 0, 0);
    return Math.max(0, Math.round((new Date(+a[0], a[1] - 1, +a[2]) - t) / 864e5));
  }
  // The three numbers, big: who is in, how far to go, how long is left.
  function stats(p) {
    var d = daysLeft(p), cells = [[p.count, 'in']], open = p.status === 'building';
    if (open && p.mode !== 'any') cells.push([toGo(p), 'to go']);
    else if (p.cap != null) cells.push([Math.max(0, p.cap - p.count), 'spots left']);
    else if (p.mode !== 'any') cells.push([p.goal, 'needed']);
    if (open && d !== null) cells.push([d, d === 1 ? 'day left' : 'days left']);
    return '<div class="stats">' + cells.map(function (c) { return '<div><b>' + c[0] + '</b><span>' + c[1] + '</span></div>'; }).join('') + '</div>';
  }
  function flag(p) {
    if (p.status !== 'building' || !p.count || p.mode === 'any') return '';
    var d = daysLeft(p);
    if (toGo(p) <= Math.max(1, p.goal * 0.25)) return '<span class="stamp stamp-flag">Almost there</span>';
    if (d !== null && d <= 7) return '<span class="stamp stamp-flag">Last days</span>';
    return '';
  }

  function statusLine(p) {
    if (p.status === 'live') return 'Out there now. ' + p.count + ' in.';
    if (p.status === 'sent') return 'Sent. Details going out to backers.';
    if (p.status === 'missed') return p.mode === 'any' ? 'Nobody signed up this time.' : 'Did not reach ' + p.goal + ' this time.';
    if (p.status === 'pending') return 'Waiting on a steward.';
    if (p.mode === 'any') return p.until ? 'Sign up by ' + day(p.until) : 'Open';
    return toGo(p) + ' to go' + (p.until ? ' by ' + day(p.until) : '');
  }

  function backBtn(p, wide) {
    if (p.status === 'pending' || p.status === 'missed') return '';
    if (p.mineBacked) return '<span class="btn btn-in' + (wide ? ' btn-wide' : '') + '">' + (state.backed[p.id].waitlisted ? 'On the waitlist' : 'You\'re in') + '</span>';
    if (full(p)) return p.waitlist ? '<button class="btn btn-go' + (wide ? ' btn-wide' : '') + '" data-back="' + esc(p.id) + '" type="button">Join the waitlist</button>'
      : '<span class="btn btn-in' + (wide ? ' btn-wide' : '') + '">Full</span>';
    var label = p.status === 'building' ? "I'm in" : 'Join in';
    return '<button class="btn btn-go' + (wide ? ' btn-wide' : '') + '" data-back="' + esc(p.id) + '" type="button">' + label + '</button>';
  }

  function card(p) {
    return '<article class="card">' +
      poster(p, '<h3 class="name"><a href="' + esc(at(p)) + '">' + esc(p.title) + '</a></h3>') +
      '<div class="under">' +
      meter(p) +
      '<p class="blurb">' + esc(p.blurb) + '</p>' +
      '<div class="card-foot"><span class="left">' + esc(statusLine(p)) + '</span>' + backBtn(p) + '</div>' +
      '<p class="by">floated by ' + esc(p.by) + '</p>' +
      '</div></article>';
  }

  function mini(list) {
    return '<ul class="mini">' + list.map(function (p) {
      return '<li><a class="c-' + esc(p.color) + '" href="' + esc(at(p)) + '"><i></i><div><b>' + esc(p.title) + '</b><span>' +
        esc(p.status === 'building' && p.mode !== 'any' ? toGo(p) + ' more ' + p.unit : statusLine(p)) + '</span></div><em>' + (p.mode === 'any' ? p.count + ' in' : p.count + ' / ' + p.goal) + '</em></a></li>';
    }).join('') + '</ul>';
  }

  // Other projects to introduce a neighbor to: closest to going first.
  function others(id, n) {
    return all().filter(function (p) { return p.id !== id && p.status !== 'pending' && p.status !== 'missed' && !p.mineBacked; })
      .sort(function (a, b) {
        var ab = a.status === 'building' ? 0 : 1, bb = b.status === 'building' ? 0 : 1;
        return ab - bb || (b.count / b.goal) - (a.count / a.goal);
      }).slice(0, n);
  }

  // ---- A gift from Knowy ----
  // When a neighbor floats a project, the Outer Sunset commons reads the idea and says who to talk to
  // and who to send it to. The reply is text from elsewhere: parsed, never trusted, always escaped.
  function knowy(tool, args) {
    return fetch('https://knowy.org/mcp', {
      method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: tool, arguments: args } }),
    }).then(function (r) { return r.json(); }).then(function (d) { return d.result.content[0].text; });
  }
  function briefItem(s) {
    var it = {}, m;
    s = s.replace(/^\[[a-z-]+\]\s*/i, '');
    m = s.match(/\s*\(([^()]*?),\s*(https?:\/\/[^\s;)]+)(?:;\s*id [^)]*)?\)\s*$/);
    if (m) { it.source = m[1]; it.url = m[2]; s = s.slice(0, m.index); }
    var urls = s.match(/https?:\/\/[^\s)]+/g);
    if (urls) it.url = urls[urls.length - 1];
    var i = s.indexOf(': ');
    it.title = (i > 0 ? s.slice(0, i) : s).trim();
    it.text = (i > 0 ? s.slice(i + 2) : '').replace(/https?:\/\/\S+/g, '').replace(/\bReach:\s*/g, '').replace(/\s+/g, ' ').trim();
    if (it.text.length > 210) it.text = it.text.slice(0, 200).replace(/\s\S*$/, '') + '…';
    return it;
  }
  function parseBrief(text) {
    var out = { talk: [], send: [], here: [], soon: [], others: [] }, sec = '';
    String(text).split('\n').forEach(function (line) {
      line = line.trim();
      if (line.indexOf('## ') === 0) {
        var h = line.toLowerCase();
        sec = h.indexOf('already here') > -1 ? 'here' : h.indexOf('coming up') > -1 ? 'soon' : h.indexOf('who to talk') > -1 ? 'talk' : h.indexOf('more-than-human') > -1 ? 'others' : '';
      } else if (/^groups glad to meet people/i.test(line)) sec = 'send';
      else if (line.indexOf('- ') === 0 && out[sec]) out[sec].push(briefItem(line.slice(2)));
    });
    return out;
  }
  function giftList(title, sub, items, n) {
    if (!items.length) return '';
    return '<section class="gift-sec"><div class="sec-head"><h2>' + title + '</h2><p>' + sub + '</p></div><ul class="mini plain">' +
      items.slice(0, n).map(function (it) {
        var href = /^https?:\/\//.test(it.url || '') ? it.url : '';
        var inner = '<div><b>' + esc(it.title) + '</b><span>' + esc(it.text) + (it.source ? ' · from ' + esc(it.source) : '') + '</span></div>';
        return '<li>' + (href ? '<a href="' + esc(href) + '" rel="noopener">' + inner + '<em>open</em></a>' : '<a>' + inner + '</a>') + '</li>';
      }).join('') + '</ul></section>';
  }
  function gift(id) {
    var p = own.filter(function (x) { return x.id === id; })[0];
    if (!p) { history.replaceState(null, '', '/'); return home(); }
    var head = '<a class="back-link" href="/">&larr; all projects</a><div class="gift"><p class="label">a gift from Knowy</p>' +
      '<h1>It\'s with a steward. Here is who to talk to.</h1>' +
      '<p class="hint"><b>' + esc(p.title) + '</b> goes up after a quick chat. Its address will be <b>' + esc(location.host + at(p)) + '</b>, yours to pass around once it is up.' +
      (p.key ? ' <a href="/mine/' + esc(p.key) + '">Your private page</a> is where you will see who is in. Keep that link to yourself.' : '') + ' While you wait: Knowy is the Outer Sunset\'s knowledge commons, kept by neighbors. It read your idea and pulled this from the neighborhood notes. A start, not the whole picture.</p>';
    function show(text) {
      var b = parseBrief(text);
      var body = giftList('Talk to first', 'People who know this ground. A conversation before you build.', b.talk, 5) +
        giftList('Send it to', 'Groups glad to meet people. When your project is up, pass them the link.', b.send, 8) +
        giftList('Already here', 'Build with these, not around them.', b.here, 5) +
        giftList('Coming up', 'Places to bring it up in person.', b.soon, 4) +
        (b.others.length ? '<p class="note">If it touches the beach, the dunes, or the animals here, ask their advocates first: ' +
          esc(b.others.map(function (o) { return o.title.replace(/\s*\(.*$/, ''); }).join(', ')) + '. <a href="https://knowy.org">Knowy</a> can say who.</p>' : '');
      if (!body) body = '<p class="detail" style="white-space:pre-wrap">' + esc(text) + '</p>';
      app.innerHTML = head + body + '<p class="quiet">From Knowy Plover and the Outer Sunset neighbors who keep the notes. <a href="https://knowy.org/sources">Sources</a></p>' +
        '<div class="row"><a class="btn btn-ink" href="/">Back to the board</a><a class="btn" href="https://knowy.org" rel="noopener">Ask Knowy more</a></div></div>';
    }
    if (state.briefs[id]) return show(state.briefs[id]);
    app.innerHTML = head + '<p class="detail" role="status">Knowy is reading the neighborhood notes…</p></div>';
    knowy('design_brief', { idea: (p.title + '. ' + p.blurb).slice(0, 600) }).then(function (text) {
      state.briefs[id] = text;
      commit();
      if (location.pathname === '/gift/' + id) show(text);
    }).catch(function () {
      if (location.pathname !== '/gift/' + id) return;
      app.innerHTML = head + '<p class="note">Knowy did not answer just now. Your project is still with a steward.</p>' +
        '<div class="row"><button class="btn btn-ink" type="button" data-regift>Try again</button><a class="btn" href="/">Back to the board</a></div></div>';
    });
    document.title = 'A gift from Knowy · SEND IT!';
  }

  // ---- Views ----
  // How close a project is to happening, for ordering the board.
  function near(p) { return p.mode === 'any' ? 0.5 : p.count / p.goal; }
  function home() {
    var ps = all();
    var building = ps.filter(function (p) { return p.status === 'building'; })
      .sort(function (a, b) { return near(b) - near(a) || a.goal - b.goal; });
    var going = ps.filter(function (p) { return p.status === 'live' || p.status === 'sent'; })
      .sort(function (a, b) { return (a.status === 'live' ? 0 : 1) - (b.status === 'live' ? 0 : 1); });
    var pending = ps.filter(function (p) { return p.status === 'pending'; });
    var isSteward = steward();

    var html = '';
    if (pending.length) {
      html += '<section class="sec"><div class="sec-head"><h2>' + (isSteward ? 'Waiting on you' : 'Yours, waiting on a steward') + '</h2>' +
        '<p>' + (isSteward ? 'Chat with them first.' : 'A steward will reach out, then it goes up.') + '</p></div><div class="queue">' +
        pending.map(function (p) {
          return '<div class="q"><h3>' + esc(p.title) + '</h3><p>' + esc(p.blurb) + '</p>' +
            (p.iconWish ? '<p class="by">icon request: ' + esc(p.iconWish) + '</p>' : '') +
            (p.photo ? '<p class="by">photo attached</p>' : '') +
            (p.key ? '<p><a href="/mine/' + esc(p.key) + '">Your private page for this project</a></p>' : '') +
            (p.floatedByMe ? '<p><a href="/gift/' + esc(p.id) + '">Your gift from Knowy: who to talk to and who to send it to</a></p>' : '') +
            (isSteward && p.iconWish ? '<label class="f">Put an icon on their board<select data-icon="' + esc(p.id) + '"><option value="">Choose one</option>' +
              Object.keys(ICONS).map(function (k) { return '<option>' + k + '</option>'; }).join('') + '</select></label>' : '') +
            '<p class="by">' + esc(p.by) + (p.mode === 'any' ? ' will do it with anyone who signs up (' + esc(p.unit) + ')' : ' needs ' + p.goal + ' ' + esc(p.unit)) + (p.cap ? ', cap ' + p.cap + (p.waitlist ? ' then a waitlist' : '') : '') +
            (p.reach ? ' · ' + esc(p.reach) : '') + '</p>' +
            (isSteward ? '<div class="row"><button class="btn btn-go" type="button" data-approve="' + esc(p.id) + '">Yes, put it up</button>' +
              '<button class="btn" type="button" data-pass="' + esc(p.id) + '">Not this one</button></div>' : '') +
            '</div>';
        }).join('') + '</div></section>';
    }

    if (offline) html += '<p class="note">The board is not answering right now, so this is an old copy. Try again in a minute.</p>';
    html += '<section class="sec" aria-label="Projects to count yourself in on">' +
      (building.length ? '<div class="grid">' + building.map(card).join('') + '</div>'
        : '<p class="empty">Nothing building right now. Float the first one.</p>') + '</section>';

    if (going.length) {
      html += '<section class="sec" aria-labelledby="h-s"><div class="sec-head"><h2 id="h-s">Made possible by neighbors</h2></div>' +
        '<div class="grid">' + going.map(function (p) {
          var extra = isSteward && p.status === 'sent' ? '<div class="under" style="padding-top:0"><button class="btn" style="position:relative;z-index:1" type="button" data-live="' + esc(p.id) + '">Mark as live</button></div>' : '';
          return card(p).replace('</article>', extra + '</article>');
        }).join('') + '</div></section>';
    }
    app.innerHTML = html;
    document.title = 'SEND IT! The Sunset neighborhood kickstarter';
  }

  function project(key) {
    var p = find(key);
    if (!p) {
      app.innerHTML = '<a class="back-link" href="/">&larr; all projects</a><p class="detail">Nothing at this address. It may have come down, or the link lost a letter.</p>';
      return;
    }
    if (p.slug && key !== p.slug) history.replaceState(null, '', at(p));
    var ways = [{ key: '', label: 'Count me in', hint: 'Add your name. This is what moves the number.' }].concat(waysOf(p));
    var rest = others(p.id, 3);
    var mine = state.backed[p.id];
    var open = p.status !== 'pending' && p.status !== 'missed';
    app.innerHTML = '<a class="back-link" href="/">&larr; all projects</a>' +
      '<div class="hero' + (p.photo ? ' has-photo' : '') + '">' +
      (p.photo ? '<figure class="photo"><img src="' + esc(p.photo) + '" alt="Photo for ' + esc(p.title) + ', from ' + esc(p.by) + '"></figure>' : '') +
      poster(p, '<h1 class="name">' + esc(p.title) + '</h1>') + '</div>' +
      '<article class="proj"><aside class="tally">' + stats(p) + meter(p) +
      (p.status !== 'building' ? '<p class="left">' + esc(statusLine(p)) + '</p>'
        : p.mode === 'any' ? '<p class="allor"><b>It\'s on with whoever is in.</b>' + (p.until ? ' Sign up by ' + day(p.until) + '.' : '') + '</p>'
          : '<p class="allor"><b>All or nothing.</b> It only happens if ' + p.goal + ' are in' + (p.until ? ' by ' + day(p.until) : '') + '.</p>') +
      (p.cap != null ? '<p class="allor">Room for ' + p.cap + '.' + (p.waitlist ? ' After that, a waitlist.' : '') + '</p>' : '') +
      (open ? '<div class="row act">' + backBtn(p) + '<button class="btn" type="button" data-share="' + esc(p.id) + '">Pass it on</button></div>' +
        '<button class="link printer" type="button" data-print>print a flyer</button>' : '') +
      '</aside>' +
      '<div class="proj-main">' +
      '<p class="by">floated by ' + esc(p.by) + '</p>' +
      '<p class="detail">' + esc(p.detail || p.blurb) + '</p>' +
      (p.status === 'building' ? '<p class="hint">When it goes, ' + esc(p.by) + ' gets in touch with everyone who is in and you sort out the details together.</p>' : '') +
      (p.status === 'pending' ? '<p class="note">Not on the board yet. A steward will reach out for a quick chat.</p>' : !open ? '' :
        (mine ? '<p class="note">' + (mine.waitlisted ? 'You\'re on the waitlist as ' : 'You\'re in as ') + esc(mine.name) + (mine.pledge ? ', with $' + esc(mine.pledge) + ' pledged' : '') +
          ((mine.ways || []).length ? ', and you offered to ' + esc(mine.ways.join(', ').toLowerCase()) : '') +
          '. ' + esc(p.by) + (mine.waitlisted ? ' will be in touch if a spot opens.' : ' will be in touch.') + ' <button class="link" type="button" data-unback="' + esc(p.id) + '">Take my name off</button></p>'
          : '<div class="tiers"><h2 class="label">Ways in</h2>' + ways.map(function (w) {
            return '<button class="tier" type="button" data-back="' + esc(p.id) + '" data-way="' + esc(w.key) + '"><b>' + esc(w.label) + '</b><span>' + esc(w.hint) + '</span></button>';
          }).join('') + '</div>')) +
      (p.key ? '<p class="note">You floated this. <a href="/mine/' + esc(p.key) + '"><b>See who is in</b></a>, with how to reach them.</p>' : '') +
      (p.backers && !p.key ? '<div class="tiers"><h2 class="label">Who is in (only stewards and ' + esc(p.by) + ' see this)</h2>' +
        (p.backers.length ? '<ul class="mini plain">' + p.backers.map(function (b) {
          return '<li><a><div><b>' + esc(b.name) + ' · ' + esc(b.reach) + '</b><span>' + esc([b.waitlisted ? 'on the waitlist' : '', b.pledge ? '$' + b.pledge + ' pledged' : ''].concat(b.ways || [], b.note ? ['"' + b.note + '"'] : []).filter(Boolean).join(' · ')) + '</span></div></a></li>';
        }).join('') + '</ul>' : '<p class="hint">Nobody yet. Pass it on.</p>') + '</div>' : '') +
      '<div class="print-only"><p class="flyer-cta">Count yourself in:</p><p class="flyer-url">' + esc(location.host + at(p)) + '</p>' +
      (rest.length ? '<p class="left">Also building in the Sunset</p>' + mini(rest) : '') +
      '<p class="quiet">SEND IT! The Sunset neighborhood kickstarter.</p></div>' +
      '</div></article>' +
      (rest.length ? '<section class="sec"><div class="sec-head"><h2>Also building</h2></div><div class="grid">' +
        rest.map(card).join('') + '</div></section>' : '');
    document.title = p.title + ' · SEND IT!';
  }

  var pendingPhoto = '';
  function floatForm() {
    pendingPhoto = '';
    app.innerHTML = '<a class="back-link" href="/">&larr; all projects</a>' +
      '<form class="form" id="float" novalidate><h1>Float a project</h1>' +
      '<p class="hint">A steward reaches out for a quick chat, then it goes up.</p>' +
      '<div class="preview" aria-hidden="true"><div class="scene c-kelp"><span id="pv-ghost">' + ghost('wave') + '</span>' + wave() + '<div class="title-row"><span id="pv-icon">' + badge('wave') + '</span><p class="name" id="pv-name">Your project</p></div></div>' +
      '<p id="pv-need" class="meter"><b>Be first.</b> Needs 20 neighbors</p></div>' +
      '<label class="f">What is it?<input type="text" name="title" maxlength="70" required placeholder="A tool library on 46th"></label>' +
      '<label class="f">Say a little more<textarea name="blurb" maxlength="400" required placeholder="What happens, who it is for, what backing means."></textarea></label>' +
      '<fieldset class="icons"><legend>Pick an icon</legend>' + Object.keys(ICONS).filter(function (k) { return k !== 'spark'; }).map(function (k, i) {
        return '<label title="' + k + '"><input type="radio" name="icon" value="' + k + '"' + (i ? '' : ' checked') + '><span class="sr">' + k + '</span><svg class="glyph" viewBox="0 0 40 40" aria-hidden="true">' + ICONS[k] + '</svg></label>';
      }).join('') +
      '<label class="ask"><input type="radio" name="icon" value="ask"><span>Ask for a custom one</span></label></fieldset>' +
      '<label class="f" id="wish" hidden>What should it be? <small>A steward will have it drawn. A star holds its place until then.</small>' +
      '<input type="text" name="iconWish" maxlength="80" placeholder="A sourdough starter jar"></label>' +
      '<label class="f">A photo <small>Optional.</small><input type="file" name="photoFile" accept="image/*"></label>' +
      '<img id="pv-photo" class="photo-thumb" alt="" hidden>' +
      '<fieldset class="modes"><legend>What does it take?</legend>' +
      '<label class="check"><input type="radio" name="mode" value="threshold" checked><span>A number of neighbors. All or nothing.</span></label>' +
      '<label class="check"><input type="radio" name="mode" value="any"><span>I\'d do it with anyone who signs up.</span></label>' +
      '<div class="sentence"><span id="need-lead">It goes when</span><input type="number" name="goal" min="2" max="5000" inputmode="numeric" aria-label="How many" placeholder="20">' +
      '<input type="text" name="unit" maxlength="40" required aria-label="Who" placeholder="neighbors would come"></div>' +
      '<div class="sentence"><span>Cap it at</span><input type="number" name="cap" min="1" max="5000" inputmode="numeric" aria-label="The most you can take" placeholder="no cap"></div>' +
      '<label class="check" id="wl" hidden><input type="checkbox" name="waitlist"><span>Keep a waitlist after that</span></label></fieldset>' +
      '<label class="f">Count by<input type="date" name="until" required min="' + today() + '" value="' + plus(30) + '" max="' + plus(120) + '"></label>' +
      '<fieldset class="chips"><legend>Besides adding their name, neighbors can</legend>' +
      Object.keys(WAYS).map(function (k) {
        return '<label><input type="checkbox" name="way_' + k + '"' + (k === 'help' ? ' checked' : '') + '><span>' + WAYS[k][0] + '</span></label>';
      }).join('') + '</fieldset>' +
      '<label class="f">Another way, in your words <small>Optional.</small><input type="text" name="wayCustom" maxlength="40" placeholder="Bring a dish"></label>' +
      '<label class="check"><input type="checkbox" name="share" checked><span>List it in the neighborhood commons <small>Only the project and your first name.</small></span></label>' +
      '<div class="two"><label class="f">Your name<input type="text" name="by" maxlength="40" required autocomplete="name" value="' + esc(state.me.name || '') + '"></label>' +
      '<label class="f">How to reach you<input type="text" name="reach" maxlength="80" required placeholder="Phone or email" value="' + esc(state.me.reach || '') + '"></label></div>' +
      '<p class="err" role="alert" hidden></p>' +
      '<div class="row"><button class="btn btn-go" type="submit">Send to a steward</button><a class="btn" href="/">Never mind</a></div>' +
      '<p class="quiet">Any money is between you and the neighbors who back you. <a href="/privacy" target="_blank">Privacy and terms</a></p></form>';
    document.title = 'Float a project · SEND IT!';
  }

  // Photos stay small enough to live on the device: scaled down in the browser before saving.
  function shrink(file, max, q, done) {
    var img = new Image(), url = URL.createObjectURL(file);
    img.onload = function () {
      var k = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      done(c.toDataURL('image/jpeg', q));
    };
    img.onerror = function () { URL.revokeObjectURL(url); done(''); };
    img.src = url;
  }
  document.addEventListener('change', function (e) {
    var t = e.target;
    if (t.name !== 'photoFile') return;
    var file = t.files && t.files[0], pv = document.getElementById('pv-photo');
    if (!file) { pendingPhoto = ''; pv.hidden = true; return; }
    shrink(file, 1100, 0.78, function (data) {
      if (data.length > 450000) return shrink(file, 800, 0.7, set);
      set(data);
    });
    function set(data) { pendingPhoto = data; pv.src = data; pv.hidden = !data; }
  });

  // ---- Backing ----
  function openBack(id, way) {
    var p = find(id);
    if (!p) return;
    dlg.innerHTML = '<form class="dlg-pad" id="back" novalidate><h2 id="dlg-title">' + (full(p) ? 'Join the waitlist' : 'Count me in') + '</h2>' +
      '<p><strong>' + esc(p.title) + '.</strong> ' + esc(p.by) + ' sees your name and how to reach you. Nobody else does.</p>' +
      '<label class="f">Your name<input type="text" name="name" maxlength="40" required autocomplete="name" value="' + esc(state.me.name || '') + '"></label>' +
      '<label class="f">Email or phone <small>So ' + esc(p.by) + ' can tell you when it goes.</small>' +
      '<input type="text" name="reach" maxlength="80" required value="' + esc(state.me.reach || '') + '"></label>' +
      (waysOf(p).length ? '<fieldset class="chips"><legend>Also, if you want</legend>' + waysOf(p).map(function (w) {
        return '<label><input type="checkbox" name="way_' + esc(w.key) + '" value="' + esc(w.label) + '"><span>' + esc(w.label) + '</span></label>';
      }).join('') + '</fieldset>' : '') +
      (waysOf(p).some(function (w) { return w.key === 'money'; }) ? '<label class="f" id="pledge" hidden>How much would you chip in? <small>A pledge in dollars. You and ' + esc(p.by) + ' arrange it directly.</small><input type="number" name="pledge" min="0" max="10000" inputmode="numeric" placeholder="20"></label>' : '') +
      '<label class="check"><input type="checkbox" name="subscribe"><span>Tell me when neighbors float something new <small>A short note now and then. One click to stop.</small></span></label>' +
      '<label class="f" id="list-email" hidden>Your email, for those notes<input type="text" name="email" inputmode="email" autocomplete="email" maxlength="80" value="' + esc(state.me.email || '') + '"></label>' +
      '<label class="f">A note for ' + esc(p.by) + ' <small>Optional. A question, an idea, who you would bring.</small><textarea name="note" maxlength="300" style="min-height:64px"></textarea></label>' +
      '<p class="err" role="alert" hidden></p>' +
      '<div class="row"><button class="btn btn-go" type="submit">' + (full(p) ? 'Add me' : 'I\'m in') + '</button><button class="btn" type="button" data-close>Not now</button></div>' +
      '<p class="quiet">No money moves here. Anything you pledge is between you and ' + esc(p.by) + '. <a href="/privacy" target="_blank">Privacy and terms</a></p>' +
      '<input type="hidden" name="id" value="' + esc(p.id) + '"></form>';
    dlg.showModal();
    var f = dlg.querySelector('#back'), box = way && f.elements['way_' + way];
    if (box) { box.checked = true; syncBack(f); }
  }

  function isEmail(v) { return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(v).trim()); }
  function syncBack(f) {
    var row = f.querySelector('#pledge');
    if (row) row.hidden = !(f.elements.way_money && f.elements.way_money.checked);
    // Only ask for an email when they want the notes and did not already give one.
    f.querySelector('#list-email').hidden = !(f.elements.subscribe.checked && !isEmail(f.elements.reach.value));
  }

  function backed(id) {
    var p = find(id), mine = state.backed[id] || {};
    var justSent = p.mode !== 'any' && p.count === p.goal && !mine.waitlisted;
    var rest = others(id, 3);
    dlg.innerHTML = '<div class="dlg-pad">' +
      (mine.waitlisted ? '<h2 id="dlg-title">You\'re on the waitlist.</h2><p>If a spot opens, it\'s yours, and ' + esc(p.by) + ' will be in touch.</p>'
        : justSent ? '<h2 class="big" id="dlg-title">SEND IT!</h2><p><strong>You were number ' + p.goal + '.</strong> ' + esc(p.title) + ' is going. ' + esc(p.by) + ' will be in touch.</p>'
          : p.status === 'building' && p.mode !== 'any' ? '<h2 id="dlg-title">You\'re in.</h2><p><strong>' + toGo(p) + ' more ' + esc(p.unit) + '</strong>' + (p.until ? ' by ' + day(p.until) : '') + ' and it goes. Tell the neighbor you would do it with.</p>'
            : '<h2 id="dlg-title">You\'re in.</h2><p>' + esc(p.by) + ' will be in touch with the details.</p>') +
      '<div class="row"><button class="btn btn-go" type="button" data-share="' + esc(p.id) + '">Pass it on</button><button class="btn" type="button" data-close>Done</button></div>' +
      (rest.length ? '<p class="left" style="margin-top:6px">Your neighbors are also building</p>' + mini(rest) : '') +
      '</div>';
  }

  function share(id, btn) {
    var p = find(id);
    var url = location.origin + at(p);
    var text = p.mode === 'any' ? p.title + '. Count yourself in.' : p.status === 'building'
      ? p.title + '. ' + toGo(p) + ' more ' + p.unit + ' and it goes.'
      : p.title + ' is happening in the Sunset.';
    function copied() { var t = btn.textContent; btn.textContent = 'Link copied'; setTimeout(function () { btn.textContent = t; }, 1800); }
    if (navigator.share) { navigator.share({ title: 'SEND IT! ' + p.title, text: text, url: url }).catch(function () {}); }
    else if (navigator.clipboard) { navigator.clipboard.writeText(text + ' ' + url).then(copied, function () { prompt('Copy this link', url); }); }
    else { prompt('Copy this link', url); }
  }

  function fail(form, msg) { var e = form.querySelector('.err'); e.textContent = msg; e.hidden = false; }

  function busy(f, on) { var b = f.querySelector('[type=submit]'); if (b) b.disabled = on; }

  // ---- Steward sign-in: a code by email, for the stewards on the list ----
  function openSignIn() {
    dlg.innerHTML = '<form class="dlg-pad" id="signin" novalidate><h2 id="dlg-title">Steward desk</h2>' +
      '<p>For the neighbors who keep this board. We email you a six-digit code.</p>' +
      '<label class="f">Your email<input type="text" name="email" inputmode="email" autocomplete="email" required></label>' +
      '<label class="f" id="code-row" hidden>The code we sent<input type="text" name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6"></label>' +
      '<p class="err" role="alert" hidden></p>' +
      '<div class="row"><button class="btn btn-go" type="submit">Send me a code</button><button class="btn" type="button" data-close>Not now</button></div></form>';
    dlg.showModal();
  }

  // ---- Events ----
  document.addEventListener('click', function (e) {
    var t = e.target.closest('[data-back],[data-share],[data-close],[data-print],[data-regift],[data-copy-emails],[data-export],[data-unback],[data-approve],[data-pass],[data-live]');
    if (!t) return;
    function act(action) { t.disabled = true; call('steward_set', { p_id: t.dataset[action], action: action }).then(reload, function (err) { t.disabled = false; alert(say(err.message)); }); }
    if (t.dataset.back) openBack(t.dataset.back, t.dataset.way);
    else if (t.dataset.share) share(t.dataset.share, t);
    else if ('close' in t.dataset) { dlg.close(); }
    else if ('print' in t.dataset) { window.print(); }
    else if ('regift' in t.dataset) { render(); }
    else if ('copyEmails' in t.dataset && minePage) {
      var txt = emailsOf(minePage, false).join(', '), old = t.textContent;
      (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(function () { t.textContent = 'Copied'; setTimeout(function () { t.textContent = old; }, 1800); }, function () { prompt('Copy these', txt); });
    }
    else if ('export' in t.dataset && minePage) {
      var a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob(['\ufeff' + listCsv(minePage)], { type: 'text/csv;charset=utf-8' }));
      a.download = 'send-it-' + (minePage.slug || minePage.id) + '-whos-in.csv';
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
    }
    else if (t.dataset.unback) {
      var id = t.dataset.unback, mine = state.backed[id];
      t.disabled = true;
      call('unback', { p_token: mine.token }).then(function () { delete state.backed[id]; commit(); return reload(); }, function (err) { t.disabled = false; alert(say(err.message)); });
    }
    else if (t.dataset.approve) act('approve');
    else if (t.dataset.pass) act('pass');
    else if (t.dataset.live) act('live');
  });
  document.addEventListener('change', function (e) {
    var t = e.target;
    if (t.dataset && t.dataset.icon && t.value) call('steward_set', { p_id: t.dataset.icon, action: 'icon', value: t.value }).then(reload, function (err) { alert(err.message); });
  });
  dlg.addEventListener('click', function (e) { if (e.target === dlg) dlg.close(); });
  dlg.addEventListener('close', function () { if (document.body.dataset.view !== 'float') render(); });

  function upload(dataUrl) {
    if (!dataUrl) return Promise.resolve('');
    var name = (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2)) + '.jpg';
    return fetch(dataUrl).then(function (r) { return r.blob(); }).then(function (blob) {
      return fetch(SB.url + '/storage/v1/object/photos/' + name, { method: 'POST', headers: { apikey: SB.key, Authorization: 'Bearer ' + SB.key, 'content-type': 'image/jpeg' }, body: blob });
    }).then(function (r) {
      if (!r.ok) throw new Error('The photo did not upload. Try a smaller one, or send it without.');
      return SB.url + '/storage/v1/object/public/photos/' + name;
    });
  }

  document.addEventListener('submit', function (e) {
    var f = e.target, fid = f.getAttribute('id'); // not f.id: the back form has an input named id
    e.preventDefault();
    var d = {};
    new FormData(f).forEach(function (v, k) { if (typeof v === 'string') d[k] = v.trim(); });
    function oops(err) { busy(f, false); fail(f, err.message); }
    if (fid === 'back') {
      if (!d.name || !d.reach) return fail(f, 'A name and a way to reach you, so this is a real yes.');
      var ways = Object.keys(d).filter(function (k) { return k.indexOf('way_') === 0; }).map(function (k) { return d[k]; });
      var pledge = d.way_money && Number(d.pledge) > 0 ? Math.round(Number(d.pledge)) : 0;
      var listEmail = isEmail(d.reach) ? d.reach : d.email || '';
      if (d.subscribe === 'on' && !isEmail(listEmail)) return fail(f, 'Add your email to hear about new projects, or untick the box.');
      busy(f, true);
      call('back_project', { p_id: d.id, p_name: d.name, p_reach: d.reach, p_pledge: pledge, p_ways: ways, p_note: d.note || '', p_email: d.subscribe === 'on' ? listEmail : '', p_subscribe: d.subscribe === 'on' }).then(function (r) {
        state.me = { name: d.name, reach: d.reach, email: listEmail };
        state.backed[d.id] = { token: r.token, name: d.name, pledge: pledge, ways: ways, waitlisted: !!r.waitlisted };
        commit();
        return load();
      }).then(function () { backed(d.id); }, oops);
    } else if (fid === 'float') {
      var any = d.mode === 'any', goal = any ? 1 : parseInt(d.goal, 10), cap = d.cap ? parseInt(d.cap, 10) : null;
      if (!d.title || !d.blurb || !d.unit || !d.by || !d.reach) return fail(f, 'Fill in each part, then send it.');
      if (!any && !(goal >= 2 && goal <= 5000)) return fail(f, 'Pick a number of neighbors, 2 or more.');
      if (cap !== null && !(cap >= goal && cap <= 5000)) return fail(f, any ? 'The cap has to be 1 or more.' : 'The cap has to be at least the number you need.');
      if (!/^\d{4}-\d\d-\d\d$/.test(d.until) || d.until < today()) return fail(f, 'Pick a day to count by, today or later.');
      if (d.icon === 'ask' && !d.iconWish) return fail(f, 'Say what the custom icon should be, or pick one above.');
      busy(f, true);
      upload(pendingPhoto).then(function (photo) {
        return call('float_project', { payload: {
          title: d.title, blurb: d.blurb, by: d.by, reach: d.reach, unit: d.unit, goal: goal, until: d.until,
          mode: any ? 'any' : 'threshold', cap: cap, waitlist: cap !== null && d.waitlist === 'on',
          icon: d.icon === 'ask' ? 'spark' : d.icon, iconWish: d.icon === 'ask' ? d.iconWish : '',
          ways: Object.keys(WAYS).filter(function (k) { return d['way_' + k] === 'on'; }), wayCustom: d.wayCustom || '',
          photo: photo, share: d.share === 'on',
        } });
      }).then(function (r) {
        pendingPhoto = '';
        state.me = { name: d.by, reach: d.reach };
        state.keys.push(r.key);
        commit();
        return load().then(function () { go('/gift/' + r.id); });
      }).catch(oops);
    } else if (fid === 'contact') {
      if (!d.name || !d.reach || !d.message) return fail(f, 'Your name, how to reach you, and a few words.');
      busy(f, true);
      call('contact', { p_name: d.name, p_reach: d.reach, p_message: d.message }).then(function () {
        app.innerHTML = '<div class="page"><h1>Sent.</h1><p>Josh will get back to you.</p><div class="row"><a class="btn btn-ink" href="/">Back to the board</a></div></div>';
      }, oops);
    } else if (fid === 'signin') {
      var email = (d.email || '').toLowerCase(), row = f.querySelector('#code-row');
      if (!email) return fail(f, 'Your email, please.');
      busy(f, true);
      if (row.hidden) {
        auth('otp', { email: email, create_user: false }).then(function () {
          busy(f, false); row.hidden = false; f.querySelector('.err').hidden = true;
          f.querySelector('[type=submit]').textContent = 'Open the desk'; f.elements.code.focus();
        }, function () { oops(new Error('That email is not on the steward list, or a code was just sent. Wait a minute and try again.')); });
      } else {
        auth('verify', { type: 'email', email: email, token: d.code }).then(function (r) {
          keepSession(r);
          return load();
        }).then(function () {
          if (!desk) { state.session = null; commit(); throw new Error('That email is not on the steward list.'); }
          dlg.close();
        }).catch(function (err) { oops(new Error(/steward list/.test(err.message) ? err.message : 'That code did not work. Check it, or ask for a new one.')); });
      }
    }
  });

  // The float form shows the flyer taking shape as you type.
  document.addEventListener('input', function (e) {
    var f = e.target.form;
    if (!f) return;
    if (f.getAttribute('id') === 'back') return syncBack(f);
    if (f.getAttribute('id') !== 'float') return;
    var ask = f.elements.icon.value === 'ask';
    document.getElementById('wish').hidden = !ask;
    document.getElementById('pv-name').textContent = f.elements.title.value.trim() || 'Your project';
    document.getElementById('pv-icon').innerHTML = badge(ask ? 'spark' : f.elements.icon.value);
    document.getElementById('pv-ghost').innerHTML = ghost(ask ? 'spark' : f.elements.icon.value);
    var anyone = f.elements.mode.value === 'any';
    f.elements.goal.hidden = anyone;
    document.getElementById('need-lead').textContent = anyone ? 'It\'s for' : 'It goes when';
    var ph = anyone ? 'neighbors who want to play' : 'neighbors would come';
    f.elements.unit.setAttribute('data-en-placeholder', ph); f.elements.unit.placeholder = say(ph);
    document.getElementById('wl').hidden = !f.elements.cap.value;
    document.getElementById('pv-need').innerHTML = anyone ? '<b>Be first.</b> It\'s on with whoever is in'
      : '<b>Be first.</b> Needs ' + esc(parseInt(f.elements.goal.value, 10) || 20) + ' ' + esc(f.elements.unit.value.trim() || 'neighbors');
  });

  var menuBtn = document.getElementById('menu-btn'), menu = document.getElementById('menu');
  function closeMenu() { menu.hidden = true; menuBtn.setAttribute('aria-expanded', 'false'); }
  menuBtn.addEventListener('click', function (e) {
    e.stopPropagation();
    menu.hidden = !menu.hidden;
    menuBtn.setAttribute('aria-expanded', String(!menu.hidden));
  });
  document.addEventListener('click', function (e) { if (!menu.hidden && !menu.contains(e.target)) closeMenu(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !menu.hidden) { closeMenu(); menuBtn.focus(); } });

  roleBtn.addEventListener('click', function () {
    closeMenu();
    if (!steward()) return openSignIn();
    state.session = null; commit(); reload();
  });

  // ---- The floater's private page: who is in, how to reach them, and how to treat that list ----
  // Opened with the private key, from this device or from the link in their email.
  function cell(v) { v = String(v == null ? '' : v); if (/^[=+\-@\t]/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; }
  function listCsv(p) {
    return [['Name', 'Email or phone', 'Email', 'Pledged ($)', 'Also offered', 'Note', 'Waitlist', 'Joined']].concat(p.backers.map(function (b) {
      return [b.name, b.reach, b.email || '', b.pledge || '', (b.ways || []).join('; '), b.note || '', b.waitlisted ? 'yes' : '', String(b.at || '').slice(0, 10)];
    })).map(function (r) { return r.map(cell).join(','); }).join('\r\n');
  }
  function emailsOf(p, waiting) {
    var seen = {};
    return p.backers.filter(function (b) { return !!b.waitlisted === !!waiting && b.email && !seen[b.email] && (seen[b.email] = true); }).map(function (b) { return b.email; });
  }
  var minePage = null;
  function mineView(key) {
    if (!/^[0-9a-f-]{36}$/i.test(key)) { app.innerHTML = '<div class="page"><h1>That link is not right.</h1><p>Check the link in your email, or <a href="/contact">say hi</a> and a steward will help.</p></div>'; return; }
    if (state.keys.indexOf(key) < 0) { state.keys.push(key); commit(); }
    var p = own.filter(function (x) { return x.key === key; })[0];
    if (!p) {
      app.innerHTML = '<p class="detail" role="status">Opening your list…</p>';
      load().then(function () {
        if (location.pathname !== '/mine/' + key) return;
        if (own.some(function (x) { return x.key === key; })) return mineView(key);
        state.keys = state.keys.filter(function (k) { return k !== key; }); commit();
        app.innerHTML = '<div class="page"><h1>Nothing opens with that link.</h1><p>The project may have come down. <a href="/contact">Say hi</a> and a steward will help.</p></div>';
      });
      return;
    }
    minePage = p;
    var inList = p.backers.filter(function (b) { return !b.waitlisted; }), waiting = p.backers.filter(function (b) { return b.waitlisted; });
    var mails = emailsOf(p, false);
    function rows(list) {
      return '<ul class="mini plain people">' + list.map(function (b) {
        var extra = [b.pledge ? '$' + b.pledge + ' pledged' : ''].concat(b.ways || [], b.note ? ['"' + b.note + '"'] : []).filter(Boolean).join(' · ');
        return '<li><a><div><b>' + esc(b.name) + '</b><span>' + esc(b.reach) + (b.email && b.email !== String(b.reach).toLowerCase() ? ' · ' + esc(b.email) : '') + (extra ? '<br>' + esc(extra) : '') + '</span></div></a></li>';
      }).join('') + '</ul>';
    }
    app.innerHTML = '<a class="back-link" href="' + esc(p.pending ? '/' : at(p)) + '">&larr; ' + esc(p.title) + '</a>' +
      '<div class="page mine"><h1>Who\'s in</h1>' +
      '<p><b>' + inList.length + '</b> ' + (inList.length === 1 ? 'neighbor is' : 'neighbors are') + ' in' + (waiting.length ? ', and ' + waiting.length + ' on the waitlist' : '') +
      (p.pending ? '. It is not on the board yet.' : '.') + '</p>' +
      '<div class="care"><h2>This list is a trust</h2><ul>' +
      '<li>These neighbors said yes to <b>this project</b>. Use the list to make it happen, and for nothing else.</li>' +
      '<li>Don\'t add anyone to a newsletter or another list. If you start something new, float it and let them choose again.</li>' +
      '<li>Writing to everyone at once? Put the addresses in BCC so neighbors don\'t see each other\'s.</li>' +
      '<li>Don\'t pass the list on, and don\'t post it anywhere.</li>' +
      '<li>If someone asks to come off, take them off. When the project is done, delete your copy.</li>' +
      '</ul></div>' +
      (p.backers.length ? '<div class="row">' +
        (mails.length ? '<a class="btn btn-go" href="mailto:?bcc=' + encodeURIComponent(mails.join(',')) + '&subject=' + encodeURIComponent(p.title) + '">Email everyone (BCC)</a>' +
          '<button class="btn" type="button" data-copy-emails>Copy emails</button>' : '') +
        '<button class="btn" type="button" data-export>Download the list</button></div>' +
        (mails.length < inList.length ? '<p class="hint">' + (inList.length - mails.length) + ' gave a phone number and no email. They are in the list below and in the download.</p>' : '') +
        '<h2 class="label">In</h2>' + (inList.length ? rows(inList) : '<p class="hint">Nobody yet.</p>') +
        (waiting.length ? '<h2 class="label">Waitlist, longest wait first</h2>' + rows(waiting) : '')
        : '<p class="hint">Nobody yet. ' + (p.pending ? 'It goes up after a steward reaches out.' : 'Pass it on.') + '</p>') +
      '<p class="quiet">This page is private to you. Anyone with its link can see this list, so keep the link to yourself. It also came to you by email if you gave one.</p></div>';
    document.title = 'Who\'s in · ' + p.title;
  }

  // In Josh's words.
  function about() {
    function ex(color, quote, kind, text) {
      return '<li class="c-' + color + '"><p class="say">' + quote + '</p><p class="label">' + kind + '</p><p>' + text + '</p></li>';
    }
    function link(host) { return '<a href="https://' + host + '" rel="noopener" data-keep>' + host + '</a>'; }
    app.innerHTML = '<div class="page about"><h1>The Sunset already sends it</h1>' +
      '<p class="big">SEND IT! is the Sunset neighborhood kickstarter. It builds on something neighbors here are already doing: somebody says "I\'ll do this if enough of you are in," and enough of us are.</p>' +
      '<ul class="inspo">' +
      ex('kelp', '"I\'ll build it if it\'s helpful!"', 'Relational tech built by us, for us',
        link('outersunset.today') + ' <span>shows what\'s happening around the neighborhood today.</span> ' + link('communitysupplies.org') + ' <span>is neighbors lending each other ladders, drills and camping gear.</span>') +
      ex('sun', '"If people join, we\'ll keep going!"', 'Local clubs',
        '<span>Sunset Social Club</span> (' + link('sunsetsocialclub.org') + ') <span>is a free club for anyone who lives in the Sunset, with gatherings hosted by neighbors. The local run club keeps showing up too.</span>') +
      ex('poppy', '"If block hosts sign up, we\'ll do this epic thing!"', 'The Sunset Wave',
        '<span>Gatherings on blocks all over the Sunset on one day, hosted by the neighbors who raised a hand.</span> ' + link('thesunsetwave.org')) +
      '</ul>' +
      '<h2>Now it\'s your turn</h2>' +
      '<p>SEND IT! is a way to invite even more people into this. A neighbor shares a project. Think: surfing lessons. A bread subscription with home delivery. A free ocean safety course on the dunes for local parents. A book club for the classics.</p>' +
      '<p>They set the threshold to do it: 12 neighbors who would sign up, 100 future bread subscribers, 20 interested parents. Or they say they\'d do it with anyone who signs up. When enough neighbors are in, it goes. SEND IT! in surfing terms.</p>' +
      '<p>The magic is it\'s local and it\'s flexible. It\'s not only about $. Backing can be showing up, buying a ticket, chipping in, or lending a hand. And any one project\'s outreach introduces neighbors to lots of other cool projects being planned.</p>' +
      '<p>Anything approved by a steward qualifies. No money moves on the site. Only the neighbor who floated a project and the stewards see who\'s in.</p>' +
      '<p>Josh keeps the board. It\'s open source, and connected to <a href="https://knowy.org" rel="noopener">Knowy</a>, our local knowledge commons, so projects here become part of the neighborhood\'s shared dreams. <a href="https://github.com/The-Relational-Technology-Project/send-it" rel="noopener">Remix it</a> for your neighborhood.</p>' +
      '<div class="row"><a class="btn btn-go" href="/float">Float a project</a><a class="btn" href="/">See what\'s building</a><a class="btn" href="/contact">Say hi</a></div></div>';
    document.title = 'About · SEND IT!';
  }

  // Borrowed from Outer Sunset Today and Community Supplies, and checked against what a kickstarter needs to say.
  function legal() {
    function list(items) { return '<ul>' + items.map(function (t) { return '<li>' + t + '</li>'; }).join('') + '</ul>'; }
    app.innerHTML = '<div class="page legal"><h1>Privacy &amp; Terms</h1>' +
      '<p class="note lang-note">This page is in English for now.</p>' +
      '<p>SEND IT! is run by people who live in the Sunset. These are written to be read by neighbors, not only lawyers.</p>' +
      '<h2>What SEND IT! is</h2>' +
      '<p>A bulletin board. A neighbor floats a project and says what it takes. Other neighbors count themselves in. SEND IT! is not a party to anything neighbors arrange with each other.</p>' +
      '<p><b>No money moves here.</b> We don\'t process payments, hold funds, or take a cut. A pledge, a ticket, or a subscription is a promise between a neighbor and the person who floated the project, and they arrange it directly.</p>' +
      '<h2>Privacy</h2>' + list([
        'We don\'t sell or share your data.',
        'We don\'t use tracking cookies. Your browser keeps a small private key so you can take your name off a project, or see who is in on one you floated.',
        'When you count yourself in, your name, how to reach you, and anything you offered go to the neighbor who floated that project and to the stewards. Nobody else sees them. The public only sees a count.',
        'When you float a project, the project and your first name are public. How to reach you stays with the stewards.',
        'If you tick the box, your project and first name are also listed in the neighborhood commons (Knowy) so other local tools can find it.',
        'When you float a project, its title and description are sent to Knowy so it can suggest who to talk to.',
        'We email you only what you\'d expect: news about a project you\'re in on, and, if you asked, a note when neighbors float something new. Every one of those notes has a one-click way out.',
        'If you floated a project, you\'ll get the names and contact details of the neighbors who are in. Use them for that project and nothing else.',
        'The site runs on other companies\' infrastructure (Supabase, Vercel, Resend, Google Fonts). We take reasonable care, and can\'t promise perfect security.',
        'You can ask us to delete your information at any time.',
        'This site is for people 18 and older.',
      ]) +
      '<h2>If you float a project</h2>' + list([
        'Say what it really is, and what backing it means.',
        'If it reaches its number, follow through in good faith, and get in touch with everyone who is in.',
        'If it can\'t happen after all, tell them plainly, and return anything they gave you.',
        'You are responsible for your own project: permits, safety, insurance, taxes, and any money you collect.',
        'A steward decides what goes on the board, and can take a project down.',
      ]) +
      '<h2>If you count yourself in</h2>' + list([
        'It\'s a good-faith yes, not a purchase or a contract. Say yes when you mean it, and take your name off if things change.',
        'Projects are neighbors\' own. We don\'t vet, endorse, insure, or guarantee them, and some won\'t happen.',
        'You take part at your own risk, and you are responsible for your own safety when you meet up.',
      ]) +
      '<h2>What doesn\'t belong here</h2>' +
      '<p>Anything illegal or unsafe. Investments, loans, or raffles. Anything hateful, or aimed at a neighbor. Fundraising for a candidate or a campaign.</p>' +
      '<h2>Terms of use</h2>' + list([
        'Please use this site with care and respect for your neighbors.',
        'You own what you post. By posting, you let us show it here so the site can work. We may remove things that don\'t belong.',
        'SEND IT!, its stewards and its volunteers accept no liability for what happens in and around this tool, or in any project or arrangement between neighbors. The site is provided as it is.',
        'This site is operated in California, USA, and any disputes are subject to its laws.',
        'We may update these terms if needed, but we\'ll keep them simple and human.',
      ]) +
      '<h2>Community care</h2>' +
      '<p>Things don\'t always go perfectly. If a misunderstanding or a conflict comes up, the stewards are happy to help neighbors talk it through and find repair.</p>' +
      '<h2>Questions?</h2><p><a href="/contact">Say hi.</a> It goes to Josh.</p></div>';
    document.title = 'Privacy & Terms · SEND IT!';
  }
  function contact() {
    app.innerHTML = '<form class="form" id="contact" novalidate><h1>Contact</h1>' +
      '<p class="hint">This goes straight to Josh.</p>' +
      '<label class="f">Your name<input type="text" name="name" maxlength="60" required autocomplete="name" value="' + esc(state.me.name || '') + '"></label>' +
      '<label class="f">Email or phone<input type="text" name="reach" maxlength="80" required value="' + esc(state.me.reach || '') + '"></label>' +
      '<label class="f">What\'s up?<textarea name="message" maxlength="2000" required></textarea></label>' +
      '<p class="err" role="alert" hidden></p>' +
      '<div class="row"><button class="btn btn-go" type="submit">Send</button></div></form>';
    document.title = 'Contact · SEND IT!';
  }

  // One click out of the list, from the link at the bottom of a note.
  function unsubscribeView() {
    var t = new URLSearchParams(location.search).get('t') || '';
    app.innerHTML = '<p class="detail" role="status">Taking you off the list…</p>';
    call('unsubscribe', { p_token: t }).then(function () {
      app.innerHTML = '<div class="gift"><h1>You are off the list.</h1><p class="detail">No more notes about new projects. Anything you counted yourself in on still stands.</p><div class="row"><a class="btn btn-ink" href="/">Back to the board</a></div></div>';
    }, function () {
      app.innerHTML = '<div class="gift"><h1>That link did not work.</h1><p class="detail">Reply to any note from us and a steward will take you off by hand.</p><div class="row"><a class="btn btn-ink" href="/">Back to the board</a></div></div>';
    });
  }

  function view() {
    var p = location.pathname;
    return p === '/' || p === '/index.html' ? 'home' : p === '/float' ? 'float' : p.indexOf('/gift/') === 0 ? 'gift' : p.indexOf('/mine/') === 0 ? 'mine' : p === '/unsubscribe' ? 'unsubscribe' : p === '/about' ? 'about' : p === '/contact' ? 'contact' : p === '/privacy' ? 'legal' : 'project';
  }
  function render() {
    var v = view(), p = location.pathname;
    roleBtn.textContent = steward() ? 'Steward sign out' : 'Steward sign in';
    document.body.dataset.view = v;
    closeMenu();
    if (v === 'about') return about();
    if (v === 'contact') return contact();
    if (v === 'legal') return legal();
    if (!board) { app.innerHTML = '<p class="detail" role="status">Paddling out…</p>'; return; }
    if (v === 'project') project(decodeURIComponent(p.slice(1)));
    else if (v === 'float') floatForm();
    else if (v === 'gift') gift(decodeURIComponent(p.slice(6)));
    else if (v === 'mine') mineView(decodeURIComponent(p.slice(6)));
    else if (v === 'unsubscribe') unsubscribeView();
    else if (v === 'about') about();
    else if (v === 'contact') contact();
    else home();
  }
  function route() {
    var here = location.pathname, v = view();
    render(); window.scrollTo(0, 0); app.focus({ preventScroll: true });
    // Counts move while you are away: pick up the latest whenever you come back to the board or a project.
    if (v === 'home' || v === 'project' || v === 'mine') load().then(function () { if (location.pathname === here && !dlg.open) render(); });
  }
  window.addEventListener('popstate', function () { if (dlg.open) dlg.close(); route(); });
  // Links inside the site change the page without a reload.
  document.addEventListener('click', function (e) {
    if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var a = e.target.closest('a[href^="/"]');
    if (!a || a.target || a.hasAttribute('download')) return;
    e.preventDefault();
    go(a.getAttribute('href'));
  });
  // Old links looked like /#/p/bread. Send them to the new address.
  function oldLink() {
    var m = location.hash.match(/^#\/(p\/|gift\/)?(.*)$/);
    if (!m) return false;
    history.replaceState(null, '', m[1] === 'p/' ? '/' + m[2] : m[1] === 'gift/' ? '/gift/' + m[2] : m[2] === 'float' ? '/float' : '/');
    return true;
  }
  window.addEventListener('hashchange', function () { if (oldLink()) route(); });
  oldLink();
  setLang(lang);
  translate(document.body);
  render();
  reload();
})();
