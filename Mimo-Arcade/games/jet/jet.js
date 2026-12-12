/* صاروخ ميمو - Mimo Jet. Endless thrust-and-dodge. Canvas 2D, no dependencies. */
(function () {
  'use strict';

  var cv = document.getElementById('cv');
  var stageEl = document.getElementById('stage');
  var st = Arcade.stage(cv);
  var ctx = st.ctx;

  var shell = Arcade.shell({ game: 'jet', onStart: startGame });

  var S = null;
  var mode = 'title';           /* title | play | over */
  var raf = 0;
  var lastTs = 0;
  var shownScore = -1;
  var reported = false;

  function u() { return st.h / 720; }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function rnd(a, b) { return a + Math.random() * (b - a); }

  function rr(x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  function seedStars() {
    var n = clamp(Math.round(st.w * st.h / 4800), 40, 150);
    var out = [];
    for (var i = 0; i < n; i++) {
      out.push({ x: Math.random() * st.w, y: Math.random() * st.h, z: rnd(0.2, 1), r: rnd(0.7, 2) });
    }
    return out;
  }

  function seedStreaks() {
    var out = [];
    for (var i = 0; i < 16; i++) {
      out.push({ x: Math.random() * st.w, y: Math.random() * st.h, len: rnd(14, 60), a: rnd(0.03, 0.1) });
    }
    return out;
  }

  function init() {
    var k = u();
    S = {
      m: 0, orbs: 0, shield: 0, invuln: 0, shake: 0, thrust: false,
      rx: Math.max(56 * k, st.w * 0.26), ry: st.h * 0.42, vy: 0, r: 15 * k,
      walls: [], parts: [], floats: [], stars: seedStars(), streaks: seedStreaks(),
      speed: 240 * k, gapH: 252 * k, prevGap: st.h * 0.5,
      sinceSpawn: 0, spacing: 420 * k,
      dead: false, deadT: 0, t: 0, score: 0
    };
    shownScore = -1;
    reported = false;
    shell.setScore(0);
    paintShield();
  }

  function paintShield() {
    shell.setExtra(S && S.shield > 0 ? 'جاهز' : '—');
  }

  function gapRange(k) {
    return [S.gapH / 2 + 56 * k, st.h - S.gapH / 2 - 56 * k];
  }

  function newWall(x) {
    var k = u();
    var rg = gapRange(k);
    var gy = clamp(S.prevGap + rnd(-0.32, 0.32) * st.h, rg[0], rg[1]);
    S.prevGap = gy;
    var wall = { x: x, w: 60 * k, gy: gy, gh: S.gapH, orb: null };
    if (Math.random() < 0.62) wall.orb = { x: x + wall.w / 2, y: gy, taken: false, ph: Math.random() * 6.283 };
    S.walls.push(wall);
    return wall;
  }

  function recycle(wall) {
    var k = u(), maxX = 0;
    for (var i = 0; i < S.walls.length; i++) maxX = Math.max(maxX, S.walls[i].x);
    var rg = gapRange(k);
    wall.x = maxX + 320 * k + rnd(0, 90 * k);
    wall.gy = clamp(S.prevGap + rnd(-0.3, 0.3) * st.h, rg[0], rg[1]);
    S.prevGap = wall.gy;
    wall.orb = Math.random() < 0.6 ? { x: wall.x + wall.w / 2, y: wall.gy, taken: false, ph: Math.random() * 6.283 } : null;
  }

  function burst(x, y, n, color) {
    for (var i = 0; i < n; i++) {
      var a = Math.random() * 6.283, sp = rnd(40, 330) * u();
      S.parts.push({
        x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        life: rnd(0.25, 0.7), max: 0.7, r: rnd(1.5, 3.6) * u(), c: color
      });
    }
  }

  function floatText(x, y, txt) {
    S.floats.push({ x: x, y: y, txt: txt, life: 0.9, max: 0.9 });
  }

  function pickup(orb) {
    var k = u();
    S.orbs++;
    S.score += 10;
    Arcade.sfx('orb');
    burst(orb.x, orb.y, 8, '#ffffff');
    floatText(orb.x, orb.y - 10 * k, '+10');
    if (S.orbs % 3 === 0) {
      S.shield = 1;
      Arcade.sfx('shield');
      paintShield();
      floatText(S.rx, S.ry - 30 * k, 'درع');
    }
  }

  function circleRect(cx, cy, r, x, y, w, h) {
    var nx = clamp(cx, x, x + w), ny = clamp(cy, y, y + h);
    var dx = cx - nx, dy = cy - ny;
    return dx * dx + dy * dy < r * r;
  }

  function crash() {
    if (S.dead || S.invuln > 0) return;
    if (S.shield > 0) {
      S.shield = 0;
      S.invuln = 1.35;
      S.shake = 12;
      Arcade.sfx('bounce');
      burst(S.rx, S.ry, 16, '#ffffff');
      paintShield();
      return;
    }
    S.dead = true;
    S.deadT = 0.8;
    S.shake = 24;
    S.thrust = false;
    mode = 'over';
    Arcade.sfx('crash');
    burst(S.rx, S.ry, 44, '#ff4757');
    burst(S.rx, S.ry, 16, '#ffffff');
  }

  /* ---------- update ---------- */
  function stepParts(dt) {
    for (var i = S.parts.length - 1; i >= 0; i--) {
      var p = S.parts[i];
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.vx *= 0.98; p.vy *= 0.98;
      p.life -= dt;
      if (p.life <= 0) S.parts.splice(i, 1);
    }
    for (var f = S.floats.length - 1; f >= 0; f--) {
      var ft = S.floats[f];
      ft.y -= 34 * u() * dt;
      ft.life -= dt;
      if (ft.life <= 0) S.floats.splice(f, 1);
    }
  }

  function stepStars(dt, speed) {
    for (var i = 0; i < S.stars.length; i++) {
      var s = S.stars[i];
      s.x -= speed * 0.2 * s.z * dt;
      if (s.x < -4) { s.x = st.w + 4; s.y = Math.random() * st.h; }
    }
    for (var j = 0; j < S.streaks.length; j++) {
      var r = S.streaks[j];
      r.x -= speed * 1.9 * dt;
      if (r.x + r.len < -10) { r.x = st.w + rnd(0, 120); r.y = Math.random() * st.h; r.len = rnd(14, 60); }
    }
  }

  function updateTitle(dt) {
    var k = u();
    S.t += dt;
    S.rx = Math.max(36 * k, st.w * 0.13);
    S.ry = st.h * 0.5 + Math.sin(S.t * 1.4) * 14 * k;
    S.vy = Math.sin(S.t * 1.4 + 1.57) * 18 * k;
    S.thrust = Math.sin(S.t * 2.1) > 0.35;
    stepStars(dt, 150 * k);
    if (S.thrust) {
      for (var p = 0; p < 2; p++) {
        S.parts.push({
          x: S.rx - 27 * k, y: S.ry + rnd(-4, 4) * k,
          vx: -rnd(90, 220) * k, vy: rnd(-30, 30) * k,
          life: rnd(0.2, 0.45), max: 0.45, r: rnd(1.2, 2.6) * k,
          c: Math.random() < 0.5 ? '#ff4757' : '#ffd9dc'
        });
      }
    }
    stepParts(dt);
  }

  function updateOver(dt) {
    var k = u();
    S.t += dt;
    S.deadT -= dt;
    S.shake = Math.max(0, S.shake - dt * 45);
    stepStars(dt, 60 * k);
    stepParts(dt);
    if (S.deadT <= 0 && !reported) {
      reported = true;
      shell.over(S.score);
    }
  }

  function updatePlay(dt) {
    var k = u(), h = st.h, w = st.w;

    S.t += dt;
    S.speed = (240 + Math.min(S.m * 0.85, 235)) * k;
    S.gapH = Math.max(168, 252 - S.m * 0.055) * k;
    S.spacing = Math.max(310, 420 - S.m * 0.12) * k;
    S.m += S.speed * dt / 12;

    /* rocket */
    var acc = (S.thrust ? -3050 : 1500) * k;
    S.vy = clamp(S.vy + acc * dt, -780 * k, 740 * k);
    S.ry += S.vy * dt;
    var pad = 20 * k;
    if (S.ry < pad) { S.ry = pad; S.vy = Math.max(S.vy, 0); }
    if (S.ry > h - pad) { S.ry = h - pad; S.vy = Math.min(S.vy, 0); }
    S.rx = Math.max(56 * k, w * 0.26);
    S.invuln = Math.max(0, S.invuln - dt);
    S.shake = Math.max(0, S.shake - dt * 45);

    stepStars(dt, S.speed);

    /* thruster trail */
    if (S.thrust) {
      for (var p = 0; p < 2; p++) {
        S.parts.push({
          x: S.rx - 27 * k, y: S.ry + rnd(-4, 4) * k,
          vx: -rnd(120, 330) * k, vy: rnd(-40, 40) * k,
          life: rnd(0.18, 0.4), max: 0.4, r: rnd(1.4, 3) * k,
          c: Math.random() < 0.5 ? '#ff4757' : '#ffd9dc'
        });
      }
    }

    /* walls */
    S.sinceSpawn += S.speed * dt;
    if (S.sinceSpawn >= S.spacing) {
      S.sinceSpawn -= S.spacing;
      newWall(w + 70 * k);
    }
    for (var i = S.walls.length - 1; i >= 0; i--) {
      var wl = S.walls[i];
      wl.x -= S.speed * dt;
      if (wl.orb) wl.orb.x = wl.x + wl.w / 2;
      if (wl.x + wl.w < -90 * k) { S.walls.splice(i, 1); continue; }

      var topH = wl.gy - wl.gh / 2;
      var botY = wl.gy + wl.gh / 2;
      if (circleRect(S.rx, S.ry, S.r, wl.x, -20, wl.w, topH + 20) ||
          circleRect(S.rx, S.ry, S.r, wl.x, botY, wl.w, h - botY + 20)) {
        crash();
        if (mode !== 'play') break;
      }
      if (wl.orb && !wl.orb.taken) {
        var dx = wl.orb.x - S.rx, dy = wl.orb.y - S.ry, lim = 11 * k + S.r;
        if (dx * dx + dy * dy < lim * lim) { wl.orb.taken = true; pickup(wl.orb); }
      }
    }

    stepParts(dt);

    S.score = Math.floor(S.m) + S.orbs * 10;
    if (S.score !== shownScore) { shownScore = S.score; shell.setScore(S.score); }
  }

  /* ---------- draw ---------- */
  function drawBlock(x, y, w, h, gapIsBottom, k) {
    ctx.fillStyle = 'rgba(0,0,0,.4)';
    rr(x + 5 * k, y + 5 * k, w, h, 8 * k); ctx.fill();

    ctx.fillStyle = '#d63031';
    rr(x, y, w, h, 8 * k); ctx.fill();

    ctx.save();
    rr(x, y, w, h, 8 * k); ctx.clip();
    ctx.fillStyle = 'rgba(0,0,0,.22)';
    ctx.fillRect(x + w * 0.58, y, w * 0.42, h);
    ctx.strokeStyle = 'rgba(255,255,255,.10)';
    ctx.lineWidth = 4 * k;
    for (var i = -h; i < w + h; i += 30 * k) {
      ctx.beginPath();
      ctx.moveTo(x + i, y + h);
      ctx.lineTo(x + i + h * 0.55, y);
      ctx.stroke();
    }
    ctx.restore();

    ctx.fillStyle = '#ff8a92';
    if (gapIsBottom) ctx.fillRect(x + 4 * k, y + h - 5 * k, w - 8 * k, 5 * k);
    else ctx.fillRect(x + 4 * k, y, w - 8 * k, 5 * k);
  }

  function drawRocket(k) {
    var tilt = clamp(S.vy / 1500, -0.35, 0.42);
    var g2 = ctx.createRadialGradient(S.rx, S.ry, 2, S.rx, S.ry, 36 * k);
    g2.addColorStop(0, 'rgba(255,255,255,.16)');
    g2.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g2;
    ctx.beginPath(); ctx.arc(S.rx, S.ry, 36 * k, 0, 6.283); ctx.fill();

    ctx.save();
    ctx.translate(S.rx, S.ry);
    ctx.rotate(tilt);

    if (S.thrust) {
      var len = (24 + Math.random() * 16) * k;
      ctx.beginPath();
      ctx.moveTo(-26 * k, -8 * k);
      ctx.lineTo(-26 * k - len, 0);
      ctx.lineTo(-26 * k, 8 * k);
      ctx.closePath();
      var fg = ctx.createLinearGradient(-26 * k, 0, -26 * k - len, 0);
      fg.addColorStop(0, 'rgba(255,255,255,.95)');
      fg.addColorStop(0.45, 'rgba(255,71,87,.85)');
      fg.addColorStop(1, 'rgba(214,48,49,0)');
      ctx.fillStyle = fg; ctx.fill();
    }

    ctx.fillStyle = '#d63031';
    ctx.beginPath(); ctx.moveTo(-22 * k, -12 * k); ctx.lineTo(-38 * k, -25 * k); ctx.lineTo(-27 * k, -5 * k); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-22 * k, 12 * k); ctx.lineTo(-38 * k, 25 * k); ctx.lineTo(-27 * k, 5 * k); ctx.closePath(); ctx.fill();

    ctx.beginPath();
    ctx.moveTo(-26 * k, -12 * k);
    ctx.lineTo(2 * k, -12 * k);
    ctx.quadraticCurveTo(27 * k, 0, 2 * k, 12 * k);
    ctx.lineTo(-26 * k, 12 * k);
    ctx.quadraticCurveTo(-34 * k, 0, -26 * k, -12 * k);
    ctx.closePath();
    ctx.fillStyle = '#f7f7fa';
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(2 * k, -12 * k);
    ctx.quadraticCurveTo(27 * k, 0, 2 * k, 12 * k);
    ctx.closePath();
    ctx.fillStyle = '#d63031';
    ctx.fill();

    ctx.beginPath(); ctx.arc(-7 * k, 0, 5.4 * k, 0, 6.283); ctx.fillStyle = '#0d0d12'; ctx.fill();
    ctx.beginPath(); ctx.arc(-7 * k, 0, 2.1 * k, 0, 6.283); ctx.fillStyle = '#ff4757'; ctx.fill();

    if (S.shield > 0 || S.invuln > 0) {
      ctx.beginPath(); ctx.arc(0, 0, 26 * k, 0, 6.283);
      ctx.strokeStyle = S.invuln > 0 ? 'rgba(255,255,255,.85)' : 'rgba(255,71,87,.9)';
      ctx.lineWidth = 2.2 * k;
      ctx.setLineDash([6 * k, 5 * k]);
      ctx.lineDashOffset = -S.t * 40 * k;
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();
  }

  function draw() {
    var k = u(), w = st.w, h = st.h;
    ctx.save();
    if (S.shake > 0.4) ctx.translate(rnd(-S.shake, S.shake) * 0.45, rnd(-S.shake, S.shake) * 0.45);

    var grd = ctx.createLinearGradient(0, 0, 0, h);
    grd.addColorStop(0, '#171021');
    grd.addColorStop(0.55, '#0c0c13');
    grd.addColorStop(1, '#07070a');
    ctx.fillStyle = grd;
    ctx.fillRect(-40, -40, w + 80, h + 80);

    var gl = ctx.createRadialGradient(w * 0.72, h * 1.05, 10, w * 0.72, h * 1.05, h * 0.95);
    gl.addColorStop(0, 'rgba(214,48,49,.20)');
    gl.addColorStop(1, 'rgba(214,48,49,0)');
    ctx.fillStyle = gl;
    ctx.fillRect(0, 0, w, h);

    for (var s = 0; s < S.stars.length; s++) {
      var stx = S.stars[s];
      ctx.globalAlpha = 0.16 + stx.z * 0.5;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(stx.x, stx.y, stx.r, stx.r);
    }
    ctx.globalAlpha = 1;

    ctx.lineWidth = 2 * k;
    for (var q = 0; q < S.streaks.length; q++) {
      var r = S.streaks[q];
      ctx.strokeStyle = 'rgba(255,255,255,' + r.a + ')';
      ctx.beginPath(); ctx.moveTo(r.x, r.y); ctx.lineTo(r.x + r.len, r.y); ctx.stroke();
    }

    for (var i = 0; i < S.walls.length; i++) {
      var wl = S.walls[i];
      var topH = wl.gy - wl.gh / 2;
      var botY = wl.gy + wl.gh / 2;
      drawBlock(wl.x, -24, wl.w, topH + 24, true, k);
      drawBlock(wl.x, botY, wl.w, h - botY + 24, false, k);

      if (wl.orb && !wl.orb.taken) {
        var pulse = 1 + Math.sin(S.t * 6 + wl.orb.ph) * 0.12;
        var og = ctx.createRadialGradient(wl.orb.x, wl.orb.y, 1, wl.orb.x, wl.orb.y, 27 * k);
        og.addColorStop(0, 'rgba(255,71,87,.55)');
        og.addColorStop(1, 'rgba(255,71,87,0)');
        ctx.fillStyle = og;
        ctx.beginPath(); ctx.arc(wl.orb.x, wl.orb.y, 27 * k, 0, 6.283); ctx.fill();

        ctx.beginPath(); ctx.arc(wl.orb.x, wl.orb.y, 9.5 * k * pulse, 0, 6.283);
        ctx.fillStyle = '#ffffff'; ctx.fill();
        ctx.lineWidth = 2 * k; ctx.strokeStyle = 'rgba(255,71,87,.95)'; ctx.stroke();
      }
    }

    for (var p = 0; p < S.parts.length; p++) {
      var pt = S.parts[p];
      ctx.globalAlpha = Math.max(0, pt.life / pt.max);
      ctx.fillStyle = pt.c;
      ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.r, 0, 6.283); ctx.fill();
    }
    ctx.globalAlpha = 1;

    if (!S.dead) drawRocket(k);

    if (S.floats.length) {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (var f = 0; f < S.floats.length; f++) {
        var ft = S.floats[f];
        ctx.globalAlpha = Math.max(0, ft.life / ft.max);
        ctx.font = '900 ' + Math.round(20 * k) + 'px Cairo, system-ui, sans-serif';
        ctx.fillStyle = '#ffffff';
        ctx.fillText(ft.txt, ft.x, ft.y);
      }
      ctx.globalAlpha = 1;
    }

    var vg = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.34, w / 2, h / 2, Math.max(w, h) * 0.72);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,.5)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, w, h);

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

  function startLoop() {
    if (raf) return;
    lastTs = 0;
    raf = requestAnimationFrame(frame);
  }
  function stopLoop() {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  }

  function startGame() {
    init();
    mode = 'play';
    S.thrust = false;
    startLoop();
  }

  /* ---------- input ---------- */
  function down() {
    if (mode === 'play' && S && !S.dead) S.thrust = true;
  }
  function up() {
    if (S) S.thrust = false;
  }

  stageEl.addEventListener('pointerdown', function (e) {
    if (e.target.closest('button,a,input,.panel')) return;
    e.preventDefault();
    Arcade.unlock();
    if (!shell.running) { Arcade.sfx('start'); shell.start(); return; }
    down();
  });
  window.addEventListener('pointerup', up);
  window.addEventListener('pointercancel', up);
  window.addEventListener('blur', up);
  stageEl.addEventListener('contextmenu', function (e) { e.preventDefault(); });

  document.addEventListener('keydown', function (e) {
    var isThrust = e.code === 'Space' || e.key === ' ' || e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W';
    if (!isThrust) return;
    var tag = (e.target && e.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    e.preventDefault();
    if (!shell.running) {
      if (!e.repeat) { Arcade.unlock(); Arcade.sfx('start'); shell.start(); }
      return;
    }
    down();
  });
  document.addEventListener('keyup', function (e) {
    if (e.code === 'Space' || e.key === ' ' || e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') up();
  });

  document.addEventListener('visibilitychange', function () {
    up();
    if (document.hidden) stopLoop();
    else startLoop();
  });

  st.onresize = function () {
    if (!S) return;
    var k = u();
    S.rx = Math.max(56 * k, st.w * 0.26);
    S.ry = clamp(S.ry, 20 * k, st.h - 20 * k);
    S.stars = seedStars();
    S.streaks = seedStreaks();
    for (var i = 0; i < S.walls.length; i++) {
      S.walls[i].w = 60 * k;
      S.walls[i].gh = S.gapH;
      if (S.walls[i].orb) S.walls[i].orb.x = S.walls[i].x + S.walls[i].w / 2;
    }
  };

  /* ---------- boot ---------- */
  init();
  mode = 'title';
  startLoop();
})();
