/* نبض - Nabd. Stop the sweeping marker inside the white zone. Canvas 2D, no dependencies. */
(function () {
  'use strict';

  var cv = document.getElementById('cv');
  var stageEl = document.getElementById('stage');
  var st = Arcade.stage(cv);
  var ctx = st.ctx;
  var livesEl = document.getElementById('extra');

  var shell = Arcade.shell({ game: 'nabd', onStart: startGame });

  var S = null;
  var mode = 'title';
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

  function bar() {
    var pad = Math.max(26, st.w * 0.07);
    return { x0: pad, x1: st.w - pad, y: st.h * 0.52, h: Math.max(18, 44 * u()) };
  }
  function bx(p) {
    var b = bar();
    return b.x0 + (b.x1 - b.x0) * p;
  }

  function init() {
    S = {
      t: 0, score: 0, lives: 3, combo: 0,
      p: 0.18, dir: 1, speed: 0.55,
      zone: { c: 0.55, w: 0.22 },
      rings: [], floats: [], msg: '', msgT: 0, msgC: '#ffffff',
      shake: 0, flash: 0, deadT: 0
    };
    shell.setScore(0);
    shell.setExtra(Arcade.num(S.lives));
    shownScore = -1;
    reported = false;
    moveZone(true);
  }

  function moveZone(initial) {
    var half = S.zone.w / 2;
    var c = 0.5;
    for (var i = 0; i < 20; i++) {
      c = rnd(0.14 + half, 0.86 - half);
      if (initial || Math.abs(c - S.p) > half + 0.1) break;
    }
    S.zone.c = c;
  }

  function addRing(p, color) {
    S.rings.push({ x: bx(p), y: bar().y, r: 6 * u(), max: 90 * u(), life: 1, c: color || '#ffffff' });
  }

  function floatText(x, y, txt, color) {
    S.floats.push({ x: x, y: y, txt: txt, life: 0.9, max: 0.9, c: color || '#ffffff' });
  }

  function press() {
    if (mode !== 'play') return;
    var b = bar();
    var half = S.zone.w / 2;
    var d = Math.abs(S.p - S.zone.c);
    var mx = bx(S.p);

    if (d <= half) {
      var perfect = d <= half * 0.26;
      var gain = perfect ? 25 : 10;
      S.score += gain;
      S.combo++;
      shell.setScore(S.score);
      S.msg = perfect ? 'مثالي!' : 'تمام';
      S.msgC = perfect ? '#ff4757' : '#ffffff';
      S.msgT = 0.85;
      Arcade.sfx(perfect ? 'perfect' : 'right');
      addRing(S.p, perfect ? '#ff4757' : '#ffffff');
      floatText(mx, b.y - 52 * u(), '+' + gain, perfect ? '#ff8a92' : '#ffffff');
      S.zone.w = Math.max(0.055, S.zone.w * 0.94);
      S.speed = Math.min(1.9, S.speed + 0.055);
      moveZone(false);
    } else {
      S.lives--;
      S.combo = 0;
      S.shake = 15;
      S.flash = 0.4;
      S.msg = 'غلط';
      S.msgC = '#ff8a92';
      S.msgT = 0.85;
      Arcade.sfx('wrong');
      addRing(S.p, '#d63031');
      shell.setExtra(Arcade.num(Math.max(0, S.lives)));
      if (S.lives <= 0) {
        mode = 'over';
        S.deadT = 0.85;
      } else {
        S.zone.w = Math.min(0.26, S.zone.w * 1.06);
        moveZone(false);
      }
    }
  }

  function stepFx(dt) {
    for (var i = S.rings.length - 1; i >= 0; i--) {
      var r = S.rings[i];
      r.life -= dt * 1.6;
      r.r += (r.max - r.r) * Math.min(1, dt * 6);
      if (r.life <= 0) S.rings.splice(i, 1);
    }
    for (var f = S.floats.length - 1; f >= 0; f--) {
      var ft = S.floats[f];
      ft.y -= 40 * u() * dt;
      ft.life -= dt;
      if (ft.life <= 0) S.floats.splice(f, 1);
    }
    S.msgT = Math.max(0, S.msgT - dt);
    S.shake = Math.max(0, S.shake - dt * 45);
    S.flash = Math.max(0, S.flash - dt);
  }

  function updateTitle(dt) {
    S.t += dt;
    S.p += S.dir * 0.34 * dt;
    if (S.p > 1) { S.p = 1; S.dir = -1; }
    if (S.p < 0) { S.p = 0; S.dir = 1; }
    stepFx(dt);
  }

  function updatePlay(dt) {
    S.t += dt;
    S.p += S.dir * S.speed * dt;
    if (S.p > 1) { S.p = 1; S.dir = -1; }
    if (S.p < 0) { S.p = 0; S.dir = 1; }
    stepFx(dt);
    if (S.score !== shownScore) { shownScore = S.score; shell.setScore(S.score); }
  }

  function updateOver(dt) {
    S.t += dt;
    S.deadT -= dt;
    stepFx(dt);
    if (S.deadT <= 0 && !reported) {
      reported = true;
      shell.over(S.score);
    }
  }

  function draw() {
    var k = u(), b = bar();
    ctx.save();
    if (S.shake > 0.4) ctx.translate(rnd(-S.shake, S.shake) * 0.4, rnd(-S.shake, S.shake) * 0.4);

    var g = ctx.createLinearGradient(0, 0, 0, st.h);
    g.addColorStop(0, '#12101a');
    g.addColorStop(0.6, '#0b0b11');
    g.addColorStop(1, '#07070a');
    ctx.fillStyle = g;
    ctx.fillRect(-40, -40, st.w + 80, st.h + 80);

    /* faint grid */
    ctx.strokeStyle = 'rgba(255,255,255,.035)';
    ctx.lineWidth = 1;
    var stepX = Math.max(40, st.w / 18);
    for (var x = 0; x < st.w; x += stepX) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, st.h); ctx.stroke();
    }

    /* slow pulse rings behind everything */
    var period = 2.4;
    for (var pr = 0; pr < 2; pr++) {
      var ph = ((S.t + pr * period / 2) % period) / period;
      var rad = ph * Math.max(st.w, st.h) * 0.55;
      ctx.globalAlpha = (1 - ph) * 0.13;
      ctx.strokeStyle = '#ff4757';
      ctx.lineWidth = 2 * k;
      ctx.beginPath(); ctx.arc(st.w / 2, st.h / 2, rad, 0, 6.283); ctx.stroke();
    }
    ctx.globalAlpha = 1;

    /* glow behind the bar */
    var gl = ctx.createRadialGradient(st.w / 2, b.y, 10, st.w / 2, b.y, st.w * 0.55);
    gl.addColorStop(0, 'rgba(214,48,49,.16)');
    gl.addColorStop(1, 'rgba(214,48,49,0)');
    ctx.fillStyle = gl;
    ctx.fillRect(0, 0, st.w, st.h);

    /* track */
    ctx.fillStyle = '#14141c';
    rr(b.x0 - 6, b.y - b.h / 2 - 6, (b.x1 - b.x0) + 12, b.h + 12, 14 * k);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.10)';
    ctx.lineWidth = 1.5 * k;
    ctx.stroke();

    /* ticks */
    ctx.strokeStyle = 'rgba(255,255,255,.10)';
    for (var i = 0; i <= 10; i++) {
      var tx = b.x0 + (b.x1 - b.x0) * (i / 10);
      ctx.beginPath();
      ctx.moveTo(tx, b.y - b.h / 2 - 12 * k);
      ctx.lineTo(tx, b.y - b.h / 2 - (i % 5 === 0 ? 22 : 17) * k);
      ctx.stroke();
    }

    /* zone */
    var zx = b.x0 + (b.x1 - b.x0) * (S.zone.c - S.zone.w / 2);
    var zw = (b.x1 - b.x0) * S.zone.w;
    ctx.save();
    ctx.shadowColor = 'rgba(255,255,255,.55)';
    ctx.shadowBlur = 16 * k;
    ctx.fillStyle = '#ffffff';
    rr(zx, b.y - b.h / 2, zw, b.h, 8 * k);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = 'rgba(214,48,49,.85)';
    rr(zx + zw / 2 - 1.4 * k, b.y - b.h / 2 + 3 * k, 2.8 * k, b.h - 6 * k, 1.4 * k);
    ctx.fill();

    /* marker */
    var mx = bx(S.p);
    var mh = b.h + 34 * k;
    ctx.save();
    ctx.shadowColor = 'rgba(255,71,87,.95)';
    ctx.shadowBlur = 22 * k;
    var mg = ctx.createLinearGradient(mx, b.y - mh / 2, mx, b.y + mh / 2);
    mg.addColorStop(0, '#ff8a92');
    mg.addColorStop(0.5, '#ff4757');
    mg.addColorStop(1, '#d63031');
    ctx.fillStyle = mg;
    rr(mx - 4.5 * k, b.y - mh / 2, 9 * k, mh, 5 * k);
    ctx.fill();
    ctx.restore();

    /* rings */
    for (var r = 0; r < S.rings.length; r++) {
      var ring = S.rings[r];
      ctx.globalAlpha = Math.max(0, ring.life) * 0.55;
      ctx.strokeStyle = ring.c;
      ctx.lineWidth = 3 * k;
      ctx.beginPath(); ctx.arc(ring.x, ring.y, ring.r, 0, 6.283); ctx.stroke();
    }
    ctx.globalAlpha = 1;

    /* combo */
    if (S.combo >= 2) {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '700 ' + Math.round(17 * k) + 'px Cairo, system-ui, sans-serif';
      ctx.fillStyle = 'rgba(255,255,255,.45)';
      ctx.fillText(Arcade.num(S.combo) + ' متتالية', st.w / 2, b.y + b.h / 2 + 40 * k);
    }

    /* message */
    if (S.msgT > 0) {
      var a = Math.min(1, S.msgT / 0.35);
      ctx.globalAlpha = a;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '900 ' + Math.round(34 * k) + 'px Cairo, system-ui, sans-serif';
      ctx.fillStyle = S.msgC;
      ctx.fillText(S.msg, st.w / 2, b.y - 90 * k);
      ctx.globalAlpha = 1;
    }

    /* floats */
    if (S.floats.length) {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (var f = 0; f < S.floats.length; f++) {
        var ft = S.floats[f];
        ctx.globalAlpha = Math.max(0, ft.life / ft.max);
        ctx.font = '900 ' + Math.round(20 * k) + 'px Cairo, system-ui, sans-serif';
        ctx.fillStyle = ft.c;
        ctx.fillText(ft.txt, ft.x, ft.y);
      }
      ctx.globalAlpha = 1;
    }

    if (S.flash > 0) {
      ctx.fillStyle = 'rgba(214,48,49,' + (S.flash * 0.3) + ')';
      ctx.fillRect(0, 0, st.w, st.h);
    }

    var vg = ctx.createRadialGradient(st.w / 2, st.h / 2, Math.min(st.w, st.h) * 0.32, st.w / 2, st.h / 2, Math.max(st.w, st.h) * 0.72);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,.5)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, st.w, st.h);
    ctx.restore();
  }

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

  stageEl.addEventListener('pointerdown', function (e) {
    if (e.target.closest('button,a,input,.panel')) return;
    e.preventDefault();
    Arcade.unlock();
    if (!shell.running) { Arcade.sfx('start'); shell.start(); return; }
    press();
  });
  stageEl.addEventListener('contextmenu', function (e) { e.preventDefault(); });

  document.addEventListener('keydown', function (e) {
    var tag = (e.target && e.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (e.code === 'Space' || e.key === ' ') {
      e.preventDefault();
      if (!shell.running) {
        if (!e.repeat) { Arcade.unlock(); Arcade.sfx('start'); shell.start(); }
        return;
      }
      if (!e.repeat) press();
    }
  });

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) stopLoop(); else startLoop();
  });

  st.onresize = function () {};

  init();
  mode = 'title';
  startLoop();
})();
