/* Mimo Lab — shared helpers for the heavy projects.
   window.Lab: DOM, storage, canvas, audio, timing, export, keyboard, tabs. */
(function () {
  'use strict';
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));

  function el(tag, attrs, kids) {
    const n = document.createElement(tag);
    if (attrs) for (const k in attrs) {
      if (k === 'class') n.className = attrs[k];
      else if (k === 'html') n.innerHTML = attrs[k];
      else if (k === 'text') n.textContent = attrs[k];
      else if (k.startsWith('on') && typeof attrs[k] === 'function') n.addEventListener(k.slice(2), attrs[k]);
      else if (attrs[k] !== null && attrs[k] !== undefined) n.setAttribute(k, attrs[k]);
    }
    if (kids) (Array.isArray(kids) ? kids : [kids]).forEach(c => c && n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c));
    return n;
  }

  function store(key, fallback) {
    const k = 'mimo:' + key;
    let v = fallback;
    try { const raw = localStorage.getItem(k); if (raw != null) v = JSON.parse(raw); } catch (e) { }
    return {
      get: () => v,
      set: (nv) => { v = nv; try { localStorage.setItem(k, JSON.stringify(nv)); } catch (e) { } return v; },
      clear: () => { v = fallback; try { localStorage.removeItem(k); } catch (e) { } }
    };
  }

  let toastTimer = null;
  function toast(msg) {
    let t = $('.toast');
    if (!t) { t = el('div', { class: 'toast' }); document.body.appendChild(t); }
    t.textContent = msg; t.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('on'), 1900);
  }

  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const rand = (a, b) => a + Math.random() * (b - a);
  const randi = (a, b) => Math.floor(rand(a, b + 1));
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  function rng(seed) {
    let s = seed >>> 0 || 1;
    return function () { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
  }
  const fmt = (n, d) => Number(n).toLocaleString('en-US', { maximumFractionDigits: d == null ? 2 : d });

  function mkCanvas(canvas) {
    const ctx = canvas.getContext('2d');
    function fit() {
      const r = canvas.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.max(1, Math.round(r.width * dpr));
      canvas.height = Math.max(1, Math.round(r.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      return { w: r.width, h: r.height };
    }
    fit();
    if (window.ResizeObserver) new ResizeObserver(() => fit()).observe(canvas);
    return { ctx, fit };
  }

  function loop(fn, opts) {
    let raf = 0, last = performance.now(), running = true, acc = 0;
    const speed = (opts && opts.speed) || 1;
    function step(now) {
      if (!running) return;
      let dt = (now - last) / 1000; last = now;
      if (dt > 0.1) dt = 0.1;
      acc += dt * speed;
      fn(dt, acc);
      raf = requestAnimationFrame(step);
    }
    raf = requestAnimationFrame(step);
    return {
      stop() { running = false; cancelAnimationFrame(raf); },
      start() { if (!running) { running = true; last = performance.now(); raf = requestAnimationFrame(step); } },
      get running() { return running; }
    };
  }

  let actx = null;
  function ac() {
    if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)();
    if (actx.state === 'suspended') actx.resume();
    return actx;
  }
  function tone(o) {
    const c = ac(), t0 = c.currentTime + (o.at || 0);
    const osc = c.createOscillator(), g = c.createGain();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(o.f, t0);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(1, o.to), t0 + (o.dur || .2));
    const peak = (o.gain == null ? .18 : o.gain);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(peak, t0 + .012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + (o.dur || .2));
    osc.connect(g); g.connect(c.destination);
    osc.start(t0); osc.stop(t0 + (o.dur || .2) + .03);
    return osc;
  }
  function noise(o) {
    const c = ac(), dur = o.dur || .15, t0 = c.currentTime + (o.at || 0);
    const buf = c.createBuffer(1, Math.ceil(c.sampleRate * dur), c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
    const src = c.createBufferSource(); src.buffer = buf;
    const f = c.createBiquadFilter(); f.type = o.type || 'highpass'; f.frequency.value = o.hz || 800;
    const g = c.createGain(); g.gain.value = o.gain == null ? .2 : o.gain;
    src.connect(f); f.connect(g); g.connect(c.destination); src.start(t0);
  }

  function download(name, data, type) {
    const blob = data instanceof Blob ? data : new Blob([data], { type: type || 'text/plain;charset=utf-8' });
    const a = el('a', { href: URL.createObjectURL(blob), download: name });
    document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  function saveCanvas(canvas, name) {
    canvas.toBlob(b => { if (b) download(name, b, 'image/png'); }, 'image/png');
  }

  function keys(map) {
    window.addEventListener('keydown', (e) => {
      const tag = (e.target.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || e.target.isContentEditable) return;
      const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      const fn = map[k] || map[e.key];
      if (fn) { e.preventDefault(); fn(e); }
    });
  }

  function tabs(root) {
    const r = root || document;
    const btns = $$('.tab', r), views = $$('.view', r);
    function go(id) {
      btns.forEach(b => b.classList.toggle('on', b.dataset.view === id));
      views.forEach(v => v.classList.toggle('on', v.id === 'v-' + id));
      if (history.replaceState) history.replaceState(null, '', '#' + id);
      window.dispatchEvent(new CustomEvent('tab', { detail: id }));
    }
    btns.forEach(b => b.addEventListener('click', () => go(b.dataset.view)));
    const h = (location.hash || '').replace('#', '');
    go(h && $('#v-' + h) ? h : (btns[0] && btns[0].dataset.view));
    return { go };
  }

  function copy(text) {
    if (navigator.clipboard) navigator.clipboard.writeText(text).then(() => toast('Copied')).catch(() => toast('Copy failed'));
    else toast('Copy not available');
  }

  const fmtTime = (s) => {
    s = Math.max(0, Math.floor(s));
    const m = Math.floor(s / 60), r = s % 60;
    return m + ':' + String(r).padStart(2, '0');
  };

  window.Lab = { $, $$, el, store, toast, clamp, lerp, rand, randi, pick, rng, fmt, fmtTime, mkCanvas, loop, ac, tone, noise, download, saveCanvas, keys, tabs, copy };
})();
