/* صدّ - Sadd. Rotating paddle, bouncing ball, rings of bricks. Canvas 2D, no dependencies. */
(function () {
  'use strict';

  var cv = document.getElementById('cv');
  var stageEl = document.getElementById('stage');
  var st = Arcade.stage(cv);
  var ctx = st.ctx;
  var livesEl = document.getElementById('lives');
  var levelEl = document.getElementById('extra');

  var shell = Arcade.shell({ game: 'sadd', onStart: startGame });

  var S = null;
  var mode = 'title';
  var raf = 0;
  var lastTs = 0;
  var shownScore = -1;
  var reported = false;
  var keys = { left: false, right: false };

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function angDiff(a, b) {
    var d = (a - b) % (Math.PI * 2);
    if (d > Math.PI) d -= Math.PI * 2;
    if (d < -Math.PI) d += Math.PI * 2;
    return d;
  }

  function geom() {
    var R = Math.min(st.w * 0.46, st.h * 0.44);
    S.R = R; S.cx = st.w / 2; S.cy = st.h / 2; S.k = R / 300;
    S.rp = R * 0.88;
    S.half = 0.21;
  }

  function init() {
    S = {
      R: 100, cx: 0, cy: 0, k: 1, rp: 88, half: 0.21,
      level: 1, lives: 3, score: 0,
      paddle: -Math.PI / 2, target: -Math.PI / 2,
      ball: null, bricks: [], parts: [], floats: [], trail: [],
      t: 0, launchT: 0.7, shake: 0, flash: 0
    };
    geom();
    buildLevel();
    livesEl.textContent = Arcade.num(S.lives);
    levelEl.textContent = Arcade.num(S.level);
    shownScore = -1;
    reported = false;
    shell.setScore(0);
  }

  function buildLevel() {
    var rings = 2 + Math.min(2, Math.floor((S.level - 1) / 2));
    S.bricks = [];
    for (var r = 0; r < rings; r++) {
      var f = 0.42 + r * 0.15;
      var th = 0.085;
      var count = 9 + S.level + r * 2;
      for (var c = 0; c < count; c++) {
        var step = (Math.PI * 2) / count;
        var gap = 0.055;
        S.bricks.push({
          f0: f - th / 2, f1: f + th / 2,
          a0: c * step + gap / 2, a1: (c + 1) * step - gap / 2,
          ring: r, dead: false
        });
      }
    }
    S.speed = (200 + (S.level - 1) * 20) * S.k;
  }

  function launch() {
    var a = rnd(0, Math.PI * 2);
    S.ball = {
      x: S.cx + Math.cos(a) * S.R * 0.16,
      y: S.cy + Math.sin(a) * S.R * 0.16,
      vx: Math.cos(a) * S.speed, vy: Math.sin(a) * S.speed,
      r: 8 * S.k
    };
    S.trail = [];
    S.launchT = 0;
  }

  function burst(x, y, n, color) {
    for (var i = 0; i < n; i++) {
      var a = Math.random() * 6.283, sp = rnd(30, 220) * S.k;
      S.parts.push({ x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: rnd(0.25, 0.6), max: 0.6, r: rnd(1.2, 3) * S.k, c: color });
    }
  }
  function floatText(x, y, txt, color) {
    S.floats.push({ x: x, y: y, txt: txt, life: 0.9, max: 0.9, c: color || '#ffffff' });
  }

  function addScore(n, x, y, txt) {
    S.score += n;
    floatText(x, y, txt || ('+' + n));
  }

  function loseBall() {
    S.ball = null;
    S.lives--;
    S.shake = 14;
    S.flash = 0.35;
    Arcade.sfx('lose');
    livesEl.textContent = Arcade.num(Math.max(0, S.lives));
    if (S.lives <= 0) {
      mode = 'over';
      S.deadT = 0.9;
    } else {
      S.launchT = 0.9;
    }
  }

  function nextLevel() {
    S.level++;
    S.score += 100;
    levelEl.textContent = Arcade.num(S.level);
    Arcade.sfx('level');
    floatText(S.cx, S.cy - S.R * 0.2, '+100', '#ff8a92');
    buildLevel();
    S.ball = null;
    S.launchT = 0.8;
  }

  function collideBricks() {
    var b = S.ball;
    var dx = b.x - S.cx, dy = b.y - S.cy, d = Math.hypot(dx, dy);
    if (d < 1) return;
    var ang = Math.atan2(dy, dx);
    for (var i = 0; i < S.bricks.length; i++) {
      var br = S.bricks[i];
      if (br.dead) continue;
      var r0 = br.f0 * S.R, r1 = br.f1 * S.R;
      if (d < r0 - b.r || d > r1 + b.r) continue;
      var da = angDiff(ang, (br.a0 + br.a1) / 2);
      var span = (br.a1 - br.a0) / 2 + b.r / d;
      if (Math.abs(da) > span) continue;

      br.dead = true;
      var nx = dx / d, ny = dy / d;
      var dot = b.vx * nx + b.vy * ny;
      b.vx -= 2 * dot * nx;
      b.vy -= 2 * dot * ny;
      var mid = (r0 + r1) / 2;
      var push = d < mid ? (r0 - b.r - 0.8) : (r1 + b.r + 0.8);
      b.x = S.cx + nx * push;
      b.y = S.cy + ny * push;
      addScore(10, b.x, b.y);
      burst(b.x, b.y, 7, '#ff8a92');
      Arcade.sfx('brick');

      var left = 0;
      for (var j = 0; j < S.bricks.length; j++) if (!S.bricks[j].dead) left++;
      if (left === 0) nextLevel();
      return;
    }
  }

  function collidePaddle() {
    var b = S.ball;
    var dx = b.x - S.cx, dy = b.y - S.cy, d = Math.hypot(dx, dy);
    if (d < S.rp - b.r - 14 * S.k || d > S.rp + b.r + 14 * S.k) return;
    var ang = Math.atan2(dy, dx);
    var off = angDiff(ang, S.paddle);
    if (Math.abs(off) > S.half + b.r / d) return;
    var nx = dx / d, ny = dy / d;
    var dot = b.vx * nx + b.vy * ny;
    if (dot <= 0) return;

    b.vx -= 2 * dot * nx;
    b.vy -= 2 * dot * ny;
    var tx = -ny, ty = nx;
    var rel = clamp(off / S.half, -1, 1);
    var sp = Math.hypot(b.vx, b.vy) || S.speed;
    b.vx += tx * rel * sp * 0.62;
    b.vy += ty * rel * sp * 0.62;
    var m = Math.hypot(b.vx, b.vy) || 1;
    b.vx = b.vx / m * sp;
    b.vy = b.vy / m * sp;
    var push = S.rp - b.r - 3 * S.k;
    b.x = S.cx + nx * push;
    b.y = S.cy + ny * push;
    Arcade.sfx('bounce');
  }

  function stepBall(dt) {
    var steps = 3, h = dt / steps;
    for (var i = 0; i < steps; i++) {
      var b = S.ball;
      if (!b) return;
      b.x += b.vx * h;
      b.y += b.vy * h;
      collideBricks();
      if (!S.ball) return;
      collidePaddle();
      var d = Math.hypot(b.x - S.cx, b.y - S.cy);
      if (d > S.R * 1.06) { loseBall(); return; }
    }
    S.trail.push({ x: S.ball.x, y: S.ball.y });
    if (S.trail.length > 9) S.trail.shift();
  }

  function stepParts(dt) {
    for (var i = S.parts.length - 1; i >= 0; i--) {
      var p = S.parts[i];
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.vx *= 0.97; p.vy *= 0.97;
      p.life -= dt;
      if (p.life <= 0) S.parts.splice(i, 1);
    }
    for (var f = S.floats.length - 1; f >= 0; f--) {
      var ft = S.floats[f];
      ft.y -= 30 * S.k * dt;
      ft.life -= dt;
      if (ft.life <= 0) S.floats.splice(f, 1);
    }
  }

  function updateTitle(dt) {
    S.t += dt;
    S.paddle += dt * 0.55;
    S.target = S.paddle;
    stepParts(dt);
  }

  function updateOver(dt) {
    S.t += dt;
    S.deadT -= dt;
    S.shake = Math.max(0, S.shake - dt * 40);
    S.flash = Math.max(0, S.flash - dt);
    stepParts(dt);
    if (S.deadT <= 0 && !reported) {
      reported = true;
      shell.over(S.score);
    }
  }

  function updatePlay(dt) {
    S.t += dt;
    if (keys.left) S.target -= 3.6 * dt;
    if (keys.right) S.target += 3.6 * dt;
    S.paddle += angDiff(S.target, S.paddle) * Math.min(1, dt * 26);

    if (!S.ball) {
      S.launchT -= dt;
      if (S.launchT <= 0) launch();
    } else {
      stepBall(dt);
    }
    stepParts(dt);
    S.shake = Math.max(0, S.shake - dt * 40);
    S.flash = Math.max(0, S.flash - dt);

    if (S.score !== shownScore) { shownScore = S.score; shell.setScore(S.score); }
  }

  /* ---------- draw ---------- */
  function drawArena() {
    var k = S.k, R = S.R, cx = S.cx, cy = S.cy;

    var g = ctx.createRadialGradient(cx, cy, R * 0.1, cx, cy, R * 1.15);
    g.addColorStop(0, '#120d16');
    g.addColorStop(1, '#08080b');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, st.w, st.h);

    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,.07)';
    ctx.lineWidth = 2 * k;
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, 6.283); ctx.stroke();

    ctx.strokeStyle = 'rgba(255,71,87,.16)';
    ctx.lineWidth = 1 * k;
    for (var i = 0; i < 36; i++) {
      var a = (i / 36) * Math.PI * 2;
      var r1 = R * 1.02, r2 = R * (i % 3 === 0 ? 1.07 : 1.045);
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
      ctx.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawBricks() {
    var k = S.k;
    var colors = ['#d63031', '#a32324', '#ff5c69', '#8f1d1e'];
    for (var i = 0; i < S.bricks.length; i++) {
      var b = S.bricks[i];
      if (b.dead) continue;
      var r0 = b.f0 * S.R, r1 = b.f1 * S.R, rm = (r0 + r1) / 2;
      ctx.beginPath();
      ctx.arc(S.cx, S.cy, rm, b.a0, b.a1);
      ctx.lineWidth = Math.max(2, r1 - r0);
      ctx.strokeStyle = colors[b.ring % colors.length];
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(S.cx, S.cy, r0 + 1.2 * k, b.a0, b.a1);
      ctx.lineWidth = Math.max(1, 1.6 * k);
      ctx.strokeStyle = 'rgba(255,255,255,.18)';
      ctx.stroke();
    }
  }

  function drawCore() {
    var k = S.k, R = S.R;
    var pulse = 0.85 + Math.sin(S.t * 3) * 0.15;
    var g = ctx.createRadialGradient(S.cx, S.cy, 1, S.cx, S.cy, R * 0.2);
    g.addColorStop(0, 'rgba(255,71,87,' + (0.35 * pulse) + ')');
    g.addColorStop(1, 'rgba(255,71,87,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(S.cx, S.cy, R * 0.2, 0, 6.283); ctx.fill();

    ctx.beginPath(); ctx.arc(S.cx, S.cy, R * 0.075, 0, 6.283);
    ctx.fillStyle = '#d63031'; ctx.fill();
    ctx.lineWidth = 2 * k; ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.stroke();
  }

  function drawPaddle() {
    var k = S.k;
    ctx.save();
    ctx.beginPath();
    ctx.arc(S.cx, S.cy, S.rp, S.paddle - S.half, S.paddle + S.half);
    ctx.lineWidth = 10 * k;
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#f7f7fa';
    ctx.shadowColor = 'rgba(255,71,87,.9)';
    ctx.shadowBlur = 18 * k;
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.beginPath();
    ctx.arc(S.cx, S.cy, S.rp, S.paddle - S.half * 0.55, S.paddle + S.half * 0.55);
    ctx.lineWidth = 3.4 * k;
    ctx.strokeStyle = '#ff4757';
    ctx.stroke();
    ctx.restore();
  }

  function drawBall() {
    var b = S.ball;
    if (!b) return;
    var k = S.k;
    for (var i = 0; i < S.trail.length; i++) {
      var t = S.trail[i], a = (i + 1) / S.trail.length * 0.28;
      ctx.globalAlpha = a;
      ctx.fillStyle = '#ff8a92';
      ctx.beginPath(); ctx.arc(t.x, t.y, b.r * (0.35 + 0.55 * (i / S.trail.length)), 0, 6.283); ctx.fill();
    }
    ctx.globalAlpha = 1;

    var g = ctx.createRadialGradient(b.x, b.y, 1, b.x, b.y, b.r * 4);
    g.addColorStop(0, 'rgba(255,255,255,.35)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(b.x, b.y, b.r * 4, 0, 6.283); ctx.fill();

    ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, 6.283);
    ctx.fillStyle = '#ffffff'; ctx.fill();
    ctx.lineWidth = 2 * k; ctx.strokeStyle = '#d63031'; ctx.stroke();
  }

  function draw() {
    ctx.save();
    if (S.shake > 0.4) ctx.translate(rnd(-S.shake, S.shake) * 0.4, rnd(-S.shake, S.shake) * 0.4);
    drawArena();
    drawBricks();
    drawCore();
    drawPaddle();
    drawBall();

    for (var p = 0; p < S.parts.length; p++) {
      var pt = S.parts[p];
      ctx.globalAlpha = Math.max(0, pt.life / pt.max);
      ctx.fillStyle = pt.c;
      ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.r, 0, 6.283); ctx.fill();
    }
    ctx.globalAlpha = 1;

    if (S.floats.length) {
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      for (var f = 0; f < S.floats.length; f++) {
        var ft = S.floats[f];
        ctx.globalAlpha = Math.max(0, ft.life / ft.max);
        ctx.font = '900 ' + Math.round(19 * S.k) + 'px Cairo, system-ui, sans-serif';
        ctx.fillStyle = ft.c;
        ctx.fillText(ft.txt, ft.x, ft.y);
      }
      ctx.globalAlpha = 1;
    }

    if (S.flash > 0) {
      ctx.fillStyle = 'rgba(214,48,49,' + (S.flash * 0.35) + ')';
      ctx.fillRect(0, 0, st.w, st.h);
    }

    var vg = ctx.createRadialGradient(st.w / 2, st.h / 2, Math.min(st.w, st.h) * 0.3, st.w / 2, st.h / 2, Math.max(st.w, st.h) * 0.75);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,.55)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, st.w, st.h);
    ctx.restore();
  }

  /* ---------- loop ---------- */
  function frame(ts) {
    raf = requestAnimationFrame(frame);
    if (!lastTs) lastTs = ts;
    var dt = Math.min(0.045, (ts - lastTs) / 1000);
    lastTs = ts;
    if (mode === 'play') updatePlay(dt);
    else if (mode === 'title') updateTitle(dt);
    else updateOver(dt);
    draw();
  }
  function startLoop() { if (raf) return; lastTs = 0; raf = requestAnimationFrame(frame); }
  function stopLoop() { if (raf) cancelAnimationFrame(raf); raf = 0; }

  function startGame() {
    init();
    mode = 'play';
    startLoop();
  }

  /* ---------- input ---------- */
  function pointerAngle(e) {
    var r = cv.getBoundingClientRect();
    var x = e.clientX - r.left - S.cx, y = e.clientY - r.top - S.cy;
    if (Math.hypot(x, y) < 6) return null;
    return Math.atan2(y, x);
  }
  stageEl.addEventListener('pointerdown', function (e) {
    if (e.target.closest('button,a,input,.panel')) return;
    e.preventDefault();
    Arcade.unlock();
    if (!shell.running) { Arcade.sfx('start'); shell.start(); return; }
    var a = pointerAngle(e);
    if (a !== null) S.target = a;
    stageEl.setPointerCapture && stageEl.setPointerCapture(e.pointerId);
  });
  stageEl.addEventListener('pointermove', function (e) {
    if (!shell.running || mode !== 'play') return;
    if (e.pointerType === 'mouse' && e.buttons === 0) { var m = pointerAngle(e); if (m !== null) S.target = m; return; }
    var a = pointerAngle(e);
    if (a !== null) S.target = a;
  });
  stageEl.addEventListener('contextmenu', function (e) { e.preventDefault(); });

  document.addEventListener('keydown', function (e) {
    var tag = (e.target && e.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (e.key === 'ArrowLeft') { keys.left = true; e.preventDefault(); }
    else if (e.key === 'ArrowRight') { keys.right = true; e.preventDefault(); }
    else if (e.code === 'Space' || e.key === ' ') {
      e.preventDefault();
      if (!shell.running && !e.repeat) { Arcade.unlock(); Arcade.sfx('start'); shell.start(); }
    }
  });
  document.addEventListener('keyup', function (e) {
    if (e.key === 'ArrowLeft') keys.left = false;
    if (e.key === 'ArrowRight') keys.right = false;
  });

  document.addEventListener('visibilitychange', function () {
    keys.left = keys.right = false;
    if (document.hidden) stopLoop(); else startLoop();
  });

  st.onresize = function () {
    if (!S) return;
    var oldR = S.R;
    geom();
    if (S.ball) {
      var f = S.R / oldR;
      var dx = S.ball.x - S.cx, dy = S.ball.y - S.cy;
      var d = Math.hypot(dx, dy) || 1;
      S.ball.x = S.cx + dx / d * d * f;
      S.ball.y = S.cy + dy / d * d * f;
    }
  };

  init();
  mode = 'title';
  startLoop();
})();
