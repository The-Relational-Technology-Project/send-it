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

  // ---- Projects ----
  function all() {
    return window.SEED.concat(state.mine).map(function (p) {
      var count = (p.count || 0) + (state.backed[p.id] ? 1 : 0);
      var status = p.pending ? 'pending' : (p.live || state.live[p.id]) && count >= p.goal ? 'live' : count >= p.goal ? 'sent' : 'building';
      return Object.assign({}, p, { count: count, status: status, mineBacked: !!state.backed[p.id] });
    });
  }
  function find(id) { return all().filter(function (p) { return p.id === id; })[0]; }
  function toGo(p) { return Math.max(0, p.goal - p.count); }

  function sea(p, big) {
    var pct = Math.max(7, Math.min(100, Math.round((p.count / p.goal) * 100)) * 0.9);
    var stamp = p.status === 'live' ? '<span class="stamp stamp-live">LIVE</span>' : p.status === 'sent' ? '<span class="stamp">SENT</span>' : '';
    return '<span class="sea c-' + esc(p.color) + (big ? ' sea-big' : '') + '">' +
      '<span class="water" style="--p:' + pct + '"></span>' +
      '<span class="tally"><b>' + p.count + ' <small>of ' + p.goal + '</small></b><span>' + esc(p.unit) + '</span></span>' +
      stamp + '</span>';
  }

  function statusLine(p) {
    if (p.status === 'live') return 'Out there now. ' + p.count + ' in.';
    if (p.status === 'sent') return 'Sent. Details going out to backers.';
    var n = toGo(p);
    return n + ' more and it goes';
  }

  function backBtn(p, wide) {
    if (p.status === 'pending') return '';
    if (p.mineBacked) return '<span class="btn btn-in' + (wide ? ' btn-wide' : '') + '">You\'re in</span>';
    var label = p.status === 'building' ? "I'm in" : 'Join in';
    return '<button class="btn btn-go' + (wide ? ' btn-wide' : '') + '" data-back="' + esc(p.id) + '" type="button">' + label + '</button>';
  }

  function card(p) {
    return '<article class="card">' + sea(p) +
      '<div class="card-body">' +
      '<h3><a href="#/p/' + esc(p.id) + '">' + esc(p.title) + '</a></h3>' +
      '<p>' + esc(p.blurb) + '</p>' +
      '<p class="by"><span class="dot" aria-hidden="true">' + esc(initials(p.by)) + '</span>Floated by ' + esc(p.by) + '</p>' +
      '<div class="card-foot"><span class="left">' + esc(statusLine(p)) + '</span>' + backBtn(p) + '</div>' +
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
    return all().filter(function (p) { return p.id !== id && p.status !== 'pending' && !p.mineBacked; })
      .sort(function (a, b) {
        var ab = a.status === 'building' ? 0 : 1, bb = b.status === 'building' ? 0 : 1;
        return ab - bb || (b.count / b.goal) - (a.count / a.goal);
      }).slice(0, n);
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
        '<p>' + (steward ? 'Say yes and it goes up on the board.' : 'It goes up as soon as a steward says yes.') + '</p></div><div class="queue">' +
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
      html += '<section class="band" aria-labelledby="h-s"><div class="sec-head"><h2 id="h-s">Sent</h2><p>Enough neighbors said yes. These are happening.</p></div>' +
        '<div class="grid">' + going.map(function (p) {
          var extra = steward && p.status === 'sent' ? '<div class="card-body" style="padding-top:0"><button class="btn btn-plain" style="position:relative;z-index:1" type="button" data-live="' + esc(p.id) + '">Mark as live</button></div>' : '';
          return card(p).replace('</article>', extra + '</article>');
        }).join('') + '</div></section>';
    }
    app.innerHTML = html;
    document.title = 'SEND IT! A neighborhood kickstarter for the Sunset';
  }

  function project(id) {
    var p = find(id);
    if (!p) { location.hash = '#/'; return; }
    var ways = ['Count me in'];
    if (p.ways && p.ways.money) ways.push('Chip in');
    if (p.ways && p.ways.help) ways.push('Lend a hand');
    var rest = others(p.id, 3);
    var mine = state.backed[p.id];
    app.innerHTML = '<a class="back-link" href="#/">&larr; All projects</a>' +
      '<article class="proj"><div class="card">' + sea(p, true) + '</div>' +
      '<div class="proj-main"><h1>' + esc(p.title) + '</h1>' +
      '<p class="by"><span class="dot" aria-hidden="true">' + esc(initials(p.by)) + '</span>Floated by ' + esc(p.by) + '</p>' +
      '<p class="detail">' + esc(p.detail || p.blurb) + '</p>' +
      '<p class="left">' + esc(statusLine(p)) + '</p>' +
      (p.status === 'pending' ? '<p class="note">Waiting on a steward. Not on the board yet.</p>' :
        '<ul class="ways" aria-label="Ways to back this">' + ways.map(function (w) { return '<li>' + w + '</li>'; }).join('') + '</ul>' +
        (mine ? '<p class="note">You\'re in as ' + esc(mine.name) + (mine.pledge ? ', with $' + esc(mine.pledge) + ' pledged' : '') + (mine.help ? ', and you offered a hand' : '') +
          '. ' + esc(p.by) + ' will be in touch when it goes. <button class="link" type="button" data-unback="' + esc(p.id) + '">Take my name off</button></p>' : '') +
        '<div class="row">' + backBtn(p) + '<button class="btn" type="button" data-share="' + esc(p.id) + '">Pass it on</button></div>') +
      '</div></article>' +
      (rest.length ? '<section class="sec"><div class="sec-head"><h2>Also building</h2><p>Other things neighbors are trying to get going.</p></div><div class="grid">' +
        rest.map(card).join('') + '</div></section>' : '');
    document.title = p.title + ' · SEND IT!';
  }

  function floatForm() {
    app.innerHTML = '<a class="back-link" href="#/">&larr; All projects</a>' +
      '<form class="form" id="float" novalidate><h1>Float a project</h1>' +
      '<p class="hint">Anything you would do if enough neighbors were in. A steward reads it, then it goes up.</p>' +
      '<label class="f">What is it?<input type="text" name="title" maxlength="70" required placeholder="A tool library on 46th"></label>' +
      '<label class="f">Say a little more<textarea name="blurb" maxlength="400" required placeholder="What happens, who it is for, what backing means."></textarea></label>' +
      '<div><div class="sentence"><span>It goes when</span><input type="number" name="goal" min="2" max="5000" required inputmode="numeric" aria-label="How many" placeholder="20">' +
      '<input type="text" name="unit" maxlength="40" required aria-label="Who you need" placeholder="neighbors would come"></div>' +
      '<p class="hint">Set it at the number that makes it worth doing. Small is fine.</p></div>' +
      '<fieldset style="border:0;padding:0;margin:0"><legend style="font-weight:600;padding:0">Backers can also</legend>' +
      '<label class="check"><input type="checkbox" name="money">Pledge money. Nothing is charged here, you settle up yourselves.</label>' +
      '<label class="check"><input type="checkbox" name="help" checked>Offer a hand</label></fieldset>' +
      '<div class="two"><label class="f">Your name<input type="text" name="by" maxlength="40" required autocomplete="name" value="' + esc(state.me.name || '') + '"></label>' +
      '<label class="f">How to reach you<input type="text" name="reach" maxlength="80" required placeholder="Email or phone" value="' + esc(state.me.reach || '') + '"></label></div>' +
      '<p class="err" role="alert" hidden></p>' +
      '<div class="row"><button class="btn btn-go" type="submit">Send to a steward</button><a class="btn btn-plain" href="#/">Never mind</a></div></form>';
    document.title = 'Float a project · SEND IT!';
  }

  // ---- Backing ----
  function openBack(id) {
    var p = find(id);
    if (!p) return;
    dlg.innerHTML = '<form class="dlg-pad" id="back" novalidate><h2 id="dlg-title">Count me in</h2>' +
      '<p><strong>' + esc(p.title) + '.</strong> ' + esc(p.by) + ' sees your name and how to reach you. Nobody else does.</p>' +
      '<label class="f">Your name<input type="text" name="name" maxlength="40" required autocomplete="name" value="' + esc(state.me.name || '') + '"></label>' +
      '<label class="f">How to reach you <small>Email or phone, so ' + esc(p.by) + ' can tell you when it goes.</small>' +
      '<input type="text" name="reach" maxlength="80" required value="' + esc(state.me.reach || '') + '"></label>' +
      (p.ways && p.ways.money ? '<label class="f">Chip in, if you want <small>A pledge in dollars. Nothing is charged here.</small><input type="number" name="pledge" min="0" max="10000" inputmode="numeric" placeholder="0"></label>' : '') +
      (p.ways && p.ways.help ? '<label class="check"><input type="checkbox" name="help">I can lend a hand' + (p.helpHint ? ' (' + esc(p.helpHint) + ')' : '') + '</label>' : '') +
      '<p class="err" role="alert" hidden></p>' +
      '<div class="row"><button class="btn btn-go" type="submit">I\'m in</button><button class="btn btn-plain" type="button" data-close>Not now</button></div>' +
      '<input type="hidden" name="id" value="' + esc(p.id) + '"></form>';
    dlg.showModal();
  }

  function backed(id) {
    var p = find(id);
    var justSent = p.count === p.goal;
    var rest = others(id, 3);
    dlg.innerHTML = '<div class="dlg-pad">' +
      (justSent ? '<h2 class="big" id="dlg-title">SEND IT!</h2><p><strong>You were number ' + p.goal + '.</strong> ' + esc(p.title) + ' is going. ' + esc(p.by) + ' will be in touch.</p>'
        : p.status === 'building' ? '<h2 id="dlg-title">You\'re in.</h2><p><strong>' + toGo(p) + ' more ' + esc(p.unit) + '</strong> and it goes. The fastest way there is telling the neighbor you would do it with.</p>'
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
    var t = e.target.closest('[data-back],[data-share],[data-close],[data-unback],[data-approve],[data-pass],[data-live]');
    if (!t) return;
    if (t.dataset.back) openBack(t.dataset.back);
    else if (t.dataset.share) share(t.dataset.share, t);
    else if ('close' in t.dataset) { dlg.close(); }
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
      state.backed[d.id] = { name: d.name, reach: d.reach, pledge: Number(d.pledge) > 0 ? Math.round(Number(d.pledge)) : 0, help: d.help === 'on', at: Date.now() };
      commit();
      backed(d.id);
    } else if (fid === 'float') {
      var goal = parseInt(d.goal, 10);
      if (!d.title || !d.blurb || !d.unit || !d.by || !d.reach) return fail(f, 'Fill in each part, then send it.');
      if (!(goal >= 2 && goal <= 5000)) return fail(f, 'Pick a number of neighbors between 2 and 5000.');
      var colors = ['kelp', 'sun', 'poppy', 'ink'];
      state.me = { name: d.by, reach: d.reach };
      state.mine.push({
        id: 'm' + Date.now().toString(36), title: d.title, blurb: d.blurb, detail: d.blurb, by: d.by, reach: d.reach,
        unit: d.unit, goal: goal, count: 0, color: colors[state.mine.length % colors.length], pending: true,
        ways: { money: d.money === 'on', help: d.help === 'on' },
      });
      commit();
      location.hash = '#/';
    }
  });

  roleBtn.addEventListener('click', function () {
    state.role = state.role === 'steward' ? 'neighbor' : 'steward';
    commit(); render();
  });

  function render() {
    var h = location.hash || '#/';
    roleBtn.textContent = state.role === 'steward' ? 'Viewing as a steward. Switch to neighbor' : 'Steward view';
    if (h.indexOf('#/p/') === 0) project(decodeURIComponent(h.slice(4)));
    else if (h === '#/float') floatForm();
    else home();
  }
  window.addEventListener('hashchange', function () { if (dlg.open) dlg.close(); render(); window.scrollTo(0, 0); app.focus({ preventScroll: true }); });
  render();
})();
