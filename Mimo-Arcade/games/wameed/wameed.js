/* وميض - Wameed. Sequence memory on four pads. DOM based, no dependencies. */
(function () {
  'use strict';

  var padsEl = document.getElementById('pads');
  var pads = Array.prototype.slice.call(padsEl.querySelectorAll('.pad'));
  var statusEl = document.getElementById('status');
  var roundEl = document.getElementById('extra');
  var shell = Arcade.shell({ game: 'wameed', onStart: startGame });

  var seq = [];
  var idx = 0;
  var phase = 'idle';        /* idle | show | input | over */
  var timers = [];
  var flashTimers = {};
  var score = 0;

  function clearTimers() {
    for (var i = 0; i < timers.length; i++) clearTimeout(timers[i]);
    timers = [];
    for (var k in flashTimers) { clearTimeout(flashTimers[k]); delete flashTimers[k]; }
    pads.forEach(function (p) { p.classList.remove('lit'); p.classList.remove('bad'); });
  }
  function later(fn, ms) { timers.push(setTimeout(fn, ms)); }

  function setStatus(txt) { statusEl.textContent = txt; }

  function light(i, ms) {
    var p = pads[i];
    if (!p) return;
    p.classList.add('lit');
    Arcade.sfx('pad', i);
    clearTimeout(flashTimers[i]);
    flashTimers[i] = setTimeout(function () { p.classList.remove('lit'); }, ms);
  }

  function init() {
    clearTimers();
    seq = [];
    idx = 0;
    score = 0;
    phase = 'idle';
    shell.setScore(0);
    roundEl.textContent = '1';
  }

  function startGame() {
    init();
    phase = 'show';
    setStatus('استنى...');
    later(function () { nextRound(); }, 500);
  }

  function nextRound() {
    seq.push(Math.floor(Math.random() * 4));
    roundEl.textContent = Arcade.num(seq.length);
    showSeq();
  }

  function showSeq() {
    phase = 'show';
    setStatus('استنى...');
    pads.forEach(function (p) { p.classList.add('locked'); });
    var gap = Math.max(300, 560 - seq.length * 20);
    var lit = Math.round(gap * 0.52);
    var i = 0;
    function step() {
      if (phase !== 'show') return;
      if (i >= seq.length) {
        phase = 'input';
        idx = 0;
        pads.forEach(function (p) { p.classList.remove('locked'); });
        setStatus('دورك');
        return;
      }
      light(seq[i], lit);
      i++;
      later(step, gap);
    }
    later(step, 260);
  }

  function press(i) {
    if (phase !== 'input') return;
    light(i, 170);
    if (seq[idx] === i) {
      idx++;
      if (idx >= seq.length) {
        score += 10;
        shell.setScore(score);
        phase = 'show';
        setStatus('تمام!');
        Arcade.sfx('right');
        pads.forEach(function (p) { p.classList.add('locked'); });
        later(nextRound, 700);
      }
      return;
    }
    fail(i);
  }

  function fail(i) {
    phase = 'over';
    clearTimers();
    pads[i].classList.add('bad');
    Arcade.sfx('wrong');
    setStatus('غلطت');
    later(function () { shell.over(score); }, 700);
  }

  pads.forEach(function (p, i) {
    p.addEventListener('click', function (e) {
      e.preventDefault();
      Arcade.unlock();
      if (!shell.running) { Arcade.sfx('start'); shell.start(); return; }
      press(i);
    });
  });

  document.addEventListener('keydown', function (e) {
    var tag = (e.target && e.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    var n = '1234'.indexOf(e.key);
    if (n >= 0) {
      e.preventDefault();
      if (!shell.running) { Arcade.unlock(); Arcade.sfx('start'); shell.start(); return; }
      press(n);
    } else if (e.code === 'Space' || e.key === ' ') {
      e.preventDefault();
      if (!shell.running && !e.repeat) { Arcade.unlock(); Arcade.sfx('start'); shell.start(); }
    }
  });

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) {
      clearTimers();
      if (phase === 'show' || phase === 'input') {
        phase = 'input';
        setStatus('دورك');
        pads.forEach(function (p) { p.classList.remove('locked'); });
      }
    }
  });

  init();
  setStatus('اضغط «ابدأ»');
})();
