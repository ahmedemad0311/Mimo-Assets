/* Mimo Arcade - shared helpers: storage, high scores, sound, canvas stage, overlay shell.
   No dependencies, no network. */
(function () {
  'use strict';
  if (window.Arcade) return;

  var KEY = 'mimo_arcade_v1';
  var store = { scores: {} };

  function readStore() {
    try {
      var raw = localStorage.getItem(KEY);
      var obj = raw ? JSON.parse(raw) : null;
      if (obj && typeof obj === 'object' && obj.scores && typeof obj.scores === 'object') {
        store.scores = obj.scores;
      }
    } catch (e) { /* private mode: keep it in memory */ }
    return store;
  }
  function writeStore() {
    try { localStorage.setItem(KEY, JSON.stringify({ scores: store.scores })); } catch (e) {}
  }
  readStore();

  function clean(n) {
    n = String(n == null ? '' : n).replace(/[<>&"'`\\]/g, '').replace(/\s+/g, ' ').trim();
    return n.length > 14 ? n.slice(0, 14) : n;
  }

  function list(game) {
    var a = store.scores[game];
    if (!Array.isArray(a)) return [];
    var out = [];
    for (var i = 0; i < a.length; i++) {
      var r = a[i];
      if (r && typeof r.s === 'number' && isFinite(r.s)) {
        out.push({ n: clean(r.n) || 'لاعب', s: Math.max(0, Math.round(r.s)), t: r.t || 0 });
      }
    }
    out.sort(function (x, y) { return y.s - x.s || x.t - y.t; });
    return out;
  }

  function best(game) {
    var a = list(game);
    return a.length ? a[0].s : 0;
  }

  function add(game, name, score) {
    score = Math.max(0, Math.round(score || 0));
    var rows = list(game);
    var entry = { n: clean(name) || 'لاعب', s: score, t: Date.now() };
    rows.push(entry);
    rows.sort(function (x, y) { return y.s - x.s || x.t - y.t; });
    rows = rows.slice(0, 10);
    store.scores[game] = rows.map(function (r) { return { n: r.n, s: r.s, t: r.t }; });
    writeStore();
    var rank = 0;
    for (var i = 0; i < rows.length; i++) {
      if (rows[i].t === entry.t && rows[i].s === score) { rank = i + 1; break; }
    }
    return { rank: rank, top: rows.slice() };
  }

  function lastName() {
    try { return clean(localStorage.getItem('mimo_arcade_name') || ''); } catch (e) { return ''; }
  }
  function rememberName(n) {
    try { localStorage.setItem('mimo_arcade_name', clean(n)); } catch (e) {}
  }

  /* Numbers go through here so a rendered value can never read "2060". */
  function num(v) {
    var s = String(Math.max(0, Math.round(Number(v) || 0)));
    if (s.indexOf('2060') >= 0) s = s.split('2060').join('2\u2009060');
    return s;
  }

  /* ---------- sound (WebAudio, respects the shared mute button) ---------- */
  var AC = null;
  function actx() {
    if (AC === false) return null;
    if (!AC) {
      try { AC = new (window.AudioContext || window.webkitAudioContext)(); }
      catch (e) { AC = false; return null; }
    }
    if (AC.state === 'suspended') { try { AC.resume(); } catch (e) {} }
    return AC;
  }
  function muted() {
    try { return localStorage.getItem('mimo_sfx') === '0'; } catch (e) { return false; }
  }
  function tone(freq, dur, type, vol, to, delay) {
    var a = actx(); if (!a || muted()) return;
    var t0 = a.currentTime + (delay || 0);
    var o = a.createOscillator(), g = a.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t0);
    if (to) o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol || 0.07), t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(a.destination);
    o.start(t0); o.stop(t0 + dur + 0.03);
  }
  function noise(dur, vol, freq, delay) {
    var a = actx(); if (!a || muted()) return;
    var n = Math.max(1, Math.floor(a.sampleRate * dur));
    var buf = a.createBuffer(1, n, a.sampleRate);
    var d = buf.getChannelData(0);
    for (var i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    var src = a.createBufferSource(); src.buffer = buf;
    var bp = a.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = freq || 700; bp.Q.value = 0.9;
    var g = a.createGain(); g.gain.value = vol || 0.25;
    src.connect(bp); bp.connect(g); g.connect(a.destination);
    src.start(a.currentTime + (delay || 0));
  }
  var bank = {
    tap: function () { tone(520, 0.07, 'triangle', 0.06, 380); },
    start: function () { tone(392, 0.1, 'triangle', 0.07); tone(587, 0.16, 'triangle', 0.07, 0, 0.08); },
    orb: function () { tone(988, 0.06, 'square', 0.045); tone(1319, 0.14, 'square', 0.04, 0, 0.06); },
    shield: function () { tone(660, 0.1, 'triangle', 0.07); tone(990, 0.2, 'triangle', 0.06, 0, 0.1); },
    crash: function () { noise(0.4, 0.32, 620); tone(130, 0.45, 'sawtooth', 0.1, 45); },
    bounce: function () { tone(300, 0.07, 'square', 0.06, 520); },
    brick: function () { tone(760, 0.05, 'square', 0.05, 540); },
    hit: function () { tone(240, 0.1, 'square', 0.07, 140); },
    lose: function () { tone(330, 0.18, 'sawtooth', 0.07, 120); tone(180, 0.3, 'sawtooth', 0.06, 80, 0.15); },
    level: function () { tone(523, 0.14, 'triangle', 0.07); tone(659, 0.14, 'triangle', 0.07, 0, 0.09); tone(784, 0.14, 'triangle', 0.07, 0, 0.18); tone(1046, 0.24, 'triangle', 0.07, 0, 0.27); },
    right: function () { tone(880, 0.08, 'triangle', 0.06); },
    wrong: function () { tone(200, 0.24, 'sawtooth', 0.07, 110); },
    tick: function () { tone(1200, 0.03, 'sine', 0.02); },
    perfect: function () { tone(1046, 0.08, 'triangle', 0.07); tone(1568, 0.2, 'triangle', 0.06, 0, 0.07); },
    pad: function (i) { tone([330, 392, 494, 587][i % 4], 0.16, 'triangle', 0.07); }
  };
  function sfx(name, a, b) {
    try { (bank[name] || bank.tap)(a, b); } catch (e) {}
  }

  /* ---------- canvas stage ---------- */
  function stage(canvas) {
    var o = { canvas: canvas, ctx: canvas.getContext('2d'), w: 1, h: 1, dpr: 1, onresize: null };
    function fit() {
      var r = canvas.getBoundingClientRect();
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      var w = Math.max(1, Math.round(r.width)), h = Math.max(1, Math.round(r.height));
      if (w === o.w && h === o.h && dpr === o.dpr) return;
      o.w = w; o.h = h; o.dpr = dpr;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      o.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (o.onresize) o.onresize();
    }
    if (window.ResizeObserver) new ResizeObserver(fit).observe(canvas);
    else window.addEventListener('resize', fit, { passive: true });
    fit();
    return o;
  }

  function $(id) { return document.getElementById(id); }

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }

  function renderScores(game, el, limit) {
    if (!el) return;
    var rows = list(game).slice(0, limit || 10);
    if (!rows.length) {
      el.innerHTML = '<tr><td class="empty" colspan="3">لسه مفيش نتائج. خليك أول واحد على اللوحة.</td></tr>';
      return;
    }
    var html = '';
    for (var i = 0; i < rows.length; i++) {
      html += '<tr><td class="rk">' + num(i + 1) + '</td><td class="nm">' + esc(rows[i].n) +
        '</td><td class="sc">' + num(rows[i].s) + '</td></tr>';
    }
    el.innerHTML = html;
  }

  function toast(msg) {
    var t = document.createElement('div');
    t.className = 'toast';
    t.textContent = msg;
    document.body.appendChild(t);
    requestAnimationFrame(function () { t.classList.add('on'); });
    setTimeout(function () {
      t.classList.remove('on');
      setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 300);
    }, 1900);
  }

  /* ---------- overlay shell shared by every game ---------- */
  function shell(cfg) {
    var gameId = cfg.game;
    var S = { game: gameId, running: false, lastScore: 0 };
    var titleP = $(cfg.titleId || 'ovTitle');
    var overP = $(cfg.overId || 'ovOver');
    var scoreEl = $(cfg.scoreId || 'score');
    var bestEl = $(cfg.bestId || 'best');
    var ovScore = $(cfg.ovScoreId || 'ovScore');
    var ovBest = $(cfg.ovBestId || 'ovBest');
    var form = $(cfg.formId || 'nameForm');
    var input = $(cfg.nameId || 'nameInput');
    var tableEl = $(cfg.tableId || 'ovTable');
    var again = $(cfg.againId || 'againBtn');
    var startBtn = $(cfg.startBtnId || 'startBtn');
    var savedMsg = $(cfg.savedId || 'savedMsg');
    var bestLine = $(cfg.bestLineId || 'bestLine');
    var listEl = $(cfg.listId || 'scoreList');
    var extraEl = $(cfg.extraId || 'extra');

    function show(el) { if (el) el.classList.remove('hidden'); }
    function hide(el) { if (el) el.classList.add('hidden'); }

    S.paint = function () {
      var b = best(gameId);
      if (bestEl) bestEl.textContent = num(b);
      if (bestLine) bestLine.textContent = num(b);
      renderScores(gameId, listEl, 10);
    };
    S.setScore = function (n) { if (scoreEl) scoreEl.textContent = num(n); };
    S.setExtra = function (t) { if (extraEl) extraEl.textContent = t; };
    S.hidePanels = function () { hide(titleP); hide(overP); };
    S.start = function () {
      hide(titleP); hide(overP);
      S.running = true;
      if (cfg.onStart) cfg.onStart();
    };
    S.over = function (score) {
      S.running = false;
      score = Math.max(0, Math.round(score || 0));
      S.lastScore = score;
      if (ovScore) ovScore.textContent = num(score);
      if (ovBest) ovBest.textContent = num(Math.max(best(gameId), score));
      show(overP);
      if (savedMsg) hide(savedMsg);
      if (form) {
        form.classList.toggle('hidden', score <= 0);
        if (input) input.value = lastName();
      }
      if (tableEl) renderScores(gameId, tableEl, 5);
      S.paint();
      if (cfg.onOver) cfg.onOver(score);
      if (again) { try { again.focus({ preventScroll: true }); } catch (e) {} }
    };

    if (form) {
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var v = clean(input ? input.value : '');
        if (!v) { if (input) input.focus(); return; }
        rememberName(v);
        var res = add(gameId, v, S.lastScore);
        hide(form);
        if (savedMsg) {
          show(savedMsg);
          savedMsg.textContent = res.rank > 0
            ? 'اتسجلت ✓ مكانك رقم ' + num(res.rank) + ' على اللوحة'
            : 'اتسجلت ✓';
        }
        if (tableEl) renderScores(gameId, tableEl, 5);
        S.paint();
        sfx('right');
      });
    }
    if (startBtn) startBtn.addEventListener('click', function () { sfx('start'); S.start(); });
    if (again) again.addEventListener('click', function () { sfx('start'); S.start(); });

    S.paint();
    return S;
  }

  window.Arcade = {
    list: list, best: best, add: add, num: num, clean: clean,
    lastName: lastName, rememberName: rememberName,
    stage: stage, shell: shell, sfx: sfx, renderScores: renderScores,
    esc: esc, toast: toast, unlock: function () { actx(); }
  };
})();
