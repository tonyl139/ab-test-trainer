(function () {
  'use strict';

  var C = window.COURSE;
  var KEY = 'abtrainer.v1';
  var GAP_DAYS = [0, 1, 3, 7, 16, 35];
  var XP_FIRST = 10, XP_RETRY = 5, XP_UNIT = 20, XP_REVIEW = 5;
  var RESUME_MS = 12 * 3600 * 1000;

  var ORDER = [];
  C.lessons.forEach(function (l) { l.units.forEach(function (u) { ORDER.push(u); }); });
  var CARDS = {}, ALL = [];
  ORDER.forEach(function (u) {
    C.units[u].cards.forEach(function (c) { c.unit = u; CARDS[c.id] = c; ALL.push(c); });
  });

  // ---------- storage ----------
  var S = load();
  function load() {
    var s;
    try { s = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { s = {}; }
    s.xp = s.xp || 0; s.days = s.days || []; s.cards = s.cards || {}; s.units = s.units || {};
    return s;
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }

  function today() { var d = new Date(); return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(); }
  function dayNum(n) { var y = Math.floor(n / 10000), m = Math.floor(n / 100) % 100, d = n % 100; return Math.round(new Date(y, m - 1, d).getTime() / 864e5); }
  function addDays(n) { var d = new Date(); d.setDate(d.getDate() + n); return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(); }
  function markDay() { var t = today(); if (S.days.indexOf(t) < 0) { S.days.push(t); bump('streakChip'); } }
  function streak() {
    var set = {}; S.days.forEach(function (d) { set[dayNum(d)] = 1; });
    var t = dayNum(today()), n = 0, d = set[t] ? t : t - 1;
    while (set[d]) { n++; d--; }
    return n;
  }
  function cardState(id) { return S.cards[id] || (S.cards[id] = { learnt: false, box: 0, due: 0 }); }
  function learntCount(list) { return (list || ALL).filter(function (c) { return S.cards[c.id] && S.cards[c.id].learnt; }).length; }
  function dueCards() {
    var t = today();
    return ALL.filter(function (c) { var s = S.cards[c.id]; return s && s.learnt && s.due <= t; });
  }

  // ---------- helpers ----------
  var $ = function (id) { return document.getElementById(id); };
  function esc(s) { return String(s).replace(/[&<>"]/g, function (ch) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]; }); }
  function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function bump(id) { var el = $(id); if (!el) return; el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }
  var toastT;
  function toast(msg) { var t = $('toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(function () { t.classList.remove('show'); }, 2600); }
  var STAR = '<svg viewBox="0 0 24 24"><path d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5L2.5 9.4l6.6-.9z"/></svg>';
  function stars(n, cls) { var h = ''; for (var i = 0; i < 3; i++) h += STAR.replace('<svg', '<svg class="' + (i < n ? 'on' : '') + '"' + (cls ? ' style="animation-delay:' + (300 + i * 140) + 'ms"' : '')); return h; }
  function mins(n) { return Math.max(3, Math.round(n * 0.8)); }
  function unitNew(u) { return C.units[u].cards.filter(function (c) { return !(S.cards[c.id] && S.cards[c.id].learnt); }); }

  // ---------- home ----------
  function nextUnit() {
    for (var i = 0; i < ORDER.length; i++) if (unitNew(ORDER[i]).length) return ORDER[i];
    return null;
  }
  function renderHome() {
    var total = ALL.length, n = learntCount(), pct = Math.round(n / total * 100);
    $('pct').textContent = pct + '%';
    $('count').textContent = n + ' of ' + total + ' cards learnt';
    $('heroBar').style.transform = 'scaleX(' + (n / total) + ')';
    $('xpN').textContent = S.xp;
    $('streakN').textContent = streak();

    var due = dueCards(), go = $('go'), rev = $('review');
    var r = resumable();
    if (r) {
      $('goLabel').textContent = 'Resume: ' + (r.kind === 'review' ? 'Review' : C.units[r.unit].title);
      $('goSub').textContent = 'Pick up where you left off';
      go.onclick = function () { openSession(r); };
    } else {
      var u = nextUnit();
      if (u) {
        var cnt = C.units[u].cards.length, fresh = unitNew(u).length;
        $('goLabel').textContent = (learntCount() ? 'Continue: ' : 'Start: ') + C.units[u].title;
        $('goSub').textContent = (fresh < cnt ? fresh + ' new card' + (fresh === 1 ? '' : 's') : cnt + ' cards') + ' · about ' + mins(cnt) + ' min';
        go.onclick = function () { startUnit(u); };
      } else if (due.length) {
        $('goLabel').textContent = 'Review ' + Math.min(due.length, 10) + ' cards';
        $('goSub').textContent = 'Keep it fresh · about ' + mins(Math.min(due.length, 10)) + ' min';
        go.onclick = startReview;
      } else {
        $('goLabel').textContent = 'Practise 10 random cards';
        $('goSub').textContent = 'All units done. Nothing due today.';
        go.onclick = function () { startReview(true); };
      }
    }
    var showRev = due.length && (r || nextUnit());
    rev.hidden = !showRev;
    if (showRev) {
      rev.textContent = 'Review ' + Math.min(due.length, 10) + ' due card' + (due.length === 1 ? '' : 's');
      rev.onclick = startReview;
    }

    var h = '';
    C.lessons.forEach(function (l, li) {
      h += '<section class="lesson"><h2>Lesson ' + (li + 3) + ' · ' + esc(l.title) + '</h2><div class="list">';
      l.units.forEach(function (u) {
        var unit = C.units[u], cnt = unit.cards.length, got = learntCount(unit.cards);
        var st = S.units[u] || {}, fresh = cnt - got, done = !fresh, circ = 2 * Math.PI * 17;
        var off = circ * (1 - got / cnt);
        h += '<button class="unit" data-u="' + u + '">' +
          '<div class="ring' + (done ? ' complete' : '') + '"><svg viewBox="0 0 38 38"><circle class="bg" cx="19" cy="19" r="17"/>' +
          '<circle class="fg" cx="19" cy="19" r="17" stroke-dasharray="' + circ.toFixed(1) + '" stroke-dashoffset="' + off.toFixed(1) + '"/></svg>' +
          '<span>' + (done ? '✓' : (ORDER.indexOf(u) + 1)) + '</span></div>' +
          '<div class="unit-text"><div class="unit-title">' + esc(unit.title) + '</div>' +
          '<div class="unit-meta">' + (done ? '<span class="stars">' + stars(st.stars || 0) + '</span>' : (got ? fresh + ' new card' + (fresh === 1 ? '' : 's') : cnt + ' cards') + ' · ' + mins(cnt) + ' min') + '</div></div>' +
          '<svg class="chev" viewBox="0 0 9 16"><path d="M1 1l7 7-7 7"/></svg></button>';
      });
      h += '</div></section>';
    });
    $('lessons').innerHTML = h;
  }
  $('lessons').addEventListener('click', function (e) {
    var b = e.target.closest('.unit'); if (b) startUnit(b.dataset.u);
  });

  // ---------- session ----------
  // ss = { kind:'unit'|'review', unit, learn:[ids], li, queue:[ids], done:n, total:n, misses:{}, xp, combo, t }
  var ss = null, answered = false;

  function resumable() {
    var r = S.resume;
    if (!r || Date.now() - r.t > RESUME_MS) return null;
    return r;
  }
  function persist() { if (ss) { ss.t = Date.now(); S.resume = ss; } save(); }

  function startUnit(u) {
    var r = resumable();
    if (r && r.kind === 'unit' && r.unit === u) return openSession(r);
    var ids = C.units[u].cards.map(function (c) { return c.id; });
    var fresh = unitNew(u).map(function (c) { return c.id; });
    openSession({ kind: 'unit', unit: u, learn: fresh.length ? fresh : ids, li: 0, queue: shuffle(ids), qTotal: ids.length, correct: 0, misses: {}, xp: 0, combo: 0 });
  }
  function startReview(any) {
    var pool = any === true ? shuffle(ALL).slice(0, 10) : shuffle(dueCards()).slice(0, 10);
    if (!pool.length) return toast('Nothing to review yet.');
    var ids = pool.map(function (c) { return c.id; });
    openSession({ kind: 'review', learn: [], li: 0, queue: ids, qTotal: ids.length, correct: 0, misses: {}, xp: 0, combo: 0 });
  }

  function openSession(s) {
    ss = s; persist();
    var el = $('session');
    el.hidden = false;
    requestAnimationFrame(function () { requestAnimationFrame(function () { el.classList.add('open'); }); });
    renderStep();
  }
  function closeSession(finished) {
    var el = $('session');
    if (finished) { delete S.resume; } else if (ss) { persist(); }
    ss = null; save();
    el.classList.remove('open');
    setTimeout(function () { if (!ss) { el.hidden = true; $('sBody').innerHTML = ''; $('sFoot').innerHTML = ''; } }, 450);
    renderHome();
    if (!finished) toast('Saved. Tap Resume to carry on.');
  }
  $('close').addEventListener('click', function () { closeSession(false); });

  function progress() {
    var tot = ss.learn.length + ss.qTotal;
    var done = ss.li + ss.correct;
    $('sBar').style.transform = 'scaleX(' + (tot ? done / tot : 0) + ')';
    $('sXp').textContent = '+' + ss.xp + ' XP';
  }

  function renderStep() {
    answered = false;
    progress();
    if (ss.li < ss.learn.length) return renderLearn(CARDS[ss.learn[ss.li]]);
    if (ss.queue.length) return renderQuiz(CARDS[ss.queue[0]]);
    renderDone();
  }

  function renderLearn(c) {
    var n = ss.li + 1, of = ss.learn.length;
    $('sBody').innerHTML =
      '<div class="phase"><span class="tag">Learn</span>' + n + ' of ' + of + '</div>' +
      '<div class="flip enter" id="flip" role="button" aria-label="Flip card"><div class="flip-inner">' +
        '<div class="face front"><div class="term">' + esc(c.front) + '</div><div class="hint">Tap to flip</div></div>' +
        '<div class="face back"><div class="small-term">' + esc(c.front) + '</div><div class="answer">' + esc(c.back) + '</div>' +
          (c.ex ? '<div class="ex"><b>e.g.</b> ' + esc(c.ex) + '</div>' : '') + '</div>' +
      '</div></div>';
    $('sFoot').innerHTML = '<button class="btn primary" id="flipBtn">Show answer</button>';
    var flip = $('flip'), btn = $('flipBtn');
    function doFlip() {
      var on = flip.classList.toggle('flipped');
      if (on && btn.dataset.next !== '1') {
        btn.dataset.next = '1';
        btn.textContent = n === of ? 'Start quiz' : 'Next card';
      }
    }
    flip.addEventListener('click', doFlip);
    btn.addEventListener('click', function () {
      if (btn.dataset.next !== '1') return doFlip();
      ss.li++; persist(); renderStep();
    });
  }

  function renderQuiz(c) {
    var opts = shuffle(c.opts.map(function (t, i) { return { t: t, ok: i === 0 }; }));
    var first = !ss.misses[c.id];
    $('sBody').innerHTML =
      '<div class="phase"><span class="tag">' + (ss.kind === 'review' ? 'Review' : 'Quiz') + '</span>' +
        (ss.correct + 1) + ' of ' + ss.qTotal + (first ? '' : ' · try again') +
        (ss.combo >= 2 ? '<span class="combo">' + ss.combo + ' in a row</span>' : '') + '</div>' +
      '<div class="enter"><h2 class="question">' + esc(c.q) + '</h2><div class="opts">' +
        opts.map(function (o, i) { return '<button class="opt" data-i="' + i + '">' + esc(o.t) + '</button>'; }).join('') +
      '</div></div>';
    $('sFoot').innerHTML = '';
    var btns = $('sBody').querySelectorAll('.opt');
    Array.prototype.forEach.call(btns, function (b) {
      b.addEventListener('click', function () {
        if (answered) return;
        answered = true;
        var pick = opts[+b.dataset.i];
        Array.prototype.forEach.call(btns, function (x, i) {
          if (opts[i].ok) x.classList.add('right');
          else if (x === b) x.classList.add('wrong');
          else x.classList.add('dim');
        });
        answer(c, pick.ok, first);
      });
    });
  }

  function answer(c, ok, first) {
    var st = cardState(c.id);
    markDay();
    ss.queue.shift();
    var gain = 0;
    if (ok) {
      ss.correct++; ss.combo++;
      if (ss.kind === 'review') {
        gain = XP_REVIEW;
        if (first) st.box = Math.min(st.box + 1, GAP_DAYS.length - 1); else st.box = 1;
      } else {
        gain = first ? XP_FIRST : XP_RETRY;
        st.box = first ? Math.max(st.box, 1) : 0;
      }
      st.learnt = true;
      st.due = st.box ? addDays(GAP_DAYS[st.box]) : today();
    } else {
      ss.combo = 0;
      ss.misses[c.id] = (ss.misses[c.id] || 0) + 1;
      var at = Math.min(ss.queue.length, 2 + Math.floor(Math.random() * 2));
      ss.queue.splice(at, 0, c.id);
    }
    ss.xp += gain; S.xp += gain;
    persist(); progress();
    if (gain) { bump('sXp'); }

    var check = '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
    var cross = '<svg viewBox="0 0 24 24"><path d="M7 7l10 10M17 7L7 17"/></svg>';
    var praise = ss.combo >= 3 ? ss.combo + ' in a row!' : ['Correct!', 'Nice!', 'Spot on!', 'Yes!'][Math.floor(Math.random() * 4)];
    $('sFoot').innerHTML =
      '<div class="feedback ' + (ok ? 'ok' : 'no') + '"><div class="badge">' + (ok ? check : cross) + '</div>' +
        '<div><b>' + (ok ? praise + (gain ? ' +' + gain + ' XP' : '') : 'Not quite. You\'ll see it again.') + '</b><span>' + esc(c.why) + '</span></div></div>' +
      '<button class="btn ' + (ok ? 'good' : 'primary') + '" id="contBtn">Continue</button>';
    var cont = $('contBtn');
    cont.addEventListener('click', renderStep);
    setTimeout(function () { cont.focus({ preventScroll: true }); }, 50);
  }

  function renderDone() {
    var missed = Object.keys(ss.misses).length;
    var nStars = missed === 0 ? 3 : missed <= 2 ? 2 : 1;
    var acc = Math.round(ss.qTotal / (ss.qTotal + Object.keys(ss.misses).reduce(function (a, k) { return a + ss.misses[k]; }, 0)) * 100);
    var title, sub;
    if (ss.kind === 'unit') {
      var prev = S.units[ss.unit] || {};
      S.units[ss.unit] = { done: true, stars: Math.max(prev.stars || 0, nStars) };
      ss.xp += XP_UNIT; S.xp += XP_UNIT;
      title = nStars === 3 ? 'Perfect!' : 'Unit complete!';
      sub = C.units[ss.unit].title + ' · ' + learntCount() + ' of ' + ALL.length + ' cards learnt';
    } else {
      title = 'Review done!';
      sub = missed ? missed + ' to practise again soon' : 'Everything still sticks';
    }
    progress();
    var kind = ss.kind, gained = ss.xp;
    delete S.resume; save();

    $('sBody').innerHTML =
      '<div class="done"><div class="tick"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></div>' +
      '<h2>' + title + '</h2><p>' + esc(sub) + '</p>' +
      (kind === 'unit' ? '<div class="big-stars">' + stars(nStars, true) + '</div>' : '') +
      '<div class="stats"><div class="stat"><b>+' + gained + '</b><span>XP</span></div>' +
      '<div class="stat"><b>' + acc + '%</b><span>first try</span></div>' +
      '<div class="stat"><b>' + streak() + '</b><span>day streak</span></div></div></div>';

    var nu = nextUnit(), due = dueCards().length;
    var label = nu ? 'Next: ' + C.units[nu].title : due ? 'Review ' + Math.min(due, 10) + ' cards' : 'Done for now';
    $('sFoot').innerHTML = '<button class="btn primary" id="nextBtn">' + esc(label) + '</button>' +
      ((nu || due) ? '<button class="btn secondary" id="homeBtn">Back to home</button>' : '');
    $('nextBtn').addEventListener('click', function () {
      if (nu) { ss = null; startUnit(nu); }
      else if (due) { ss = null; startReview(); }
      else closeSession(true);
    });
    var hb = $('homeBtn'); if (hb) hb.addEventListener('click', function () { closeSession(true); });
    confetti();
  }

  function confetti() {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var box = $('confetti'), cols = ['#5e5ce6', '#bf5af2', '#ff9f0a', '#30d158', '#64d2ff', '#ff375f'], h = '';
    for (var i = 0; i < 70; i++) {
      h += '<i style="left:' + (Math.random() * 100) + '%;background:' + cols[i % cols.length] +
        ';--x:' + (Math.random() * 160 - 80) + 'px;--r:' + (Math.random() * 900 - 450) + 'deg;--d:' + (1300 + Math.random() * 1100) +
        'ms;animation-delay:' + (Math.random() * 300) + 'ms"></i>';
    }
    box.innerHTML = h;
    setTimeout(function () { box.innerHTML = ''; }, 2900);
  }

  // iOS :active feedback
  document.addEventListener('touchstart', function () {}, { passive: true });

  // save on background (iOS may kill the app)
  function bg() { if (ss) persist(); else save(); }
  document.addEventListener('visibilitychange', function () { if (document.hidden) bg(); else renderHomeIfIdle(); });
  window.addEventListener('pagehide', bg);
  function renderHomeIfIdle() { if (!ss) renderHome(); }

  renderHome();

  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register('sw.js').catch(function () {});
  }
})();
