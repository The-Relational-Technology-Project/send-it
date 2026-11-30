/* SEND IT! No build step, no backend yet. State lives in localStorage.
   The seam for a real backend is the `store` object below: load() and save(). */
(function () {
  'use strict';

  var KEY = 'sendit.v1';
  var app = document.getElementById('app');
  var dlg = document.getElementById('dlg');
  var roleBtn = document.getElementById('role');

  var store = {
    load: function () {
      try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; }
    },
    save: function (s) {
      try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* private mode: keep going in memory */ }
    },
  };
  var state = Object.assign({ mine: [], backed: {}, live: {}, me: {}, role: 'neighbor' }, store.load());
  function commit() { store.save(state); }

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
    return new Date(+p[0], p[1] - 1, +p[2]).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  }

  // ---- Projects ----
  function all() {
    return window.SEED.concat(state.mine).map(function (p) {
      var count = (p.count || 0) + (state.backed[p.id] ? 1 : 0);
      var status = p.pending ? 'pending' : (p.live || state.live[p.id]) && count >= p.goal ? 'live' : count >= p.goal ? 'sent' : p.until && p.until < today() ? 'missed' : 'building';
      return Object.assign({}, p, { count: count, status: status, mineBacked: !!state.backed[p.id] });
    });
  }
  function find(id) { return all().filter(function (p) { return p.id === id; })[0]; }
  function toGo(p) { return Math.max(0, p.goal - p.count); }

  // The project name is the star: big type on a flat block of color. No motion.
  function poster(p, inner) {
    var stamp = p.status === 'live' ? '<span class="stamp stamp-live">LIVE</span>' : p.status === 'sent' ? '<span class="stamp">SENT</span>' : flag(p);
    return '<div class="poster c-' + esc(p.color) + '">' + inner + stamp + '</div>';
  }
  function meter(p) {
    var pct = Math.min(100, Math.round((p.count / p.goal) * 100));
    return '<div class="meter c-' + esc(p.color) + '"><div class="bar" role="img" aria-label="' + p.count + ' of ' + p.goal + '"><i style="width:' + pct + '%"></i></div>' +
      (p.count ? '<p><b>' + p.count + '</b> of ' + p.goal + ' ' + esc(p.unit) + '</p>' : '<p><b>Be first.</b> Needs ' + p.goal + ' ' + esc(p.unit) + '</p>') + '</div>';
  }

  function daysLeft(p) {
    if (!p.until) return null;
    var a = p.until.split('-'), t = new Date(); t.setHours(0, 0, 0, 0);
    return Math.max(0, Math.round((new Date(+a[0], a[1] - 1, +a[2]) - t) / 864e5));
  }
  // The three numbers, big: who is in, how far to go, how long is left.
  function stats(p) {
    var d = daysLeft(p), cells = [[p.count, 'in']];
    if (p.status === 'building') { cells.push([toGo(p), 'to go']); if (d !== null) cells.push([d, d === 1 ? 'day left' : 'days left']); }
    else cells.push([p.goal, 'needed']);
    return '<div class="stats">' + cells.map(function (c) { return '<div><b>' + c[0] + '</b><span>' + c[1] + '</span></div>'; }).join('') + '</div>';
  }
  function flag(p) {
    if (p.status !== 'building' || !p.count) return '';
    var d = daysLeft(p);
    if (toGo(p) <= Math.max(1, p.goal * 0.25)) return '<span class="stamp stamp-live">Almost there</span>';
    if (d !== null && d <= 7) return '<span class="stamp">Last days</span>';
    return '';
  }

  function statusLine(p) {
    if (p.status === 'live') return 'Out there now. ' + p.count + ' in.';
    if (p.status === 'sent') return 'Sent. Details going out to backers.';
    if (p.status === 'missed') return 'Did not reach ' + p.goal + ' this time.';
    if (p.status === 'pending') return 'Waiting on a steward.';
    return toGo(p) + ' more' + (p.until ? ' by ' + day(p.until) : '') + ' and it goes';
  }

  function backBtn(p, wide) {
    if (p.status === 'pending' || p.status === 'missed') return '';
    if (p.mineBacked) return '<span class="btn btn-in' + (wide ? ' btn-wide' : '') + '">You\'re in</span>';
    var label = p.status === 'building' ? "I'm in" : 'Join in';
    return '<button class="btn btn-go' + (wide ? ' btn-wide' : '') + '" data-back="' + esc(p.id) + '" type="button">' + label + '</button>';
  }

  function card(p) {
    return '<article class="card">' +
      poster(p, '<h3 class="name"><a href="#/p/' + esc(p.id) + '">' + esc(p.title) + '</a></h3>') +
      '<div class="card-body">' +
      '<p>' + esc(p.blurb) + '</p>' +
      meter(p) +
      '<div class="card-foot"><span class="left">' + esc(statusLine(p)) + '</span>' + backBtn(p) + '</div>' +
      '<p class="by"><span class="dot" aria-hidden="true">' + esc(initials(p.by)) + '</span>Floated by ' + esc(p.by) + '</p>' +
      '</div></article>';
  }

  function mini(list) {
    return '<ul class="mini">' + list.map(function (p) {
      return '<li><a class="c-' + esc(p.color) + '" href="#/p/' + esc(p.id) + '"><i></i><div><b>' + esc(p.title) + '</b><span>' +
        esc(p.status === 'building' ? toGo(p) + ' more ' + p.unit : statusLine(p)) + '</span></div><em>' + p.count + ' / ' + p.goal + '</em></a></li>';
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

  // ---- Where to find each other ----
  // Read live from the Outer Sunset commons (knowy.org), never copied. Its rules: credit each
  // record's source on screen and say how fresh it is. The text is data from elsewhere: always escaped.
  var events = null;
  function nearby() {
    if (!document.getElementById('nearby')) return;
    if (!events) {
      events = fetch('https://knowy.org/records.json?kind=event&upcoming=1&limit=30')
        .then(function (r) { return r.json(); })
        .then(function (d) {
          var seen = {}, t = today();
          return (d.records || []).filter(function (r) {
            var k = String(r.title).toLowerCase() + r.date;
            if (!r.title || !r.date || r.date < t || seen[k] || r.suspicious) return false;
            return (seen[k] = true);
          }).slice(0, 4);
        }).catch(function () { return []; });
    }
    events.then(function (list) {
      var el = document.getElementById('nearby');
      if (!el || !list.length) return;
      var fresh = list[0].fetched_at ? day(list[0].fetched_at) : '';
      el.innerHTML = '<div class="sec-head"><h2>Out and about</h2><p>Where to run into the neighbors you are doing this with.</p></div><ul class="mini">' +
        list.map(function (r) {
          var when = day(r.date) + (r.start ? ', ' + new Date(r.start).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) : '');
          var href = /^https?:\/\//.test(r.url || '') ? r.url : 'https://knowy.org';
          return '<li><a class="c-kelp" href="' + esc(href) + '" rel="noopener"><i></i><div><b>' + esc(r.title) + '</b><span>' +
            esc(r.location || '') + ' · from ' + esc(r.source && r.source.name || 'a neighbor') + '</span></div><em>' + esc(when) + '</em></a></li>';
        }).join('') + '</ul><p class="quiet" style="margin-top:10px">Via Knowy Plover, Outer Sunset neighbors' + (fresh ? ', as of ' + esc(fresh) : '') +
        '. <a href="https://knowy.org/sources">Sources</a></p>';
      el.hidden = false;
    });
  }

  // ---- Views ----
  function home() {
    var ps = all();
    var building = ps.filter(function (p) { return p.status === 'building'; })
      .sort(function (a, b) { return (b.count / b.goal) - (a.count / a.goal); });
    var going = ps.filter(function (p) { return p.status === 'live' || p.status === 'sent'; })
      .sort(function (a, b) { return (a.status === 'live' ? 0 : 1) - (b.status === 'live' ? 0 : 1); });
    var pending = ps.filter(function (p) { return p.status === 'pending'; });
    var steward = state.role === 'steward';

    var html = '';
    if (pending.length) {
      html += '<section class="sec"><div class="sec-head"><h2>' + (steward ? 'Waiting on you' : 'Yours, waiting on a steward') + '</h2>' +
        '<p>' + (steward ? 'Have a quick chat with them first. Then say yes and it goes up.' : 'A steward will reach out for a quick chat, then it goes up.') + '</p></div><div class="queue">' +
        pending.map(function (p) {
          return '<div class="q"><h3>' + esc(p.title) + '</h3><p>' + esc(p.blurb) + '</p>' +
            '<p class="by"><span class="dot" aria-hidden="true">' + esc(initials(p.by)) + '</span>' + esc(p.by) + ' needs ' + p.goal + ' ' + esc(p.unit) +
            (p.reach ? ' · ' + esc(p.reach) : '') + '</p>' +
            (steward ? '<div class="row"><button class="btn btn-go" type="button" data-approve="' + esc(p.id) + '">Yes, put it up</button>' +
              '<button class="btn btn-plain" type="button" data-pass="' + esc(p.id) + '">Not this one</button></div>' : '') +
            '</div>';
        }).join('') + '</div></section>';
    }

    html += '<section class="sec" aria-labelledby="h-b"><div class="sec-head"><h2 id="h-b">Building</h2><p>Count yourself in. It only happens if enough of us do.</p></div>' +
      (building.length ? '<div class="grid">' + building.map(card).join('') + '</div>'
        : '<p class="empty">Nothing building right now. Float the first one.</p>') + '</section>';

    if (going.length) {
      html += '<section class="sec" aria-labelledby="h-s"><div class="sec-head"><h2 id="h-s">Sent</h2><p>Enough neighbors said yes. These are happening.</p></div>' +
        '<div class="grid">' + going.map(function (p) {
          var extra = steward && p.status === 'sent' ? '<div class="card-body" style="padding-top:0"><button class="btn btn-plain" style="position:relative;z-index:1" type="button" data-live="' + esc(p.id) + '">Mark as live</button></div>' : '';
          return card(p).replace('</article>', extra + '</article>');
        }).join('') + '</div></section>';
    }
    html += '<section class="sec" id="nearby" hidden></section>';
    app.innerHTML = html;
    nearby();
    document.title = 'SEND IT! A neighborhood kickstarter for the Sunset';
  }

  function project(id) {
    var p = find(id);
    if (!p) { location.hash = '#/'; return; }
    var ways = [['', 'Count me in', 'Add your name. This is what moves the number.']];
    if (p.ways && p.ways.money) ways.push(['money', 'Chip in', 'Pledge a few dollars to help it start. Nothing is charged here.']);
    if (p.ways && p.ways.help) ways.push(['help', 'Lend a hand', p.helpHint ? p.helpHint.charAt(0).toUpperCase() + p.helpHint.slice(1) + '.' : 'Offer your time or what you have.']);
    var rest = others(p.id, 3);
    var mine = state.backed[p.id];
    app.innerHTML = '<a class="back-link" href="#/">&larr; All projects</a>' +
      '<article class="proj"><div class="card">' + poster(p, '<h1 class="name">' + esc(p.title) + '</h1>') +
      '<div class="card-body">' + stats(p) + meter(p) +
      (p.status === 'building' ? '<p class="allor"><b>All or nothing.</b> It only happens if ' + p.goal + ' are in' + (p.until ? ' by ' + day(p.until) : '') + '.</p>'
        : '<p class="left">' + esc(statusLine(p)) + '</p>') + '</div></div>' +
      '<div class="proj-main">' +
      '<p class="by"><span class="dot" aria-hidden="true">' + esc(initials(p.by)) + '</span>Floated by ' + esc(p.by) + '</p>' +
      '<p class="detail">' + esc(p.detail || p.blurb) + '</p>' +
      (p.status === 'building' ? '<p class="hint">When it goes, ' + esc(p.by) + ' gets in touch with everyone who is in and you sort out the details together.</p>' : '') +
      (p.status === 'pending' ? '<p class="note">Not on the board yet.</p>' : p.status === 'missed' ? '' :
        (mine ? '' : '<div class="tiers"><h2 class="label">Ways in</h2>' + ways.map(function (w) {
          return '<button class="tier" type="button" data-back="' + esc(p.id) + '" data-way="' + w[0] + '"><b>' + w[1] + '</b><span>' + esc(w[2]) + '</span></button>';
        }).join('') + '</div>') +
        (mine ? '<p class="note">You\'re in as ' + esc(mine.name) + (mine.pledge ? ', with $' + esc(mine.pledge) + ' pledged' : '') + (mine.help ? ', and you offered a hand' : '') +
          '. ' + esc(p.by) + ' will be in touch when it goes. <button class="link" type="button" data-unback="' + esc(p.id) + '">Take my name off</button></p>' : '') +
        '<div class="row act">' + backBtn(p) + '<button class="btn" type="button" data-share="' + esc(p.id) + '">Pass it on</button>' +
        '<button class="btn btn-plain" type="button" data-print>Print a flyer</button></div>') +
      '<div class="print-only"><p class="flyer-cta">Count yourself in:</p><p class="flyer-url">' + esc(location.host + location.pathname + '#/p/' + p.id) + '</p>' +
      (rest.length ? '<p class="left">Also building in the Sunset</p>' + mini(rest) : '') +
      '<p class="quiet">SEND IT! A neighborhood kickstarter for the Sunset.</p></div>' +
      '</div></article>' +
      (rest.length ? '<section class="sec"><div class="sec-head"><h2>Also building</h2><p>Other things neighbors are trying to get going.</p></div><div class="grid">' +
        rest.map(card).join('') + '</div></section>' : '');
    document.title = p.title + ' · SEND IT!';
  }

  function floatForm() {
    app.innerHTML = '<a class="back-link" href="#/">&larr; All projects</a>' +
      '<form class="form" id="float" novalidate><h1>Float a project</h1>' +
      '<div class="card preview" aria-hidden="true"><div class="poster c-kelp"><p class="name" id="pv-name">Your project</p></div>' +
      '<div class="card-body"><p id="pv-need"><b>Be first.</b> Needs 20 neighbors</p></div></div>' +
      '<p class="hint">Anything you would do if enough neighbors were in. Small is the point: five people on a porch counts. A steward reaches out for a quick chat, then it goes up.</p>' +
      '<label class="f">What is it?<input type="text" name="title" maxlength="70" required placeholder="A tool library on 46th"></label>' +
      '<label class="f">Say a little more<textarea name="blurb" maxlength="400" required placeholder="What happens, who it is for, what backing means."></textarea></label>' +
      '<div><div class="sentence"><span>It goes when</span><input type="number" name="goal" min="2" max="5000" required inputmode="numeric" aria-label="How many" placeholder="20">' +
      '<input type="text" name="unit" maxlength="40" required aria-label="Who you need" placeholder="neighbors would come"></div>' +
      '<p class="hint">Set it at the number that makes it worth doing.</p></div>' +
      '<label class="f">Count by <small>A date gets people to say yes. A month is plenty.</small><input type="date" name="until" required min="' + today() + '" value="' + plus(30) + '" max="' + plus(120) + '"></label>' +
      '<fieldset style="border:0;padding:0;margin:0"><legend style="font-weight:600;padding:0">Backers can also</legend>' +
      '<label class="check"><input type="checkbox" name="money">Pledge money. Nothing is charged here, you settle up yourselves.</label>' +
      '<label class="check"><input type="checkbox" name="help" checked>Offer a hand</label></fieldset>' +
      '<div class="two"><label class="f">Your name<input type="text" name="by" maxlength="40" required autocomplete="name" value="' + esc(state.me.name || '') + '"></label>' +
      '<label class="f">How to reach you<input type="text" name="reach" maxlength="80" required placeholder="Phone or email" value="' + esc(state.me.reach || '') + '"></label></div>' +
      '<p class="err" role="alert" hidden></p>' +
      '<div class="row"><button class="btn btn-go" type="submit">Send to a steward</button><a class="btn btn-plain" href="#/">Never mind</a></div></form>';
    document.title = 'Float a project · SEND IT!';
  }

  // ---- Backing ----
  function openBack(id, way) {
    var p = find(id);
    if (!p) return;
    dlg.innerHTML = '<form class="dlg-pad" id="back" novalidate><h2 id="dlg-title">Count me in</h2>' +
      '<p><strong>' + esc(p.title) + '.</strong> ' + esc(p.by) + ' sees your name and how to reach you. Nobody else does.</p>' +
      '<label class="f">Your name<input type="text" name="name" maxlength="40" required autocomplete="name" value="' + esc(state.me.name || '') + '"></label>' +
      '<label class="f">How to reach you <small>Email or phone, so ' + esc(p.by) + ' can tell you when it goes.</small>' +
      '<input type="text" name="reach" maxlength="80" required value="' + esc(state.me.reach || '') + '"></label>' +
      (p.ways && p.ways.money ? '<label class="f">Chip in, if you want <small>A pledge in dollars. Nothing is charged here.</small><input type="number" name="pledge" min="0" max="10000" inputmode="numeric" placeholder="0"></label>' : '') +
      (p.ways && p.ways.help ? '<label class="check"><input type="checkbox" name="help">I can lend a hand' + (p.helpHint ? ' (' + esc(p.helpHint) + ')' : '') + '</label>' : '') +
      '<label class="f">A note for ' + esc(p.by) + ' <small>Optional. A question, an idea, who you would bring.</small><textarea name="note" maxlength="300" style="min-height:64px"></textarea></label>' +
      '<p class="err" role="alert" hidden></p>' +
      '<div class="row"><button class="btn btn-go" type="submit">I\'m in</button><button class="btn btn-plain" type="button" data-close>Not now</button></div>' +
      '<input type="hidden" name="id" value="' + esc(p.id) + '"></form>';
    dlg.showModal();
    var f = dlg.querySelector('#back');
    if (way === 'help' && f.elements.help) f.elements.help.checked = true;
    if (way === 'money' && f.elements.pledge) f.elements.pledge.placeholder = '20';
  }

  function backed(id) {
    var p = find(id);
    var justSent = p.count === p.goal;
    var rest = others(id, 3);
    dlg.innerHTML = '<div class="dlg-pad">' +
      (justSent ? '<h2 class="big" id="dlg-title">SEND IT!</h2><p><strong>You were number ' + p.goal + '.</strong> ' + esc(p.title) + ' is going. ' + esc(p.by) + ' will be in touch.</p>'
        : p.status === 'building' ? '<h2 id="dlg-title">You\'re in.</h2><p><strong>' + toGo(p) + ' more ' + esc(p.unit) + '</strong>' + (p.until ? ' by ' + day(p.until) : '') + ' and it goes. The fastest way there is telling the neighbor you would do it with.</p>'
          : '<h2 id="dlg-title">You\'re in.</h2><p>' + esc(p.by) + ' will be in touch with the details.</p>') +
      '<div class="row"><button class="btn btn-go" type="button" data-share="' + esc(p.id) + '">Pass it on</button><button class="btn btn-plain" type="button" data-close>Done</button></div>' +
      (rest.length ? '<p class="left" style="margin-top:6px">Your neighbors are also building</p>' + mini(rest) : '') +
      '</div>';
  }

  function share(id, btn) {
    var p = find(id);
    var url = location.origin + location.pathname + '#/p/' + p.id;
    var text = p.status === 'building'
      ? p.title + '. ' + toGo(p) + ' more ' + p.unit + ' and it goes.'
      : p.title + ' is happening in the Sunset.';
    function copied() { var t = btn.textContent; btn.textContent = 'Link copied'; setTimeout(function () { btn.textContent = t; }, 1800); }
    if (navigator.share) { navigator.share({ title: 'SEND IT! ' + p.title, text: text, url: url }).catch(function () {}); }
    else if (navigator.clipboard) { navigator.clipboard.writeText(text + ' ' + url).then(copied, function () { prompt('Copy this link', url); }); }
    else { prompt('Copy this link', url); }
  }

  function fail(form, msg) { var e = form.querySelector('.err'); e.textContent = msg; e.hidden = false; }

  // ---- Events ----
  document.addEventListener('click', function (e) {
    var t = e.target.closest('[data-back],[data-share],[data-close],[data-print],[data-unback],[data-approve],[data-pass],[data-live]');
    if (!t) return;
    if (t.dataset.back) openBack(t.dataset.back, t.dataset.way);
    else if (t.dataset.share) share(t.dataset.share, t);
    else if ('close' in t.dataset) { dlg.close(); }
    else if ('print' in t.dataset) { window.print(); }
    else if (t.dataset.unback) { delete state.backed[t.dataset.unback]; commit(); render(); }
    else if (t.dataset.approve) {
      state.mine.forEach(function (p) { if (p.id === t.dataset.approve) delete p.pending; });
      commit(); render();
    }
    else if (t.dataset.pass) { state.mine = state.mine.filter(function (p) { return p.id !== t.dataset.pass; }); commit(); render(); }
    else if (t.dataset.live) { state.live[t.dataset.live] = true; commit(); render(); }
  });
  dlg.addEventListener('click', function (e) { if (e.target === dlg) dlg.close(); });
  dlg.addEventListener('close', render);

  document.addEventListener('submit', function (e) {
    var f = e.target, fid = f.getAttribute('id'); // not f.id: the back form has an input named id
    e.preventDefault();
    var d = Object.fromEntries(new FormData(f).entries());
    Object.keys(d).forEach(function (k) { d[k] = String(d[k]).trim(); });
    if (fid === 'back') {
      if (!d.name || !d.reach) return fail(f, 'A name and a way to reach you, so this is a real yes.');
      state.me = { name: d.name, reach: d.reach };
      state.backed[d.id] = { name: d.name, reach: d.reach, pledge: Number(d.pledge) > 0 ? Math.round(Number(d.pledge)) : 0, help: d.help === 'on', note: d.note || '', at: Date.now() };
      commit();
      backed(d.id);
    } else if (fid === 'float') {
      var goal = parseInt(d.goal, 10);
      if (!d.title || !d.blurb || !d.unit || !d.by || !d.reach) return fail(f, 'Fill in each part, then send it.');
      if (!(goal >= 2 && goal <= 5000)) return fail(f, 'Pick a number of neighbors between 2 and 5000.');
      if (!/^\d{4}-\d\d-\d\d$/.test(d.until) || d.until < today()) return fail(f, 'Pick a day to count by, today or later.');
      var colors = ['kelp', 'sun', 'poppy', 'ink'];
      state.me = { name: d.by, reach: d.reach };
      state.mine.push({
        id: 'm' + Date.now().toString(36), title: d.title, blurb: d.blurb, detail: d.blurb, by: d.by, reach: d.reach,
        unit: d.unit, goal: goal, until: d.until, count: 0, color: colors[state.mine.length % colors.length], pending: true,
        ways: { money: d.money === 'on', help: d.help === 'on' },
      });
      commit();
      location.hash = '#/';
    }
  });

  // The float form shows the flyer taking shape as you type.
  document.addEventListener('input', function (e) {
    var f = e.target.form;
    if (!f || f.getAttribute('id') !== 'float') return;
    document.getElementById('pv-name').textContent = f.elements.title.value.trim() || 'Your project';
    document.getElementById('pv-need').innerHTML = '<b>Be first.</b> Needs ' + esc(parseInt(f.elements.goal.value, 10) || 20) + ' ' + esc(f.elements.unit.value.trim() || 'neighbors');
  });

  roleBtn.addEventListener('click', function () {
    state.role = state.role === 'steward' ? 'neighbor' : 'steward';
    commit(); render();
  });

  function render() {
    var h = location.hash || '#/';
    roleBtn.textContent = state.role === 'steward' ? 'Viewing as a steward. Switch to neighbor' : 'Steward view';
    document.body.dataset.view = h.indexOf('#/p/') === 0 ? 'project' : h === '#/float' ? 'float' : 'home';
    if (h.indexOf('#/p/') === 0) project(decodeURIComponent(h.slice(4)));
    else if (h === '#/float') floatForm();
    else home();
  }
  window.addEventListener('hashchange', function () { if (dlg.open) dlg.close(); render(); window.scrollTo(0, 0); app.focus({ preventScroll: true }); });
  render();
})();
