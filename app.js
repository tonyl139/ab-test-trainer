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
  function mins(n) { return Math.max(2, Math.round(n * 0.5)); }
  var CHECK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  function unitNew(u) { return C.units[u].cards.filter(function (c) { return !(S.cards[c.id] && S.cards[c.id].learnt); }); }

  // ---------- diagrams (inline SVG, colours from CSS) ----------
  function svg(h, body, label) { return '<svg viewBox="0 0 320 ' + h + '" role="img" aria-label="' + label + '">' + body + '</svg>'; }
  function t(x, y, s, cls, anchor) { return '<text x="' + x + '" y="' + y + '" class="' + (cls || '') + '" text-anchor="' + (anchor || 'middle') + '">' + s + '</text>'; }
  var DIA = {
    ci: function () {
      var f = function (v) { return 20 + (v + 0.005) / 0.03 * 280; };
      var a = f(0.0065), b = f(0.0167), z = f(0), d = f(0.01);
      return svg(110,
        '<line class="axis" x1="20" y1="80" x2="300" y2="80"/>' +
        '<line class="axis" x1="' + z + '" y1="74" x2="' + z + '" y2="86"/>' + t(z, 104, '0') +
        '<line class="gold dash" x1="' + d + '" y1="18" x2="' + d + '" y2="86"/>' + t(d, 104, 'd_min 0.01', 'gold') +
        '<line class="ci" x1="' + a + '" y1="48" x2="' + b + '" y2="48"/>' +
        '<line class="ci thin" x1="' + a + '" y1="40" x2="' + a + '" y2="56"/><line class="ci thin" x1="' + b + '" y1="40" x2="' + b + '" y2="56"/>' +
        t(b, 32, '95% CI', 'acc', 'end') + t(a, 70, '0.0065') + t(b, 70, '0.0167'),
        'Confidence interval 0.0065 to 0.0167 sits above 0 but starts below d_min 0.01');
    },
    split: function () {
      var f = function (v) { return 20 + (v - 0.49) / 0.025 * 280; };
      var a = f(0.4973), b = f(0.5027), o = f(0.5104);
      return svg(110,
        '<rect class="band" x="' + a + '" y="34" width="' + (b - a) + '" height="40" rx="6"/>' +
        '<line class="axis" x1="20" y1="80" x2="300" y2="80"/>' +
        t((a + b) / 2, 26, '95% range', 'good') + t(a + 4, 98, '0.4973', '', 'end') + t(b - 4, 98, '0.5027', '', 'start') +
        '<circle class="bad-dot" cx="' + o + '" cy="54" r="7"/>' + t(o, 26, 'observed', 'bad') + t(o, 98, '0.5104', 'bad'),
        'Observed 0.5104 lies outside the 95% range 0.4973 to 0.5027');
    },
    funnel: function () {
      var steps = ['Homepage', 'Course list', 'Course page', 'Enrol', 'Finish'], w = [300, 240, 184, 132, 92], h = '';
      steps.forEach(function (s, i) {
        var x = 160 - w[i] / 2, y = 4 + i * 26;
        h += '<rect class="fbar" style="opacity:' + (1 - i * 0.12) + '" x="' + x + '" y="' + y + '" width="' + w[i] + '" height="23" rx="5"/>' + t(160, y + 17, s, 'on');
      });
      return svg(134, h, 'Funnel: homepage, course list, course page, enrol, finish; fewer users at each step');
    },
    aa: function () {
      var h = '', n = 21, bw = 12;
      for (var i = 0; i < n; i++) {
        var z = (i - 10) / 3.6, ht = 50 * Math.exp(-z * z / 2) + 4, x = 34 + i * bw;
        h += '<rect class="' + (i === 0 || i === n - 1 ? 'tail' : 'mid') + '" x="' + x + '" y="' + (78 - ht) + '" width="' + (bw - 2) + '" height="' + ht + '" rx="2"/>';
      }
      return svg(110, h + '<line class="axis" x1="20" y1="80" x2="300" y2="80"/>' +
        t(39, 98, 'cut 2.5%', 'bad', 'start') + t(281, 98, 'cut 2.5%', 'bad', 'end') + t(160, 18, 'middle 95% = CI', 'acc'),
        'Sorted A/A differences: cut 2.5% off each end, the middle 95% is the interval');
    },
    fwer: function () {
      var X = function (n) { return 30 + (n - 1) / 19 * 270; }, Y = function (v) { return 90 - v / 0.7 * 78; }, pts = [];
      for (var n = 1; n <= 20; n++) pts.push(X(n).toFixed(1) + ',' + Y(1 - Math.pow(0.95, n)).toFixed(1));
      return svg(116,
        '<line class="axis" x1="30" y1="90" x2="300" y2="90"/><line class="axis" x1="30" y1="10" x2="30" y2="90"/>' +
        '<polyline class="curve" points="' + pts.join(' ') + '"/>' +
        '<circle class="dot" cx="' + X(10) + '" cy="' + Y(0.401) + '" r="5"/>' + t(X(10) - 8, Y(0.401) - 10, '10 → 40%', 'acc', 'end') +
        '<circle class="dot" cx="' + X(20) + '" cy="' + Y(0.642) + '" r="5"/>' + t(X(20), Y(0.642) + 30, '20 → 64%', 'acc', 'end') +
        t(165, 108, 'number of metrics') + t(38, 16, 'P(any false win)', '', 'start'),
        'Chance of at least one false positive rises with metrics: 40% at 10, 64% at 20');
    }
  };

  // ---------- home ----------
  function nextUnit() {
    for (var i = 0; i < ORDER.length; i++) if (unitNew(ORDER[i]).length) return ORDER[i];
    return null;
  }
  function renderHome() {
    var total = ALL.length, n = learntCount(), pct = Math.round(n / total * 100);
    if (n) {
      $('pct').textContent = n + ' of ' + total + ' cards learnt';
      $('count').textContent = pct + '% of lessons 3–5';
    } else {
      $('pct').textContent = total + ' cards to learn';
      $('count').textContent = 'Each unit starts with a quiz. You only study what you miss.';
    }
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
    var nr = nextReview();
    $('nextRev').hidden = !nr;
    if (nr) $('nextRev').textContent = nr;

    var h = '';
    C.lessons.forEach(function (l, li) {
      var allDone = l.units.every(function (u) { return !unitNew(u).length; });
      var head = 'Lesson ' + (li + 3) + ' · ' + esc(l.title);
      h += allDone
        ? '<details class="lesson"><summary><span>' + head + '</span><span class="lesson-done">' + CHECK + 'Done</span></summary><div class="list">'
        : '<section class="lesson"><h2>' + head + '</h2><div class="list">';
      l.units.forEach(function (u) {
        var unit = C.units[u], cnt = unit.cards.length, got = learntCount(unit.cards);
        var st = S.units[u] || {}, fresh = cnt - got, done = !fresh, circ = 2 * Math.PI * 17;
        var off = circ * (1 - got / cnt);
        h += '<button class="unit" data-u="' + u + '">' +
          '<div class="ring' + (done ? ' complete' : '') + '"><svg viewBox="0 0 38 38"><circle class="bg" cx="19" cy="19" r="17"/>' +
          '<circle class="fg" cx="19" cy="19" r="17" stroke-dasharray="' + circ.toFixed(1) + '" stroke-dashoffset="' + off.toFixed(1) + '"/></svg>' +
          '<span>' + (done ? CHECK : (ORDER.indexOf(u) + 1)) + '</span></div>' +
          '<div class="unit-text"><div class="unit-title">' + esc(unit.title) + '</div>' +
          '<div class="unit-meta">' + (done ? '<span class="stars">' + stars(st.stars || 0) + '</span>' : (got ? fresh + ' new card' + (fresh === 1 ? '' : 's') : cnt + ' cards') + ' · ' + mins(cnt) + ' min') + '</div></div>' +
          '<svg class="chev" viewBox="0 0 9 16"><path d="M1 1l7 7-7 7"/></svg></button>';
      });
      h += allDone ? '</div></details>' : '</div></section>';
    });
    $('lessons').innerHTML = h;
  }
  function nextReview() {
    var learnt = ALL.filter(function (c) { return S.cards[c.id] && S.cards[c.id].learnt; });
    if (!learnt.length) return '';
    var t = today(), min = Infinity;
    learnt.forEach(function (c) { min = Math.min(min, Math.max(S.cards[c.id].due, t)); });
    var n = learnt.filter(function (c) { return Math.max(S.cards[c.id].due, t) === min; }).length;
    var gap = dayNum(min) - dayNum(t);
    var when = gap === 0 ? 'Review due today' : gap === 1 ? 'Next review tomorrow' : 'Next review in ' + gap + ' days';
    return when + ' · ' + n + ' card' + (n === 1 ? '' : 's');
  }
  $('lessons').addEventListener('click', function (e) {
    var b = e.target.closest('.unit'); if (b) startUnit(b.dataset.u);
  });

  // ---------- session ----------
  // ss = { kind:'unit'|'review', unit, queue:[ids], qTotal, correct, misses:{}, xp, combo, t }
  //    | { kind:'browse', unit, ids:[ids], bi }
  var ss = null, answered = false;

  function resumable() {
    var r = S.resume;
    if (!r || Date.now() - r.t > RESUME_MS) return null;
    return r;
  }
  function persist() { if (ss && ss.kind !== 'browse') { ss.t = Date.now(); S.resume = ss; } save(); }

  function startUnit(u) {
    var r = resumable();
    if (r && r.kind === 'unit' && r.unit === u) return openSession(r);
    var ids = C.units[u].cards.map(function (c) { return c.id; });
    var fresh = unitNew(u).map(function (c) { return c.id; });
    var q = shuffle(fresh.length ? fresh : ids);
    openSession({ kind: 'unit', unit: u, queue: q, qTotal: q.length, correct: 0, misses: {}, xp: 0, combo: 0 });
  }
  function startReview(any) {
    var pool = any === true ? shuffle(ALL).slice(0, 10) : shuffle(dueCards()).slice(0, 10);
    if (!pool.length) return toast('Nothing to review yet.');
    var ids = pool.map(function (c) { return c.id; });
    openSession({ kind: 'review', queue: ids, qTotal: ids.length, correct: 0, misses: {}, xp: 0, combo: 0 });
  }

  function startBrowse(u) {
    openSession({ kind: 'browse', unit: u, ids: C.units[u].cards.map(function (c) { return c.id; }), bi: 0, xp: 0 });
  }

  function openSession(s) {
    // v2 sessions had a learn phase before the quiz: drop it
    if (s.learn) { s.learn.forEach(function (id) { if (s.queue.indexOf(id) < 0) s.queue.push(id); }); delete s.learn; delete s.li; }
    ss = s; persist();
    var el = $('session');
    el.hidden = false;
    requestAnimationFrame(function () { requestAnimationFrame(function () { el.classList.add('open'); }); });
    renderStep();
  }
  function closeSession(finished) {
    var el = $('session');
    var browsing = ss && ss.kind === 'browse';
    if (finished) { delete S.resume; } else if (ss) { persist(); }
    if (browsing) finished = true;
    ss = null; save();
    el.classList.remove('open');
    setTimeout(function () { if (!ss) { el.hidden = true; $('sBody').innerHTML = ''; $('sFoot').innerHTML = ''; } }, 450);
    renderHome();
    if (!finished) toast('Saved. Tap Resume to carry on.');
  }
  $('close').addEventListener('click', function () { closeSession(false); });

  function progress() {
    var f = ss.kind === 'browse' ? (ss.bi + 1) / ss.ids.length : ss.qTotal ? ss.correct / ss.qTotal : 0;
    $('sBar').style.transform = 'scaleX(' + f + ')';
    $('sXp').hidden = ss.kind === 'browse';
    $('sXp').textContent = '+' + ss.xp + ' XP';
  }

  function renderStep() {
    answered = false;
    progress();
    if (ss.kind === 'browse') return renderBrowse();
    if (ss.queue.length) return renderQuiz(CARDS[ss.queue[0]]);
    renderDone();
  }

  function cardBack(c) {
    return '<div class="term-title">' + esc(c.front) + '</div><div class="answer">' + esc(c.back) + '</div>' +
      (c.ex ? '<div class="ex"><b>e.g.</b> ' + esc(c.ex) + '</div>' : '') +
      (c.dia && DIA[c.dia] ? '<div class="dia">' + DIA[c.dia]() + '</div>' : '');
  }

  function renderBrowse() {
    var c = CARDS[ss.ids[ss.bi]], n = ss.bi + 1, of = ss.ids.length;
    $('sBody').innerHTML =
      '<div class="phase"><span class="tag">Browse</span>' + n + ' of ' + of + '</div>' +
      '<div class="flip enter" id="flip" role="button" tabindex="0" aria-pressed="false" aria-label="Card: ' + esc(c.front) + '. Tap to flip">' +
        '<div class="flip-inner">' +
        '<div class="face front"><div class="term">' + esc(c.front) + '</div><div class="hint">Tap to flip</div></div>' +
        '<div class="face back" aria-hidden="true">' + cardBack(c) + '</div>' +
      '</div></div>';
    $('sFoot').innerHTML = '<div class="pair"><button class="btn secondary" id="prevBtn"' + (n === 1 ? ' disabled' : '') + '>Back</button>' +
      '<button class="btn primary" id="nextCard">' + (n === of ? 'Done' : 'Next') + '</button></div>';
    var flip = $('flip'), front = flip.querySelector('.front'), back = flip.querySelector('.back');
    function doFlip() {
      var on = flip.classList.toggle('flipped');
      flip.setAttribute('aria-pressed', on);
      front.setAttribute('aria-hidden', on); back.setAttribute('aria-hidden', !on);
    }
    flip.addEventListener('click', doFlip);
    flip.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); doFlip(); } });
    $('prevBtn').addEventListener('click', function () { if (ss.bi > 0) { ss.bi--; renderStep(); } });
    $('nextCard').addEventListener('click', function () {
      if (ss.bi < of - 1) { ss.bi++; renderStep(); } else closeSession(true);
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

    var check = CHECK;
    var cross = '<svg viewBox="0 0 24 24"><path d="M7 7l10 10M17 7L7 17"/></svg>';
    var praise = ss.combo >= 3 ? ss.combo + ' in a row!' : ['Correct!', 'Nice!', 'Spot on!', 'Yes!'][Math.floor(Math.random() * 4)];
    $('sFoot').innerHTML =
      '<div class="feedback ' + (ok ? 'ok' : 'no') + '"><div class="badge">' + (ok ? check : cross) + '</div>' +
        '<div><b>' + (ok ? praise + (gain ? ' +' + gain + ' XP' : '') : 'Not quite') + '</b><span>' +
          (ok ? esc(c.why) : 'Answer: ' + esc(c.opts[0])) + '</span></div></div>' +
      '<button class="btn ' + (ok ? 'good' : 'primary') + '" id="contBtn">Continue</button>';
    if (!ok) {
      var body = $('sBody'), wrap = body.querySelector('.enter');
      var teach = document.createElement('div');
      teach.className = 'teach';
      teach.innerHTML = '<div class="teach-why">' + esc(c.why) + '</div>' + cardBack(c) +
        '<div class="teach-note">You\'ll get this one again in a moment.</div>';
      wrap.appendChild(teach);
      var right = body.querySelector('.opt.right');
      var top = Math.min(right.offsetTop, teach.offsetTop) - body.offsetTop - 12;
      if (top > body.scrollTop) body.scrollTo({ top: top, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    }
    var cont = $('contBtn');
    cont.addEventListener('click', renderStep);
    setTimeout(function () { cont.focus({ preventScroll: true }); }, 50);
  }

  function renderDone() {
    var missed = Object.keys(ss.misses).length;
    var nStars = missed === 0 ? 3 : missed <= 2 ? 2 : 1;
    var knew = ss.qTotal - missed;
    var acc = Math.round(knew / ss.qTotal * 100);
    var title, sub;
    if (ss.kind === 'unit') {
      var prev = S.units[ss.unit] || {};
      S.units[ss.unit] = { done: true, stars: Math.max(prev.stars || 0, nStars) };
      ss.xp += XP_UNIT; S.xp += XP_UNIT;
      title = nStars === 3 ? 'Perfect!' : 'Unit complete!';
      sub = 'You already knew ' + knew + ' of ' + ss.qTotal + '. ' + learntCount() + ' of ' + ALL.length + ' cards learnt.';
    } else {
      title = 'Review done!';
      sub = missed ? missed + ' to practise again soon' : 'Everything still sticks';
    }
    progress();
    var kind = ss.kind, gained = ss.xp, unit = ss.unit;
    delete S.resume; save();

    $('sBody').innerHTML =
      '<div class="done"><div class="tick"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></div>' +
      '<h2>' + title + '</h2><p>' + esc(sub) + '</p>' +
      (kind === 'unit' ? '<div class="big-stars" role="img" aria-label="' + nStars + ' of 3 stars">' + stars(nStars, true) + '</div>' +
        '<p class="legend">3 stars: no misses · 2: one or two · 1: more</p>' : '') +
      '<div class="stats"><div class="stat"><b>+' + gained + '</b><span>XP</span></div>' +
      '<div class="stat"><b>' + acc + '%</b><span>right first time</span></div>' +
      '<div class="stat"><b>' + streak() + '</b><span>day streak</span></div></div>' +
      (kind === 'unit' ? '<button class="link-btn" id="browseBtn">Browse this unit\'s cards</button>' : '') + '</div>';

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
    var bb = $('browseBtn'); if (bb) bb.addEventListener('click', function () { ss = null; startBrowse(unit); });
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
