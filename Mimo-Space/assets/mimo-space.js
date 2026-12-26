/* Mimo Space · 302699 — station engine */
(function(){
'use strict';

/* ===== assets/js/core.js ===== */
/* ============================================================
   core — dom helpers, storage, events, arabic text utilities
   ============================================================ */

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

function el(tag, props = {}, ...kids) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === 'class') node.className = v;
    else if (k === 'html') node.innerHTML = v;
    else if (k === 'text') node.textContent = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(node.style, v);
    else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'dataset') Object.assign(node.dataset, v);
    else node.setAttribute(k, v);
  }
  for (const kid of kids.flat()) {
    if (kid == null || kid === false) continue;
    node.appendChild(typeof kid === 'string' ? document.createTextNode(kid) : kid);
  }
  return node;
}

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const raf = (fn) => requestAnimationFrame(fn);

/* FNV-1a — stable hashing for procedural art */
function hash(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = (h + (h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24)) >>> 0;
  }
  return h >>> 0;
}

/* mulberry32 — small deterministic PRNG */
function rng(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* Arabic-aware normalisation for instant search */
const TASHKEEL = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g;
function norm(input) {
  if (!input) return '';
  return String(input)
    .toLowerCase()
    .replace(TASHKEEL, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

const escapeHtml = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* wrap query tokens in <mark> inside already-escaped text */
function highlight(text, query) {
  const safe = escapeHtml(text);
  const tokens = norm(query).split(' ').filter((t) => t.length > 1);
  if (!tokens.length) return safe;
  let out = safe;
  for (const t of tokens) {
    try {
      const re = new RegExp(`(${t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gu');
      out = out.replace(re, '<mark>$1</mark>');
    } catch { /* ignore */ }
  }
  return out;
}

const fmt = (n) => Number(n || 0).toLocaleString('en-US');

/* ---------------- storage ---------------- */
const PREFIX = 'ms2:';
const store = {
  get(key, fallback = null) {
    try {
      const raw = localStorage.getItem(PREFIX + key);
      return raw == null ? fallback : JSON.parse(raw);
    } catch { return fallback; }
  },
  set(key, value) {
    try { localStorage.setItem(PREFIX + key, JSON.stringify(value)); } catch { /* quota */ }
    return value;
  },
  del(key) {
    try { localStorage.removeItem(PREFIX + key); } catch { /* noop */ }
  },
};

/* ---------------- events ---------------- */
const handlers = new Map();
const bus = {
  on(name, fn) {
    if (!handlers.has(name)) handlers.set(name, new Set());
    handlers.get(name).add(fn);
    return () => handlers.get(name)?.delete(fn);
  },
  emit(name, payload) {
    handlers.get(name)?.forEach((fn) => {
      try { fn(payload); } catch (err) { console.warn('[bus]', name, err); }
    });
  },
};

/* ---------------- ui bits ---------------- */
let toastTimer = 0;
function toast(message, ms = 2400) {
  const node = $('#toast');
  if (!node) return;
  node.textContent = message;
  node.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => node.classList.remove('on'), ms);
}

const isMobile = () => window.matchMedia('(max-width: 760px)').matches;
const reducedMotion = () =>
  document.body.classList.contains('no-motion') ||
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function debounce(fn, ms = 80) {
  let t = 0;
  return (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), ms);
  };
}

const svgIcon = (path, extra = '') =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" ${extra}>${path}</svg>`;

function copyText(text) {
  if (navigator.clipboard?.writeText) {
    return navigator.clipboard.writeText(text).then(() => true).catch(() => fallbackCopy(text));
  }
  return Promise.resolve(fallbackCopy(text));
}
function fallbackCopy(text) {
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.cssText = 'position:fixed;top:-1000px;opacity:0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch { return false; }
}


/* ===== assets/js/sound.js ===== */
/* ============================================================
   sound — every effect is synthesised in the browser (no files)
   ============================================================ */

const KEY = 'sound';
const VOL_KEY = 'volume';

class SoundEngine {
  constructor() {
    this.enabled = store.get(KEY, true) !== false;
    this.volume = Number(store.get(VOL_KEY, 0.55)) || 0.55;
    this.ctx = null;
    this.master = null;
    this.armed = false;
    this._last = 0;
  }

  ensure(force = false) {
    if (!this.armed && !force) return null;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try {
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.volume * 0.42;
        this.master.connect(this.ctx.destination);
      } catch { return null; }
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    return this.ctx;
  }

  setEnabled(on) {
    this.enabled = !!on;
    store.set(KEY, this.enabled);
    document.body.classList.toggle('muted', !this.enabled);
    bus.emit('sound:change', this.enabled);
    if (this.enabled) this.play('toggle');
    return this.enabled;
  }

  toggle() { return this.setEnabled(!this.enabled); }

  setVolume(v) {
    this.volume = Math.max(0, Math.min(1, Number(v)));
    store.set(VOL_KEY, this.volume);
    if (this.master) this.master.gain.value = this.volume * 0.42;
    bus.emit('volume:change', this.volume);
  }

  tone({ f = 440, to = null, dur = 0.09, type = 'sine', gain = 0.22, delay = 0, curve = 'exp' }) {
    const ctx = this.ensure();
    if (!ctx) return;
    if (!ctx) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f, t0);
    if (to != null) {
      if (curve === 'exp') osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), t0 + dur);
      else osc.frequency.linearRampToValueAtTime(Math.max(20, to), t0 + dur);
    }
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + Math.min(0.012, dur * 0.3));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.03);
  }

  noise({ dur = 0.18, gain = 0.12, delay = 0, from = 2400, to = 240 }) {
    const ctx = this.ensure();
    if (!ctx) return;
    if (!ctx) return;
    const t0 = ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(from, t0);
    filter.frequency.exponentialRampToValueAtTime(to, t0 + dur);
    filter.Q.value = 0.9;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter).connect(g).connect(this.master);
    src.start(t0);
  }

  play(name) {
    if (!this.enabled) return;
    const now = performance.now();
    if (now - this._last < 24) return;
    this._last = now;
    switch (name) {
      case 'hover': this.tone({ f: 1180, to: 1320, dur: 0.035, type: 'sine', gain: 0.05 }); break;
      case 'tap': this.tone({ f: 520, to: 300, dur: 0.06, type: 'triangle', gain: 0.14 }); break;
      case 'click': this.tone({ f: 700, to: 420, dur: 0.05, type: 'square', gain: 0.07 }); break;
      case 'open':
        this.tone({ f: 320, to: 560, dur: 0.1, type: 'triangle', gain: 0.13 });
        this.tone({ f: 640, to: 880, dur: 0.12, type: 'sine', gain: 0.07, delay: 0.05 });
        break;
      case 'close':
        this.tone({ f: 520, to: 200, dur: 0.12, type: 'triangle', gain: 0.12 });
        break;
      case 'blip': this.tone({ f: 880, dur: 0.05, type: 'square', gain: 0.06 }); break;
      case 'error':
        this.tone({ f: 220, to: 160, dur: 0.16, type: 'sawtooth', gain: 0.1 });
        break;
      case 'whoosh': this.noise({ dur: 0.26, gain: 0.09, from: 1800, to: 200 }); break;
      case 'boot':
        [0, 0.12, 0.24, 0.38].forEach((d, i) => {
          const notes = [174.6, 261.6, 349.2, 523.3];
          this.tone({ f: notes[i], to: notes[i] * 1.01, dur: 0.7, type: 'sine', gain: 0.1, delay: d });
        });
        this.noise({ dur: 0.9, gain: 0.05, from: 900, to: 120, delay: 0.1 });
        break;
      case 'confirm':
        this.tone({ f: 660, dur: 0.07, type: 'sine', gain: 0.1 });
        this.tone({ f: 990, dur: 0.1, type: 'sine', gain: 0.08, delay: 0.07 });
        break;
      case 'toggle': this.tone({ f: 760, to: 980, dur: 0.08, type: 'sine', gain: 0.1 }); break;
      case 'snap': this.tone({ f: 300, to: 180, dur: 0.08, type: 'square', gain: 0.07 }); break;
      default: this.tone({ f: 440, dur: 0.05, gain: 0.06 });
    }
  }
}

const sound = new SoundEngine();

/* first gesture unlocks audio in browsers that block autoplay */
let unlocked = false;
function unlockAudioOnGesture() {
  if (unlocked) return;
  const go = () => {
    unlocked = true;
    sound.armed = true;
    if (sound.enabled) sound.ensure();
    window.removeEventListener('pointerdown', go);
    window.removeEventListener('keydown', go);
  };
  window.addEventListener('pointerdown', go, { once: true, passive: true });
  window.addEventListener('keydown', go, { once: true });
}


/* ===== assets/js/data.js ===== */
/* ============================================================
   data — app registry, categories, and the dossier content
   ============================================================ */

const CATS = {
  all: { label: 'الكل', emoji: '◈', color: '#ff4757' },
  p2060: { label: 'أحدث المشاريع', emoji: '✦', color: '#ff2d55' },
  games: { label: 'ألعاب', emoji: '🎮', color: '#ff6b3d' },
  tools: { label: 'أدوات', emoji: '🧰', color: '#ff8a5c' },
  apps: { label: 'تطبيقات', emoji: '📱', color: '#ff4757' },
  creative: { label: 'إبداعي', emoji: '🎨', color: '#ff5fa2' },
  experiments: { label: 'تجارب', emoji: '🧪', color: '#ffb547' },
};

const catOf = (key) => CATS[key] || { label: key || 'مشروع', emoji: '◈', color: '#ff4757' };

const icon = (paths) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${paths}</svg>`;

const APPS = [
  {
    id: 'archive',
    title: 'الأرشيف',
    sub: 'كل المشاريع',
    icon: icon('<path d="M3 7h6l2 2h10v10H3z"/><path d="M3 7V5h6l2 2"/>'),
    w: 940, h: 640,
  },
  {
    id: 'starmap',
    title: 'خريطة المشاريع',
    sub: 'مجموعات نجمية',
    icon: icon('<circle cx="12" cy="12" r="3"/><ellipse cx="12" cy="12" rx="10" ry="4.6" transform="rotate(-24 12 12)"/>'),
    w: 900, h: 620,
  },
  {
    id: 'dossier',
    title: 'السيرة',
    sub: 'ملف أحمد',
    icon: icon('<rect x="3" y="5" width="18" height="14" rx="2.5"/><circle cx="9" cy="11" r="2.2"/><path d="M5.8 16c.7-1.6 2-2.4 3.2-2.4s2.5.8 3.2 2.4"/><path d="M15 10h4M15 13.5h4"/>'),
    w: 640, h: 660,
  },
  {
    id: 'signals',
    title: 'القنوات',
    sub: 'يوتيوب وتيك توك',
    icon: icon('<path d="M12 3v6"/><circle cx="12" cy="14" r="2.4"/><path d="M7.4 9.4a6.5 6.5 0 0 0 0 9.2M16.6 9.4a6.5 6.5 0 0 1 0 9.2"/>'),
    w: 560, h: 580,
  },
  {
    id: 'uplink',
    title: 'التواصل',
    sub: 'أبعت رسالة',
    icon: icon('<path d="M4 12a8 8 0 0 1 16 0"/><path d="M4 12v5a2 2 0 0 0 2 2h1v-7H6a2 2 0 0 0-2 2z"/><path d="M20 12v5a2 2 0 0 1-2 2h-1v-7h1a2 2 0 0 1 2 2z"/>'),
    w: 540, h: 580,
  },
  {
    id: 'terminal',
    title: 'الطرفية',
    sub: 'أوامر سريعة',
    icon: icon('<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="m7 10 3 2.4-3 2.4M13 15h4"/>'),
    w: 700, h: 470,
  },
  {
    id: 'settings',
    title: 'الإعدادات',
    sub: 'ضبط المحطة',
    icon: icon('<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2.2"/><circle cx="9" cy="17" r="2.2"/>'),
    w: 560, h: 620,
  },
];

const appOf = (id) => APPS.find((a) => a.id === id);

/* ------------------------------------------------------------------ */
/* dossier                                                             */
/* ------------------------------------------------------------------ */
const DOSSIER = {
  name: 'أحمد قنانة',
  latin: 'Ahmed Qunana',
  role: 'مبرمج واجهات ويب',
  initial: 'أ',
  tagline: 'ببني الحاجة كاملة من الصفر: الفكرة، التصميم، الكود، والنشر.',
  about:
    'أنا أحمد قنانة، مبرمج ويب مصري ببني الحاجة كاملة من الصفر: الفكرة، التصميم، الكود، والنشر. بدأت بالـ HTML والـ CSS، وبعدها بقيت أبني تطبيقات ويب شغالة بـ JavaScript من غير أي مكتبة خارجية. كل شغلي بينزل تحت اسم Mimo.',
  skills: [
    { group: 'تطوير الويب', items: ['HTML5', 'CSS3', 'JavaScript', 'بدون مكتبات خارجية', 'تصميم متجاوب', 'Canvas 2D', 'أنيميشن CSS', 'واجهات عربي RTL'] },
    { group: 'النشر', items: ['GitHub', 'GitHub Pages'] },
    { group: 'المحتوى', items: ['أفكار فيديو', 'عنوان ووصف وهاشتاجات', 'جدولة نشر يومية'] },
  ],
  work: [
    {
      title: 'أرشيف مشاريع الويب',
      year: '2026',
      text: 'مشاريع ويب منشورة على GitHub Pages، مقسومة على تصنيفات: ألعاب، أدوات، تطبيقات، إبداعي، تجارب، وقسم أحدث المشاريع. كلهم في معرض واحد تحت اسم Mimo، مقسّم بفلاتر وبحث فوري، وكل مشروع ليه صفحة مستقلة ووصف.',
      live: true,
    },
    {
      title: 'Mimo OS · نظام تشغيل جوه المتصفح',
      year: '2026',
      text: 'شاشة إقلاع ودخول، مدير ملفات، وأكتر من 10 تطبيقات جوّه النظام، كله شغال في المتصفح.',
    },
    {
      title: 'Mimo World · معرض ثلاثي الأبعاد',
      year: '2026',
      text: 'عالم بيتحرك فيه الزائر بالكيبورد (WASD) ويفتح المشاريع من أبواب جوه العالم.',
    },
    {
      title: 'Mimo WordBeat · الكلمة تبقى موسيقى',
      year: '2026',
      text: 'بتحوّل أي كلمة بتكتبها لمقطوعة موسيقية، من غير أي ملف صوتي أو مكتبة.',
    },
    {
      title: 'Mimo Space · المحطة دي',
      year: '2026',
      text: 'واجهة أرشيف بمستوى نظام تشغيل: نوافذ بتتسحب وتتكبّر، بحث فوري في كل المشاريع، خريطة نجمية، طرفية أوامر، وأصوات مولّدة من المتصفح.',
    },
  ],
  education: [
    { title: 'الصف الثالث الإعدادي · مسار لغات', year: '2026 / 2027', text: 'من الأوائل في المدرسة، وبستعد حاليًا لامتحانات القبول في مدارس المتفوقين في العلوم والتكنولوجيا (STEM).' },
    { title: 'اللغات', year: '', text: 'العربية: اللغة الأم · الإنجليزية: دراسة بمدرسة لغات.' },
  ],
  courses: [
    { title: 'براعم مصر الرقمية', text: 'مخلص البرنامج بالكامل.' },
    { title: 'كورس هواوي — براعم مصر الرقمية', text: 'كورس هواوي جوه برنامج براعم مصر الرقمية.' },
    { title: 'أشبال مصر الرقمية', text: 'خلصت أول دفعتين (كورس هواوي).' },
  ],
  interests: [
    { title: 'تعديل الهاردوير', text: 'ركّبت كيبورد قديم وصلّحته بإيدي.' },
    { title: 'تخصيص الواجهات', text: 'بظبّط شكل الويندوز والكروم على جهازي لحد التفاصيل الصغيرة.' },
    { title: 'محتوى AI', text: 'كتابة برومبتات للصور والفيديو، وشخصيات كوميدية مصرية.' },
    { title: 'الألعاب', text: 'Minecraft و GTA San Andreas.' },
  ],
  contact: [
    { label: 'الإيميل', value: 'ahmedemadknana@gmail.com', href: 'mailto:ahmedemadknana@gmail.com', ico: '✉️' },
    { label: 'واتساب', value: '+20 10 2273 4368', href: 'https://wa.me/201022734368', ico: '💬' },
    { label: 'GitHub', value: 'github.com/ahmedemad0311', href: 'https://github.com/ahmedemad0311', ico: '⌥' },
    { label: 'المعرض', value: 'ahmedemad0311.github.io/Ahmed-Qunana-Portfolio', href: 'https://ahmedemad0311.github.io/Ahmed-Qunana-Portfolio/', ico: '🗂️' },
  ],
  channels: [
    {
      id: 'yt',
      ico: '▶',
      name: 'Random history tricks · يوتيوب',
      text: 'سلسلة شورتس عن تاريخ الحاجات العشوائية، من ترتيب حروف الكيبورد لحد البابل راب، بأسلوب ستيكمان سريع ومعلومة واحدة واضحة في كل فيديو.',
      meta: 'جدول نشر 3 فيديوهات في اليوم · 17:00 / 19:00 / 21:00',
      href: 'https://www.youtube.com/@MimoRandomHistory',
    },
    {
      id: 'tt',
      ico: '♪',
      name: 'Mimo Random History · تيك توك',
      text: 'نفس الحلقات بتتنشر على تيك توك، مع مراعاة إن كل منصة ليها إيقاع نشر مختلف.',
      meta: 'منذ ديسمبر 2026',
      href: 'https://www.tiktok.com/@mimorandomhistory',
    },
  ],
};

const PORTFOLIO_URL = 'https://ahmedemad0311.github.io/Ahmed-Qunana-Portfolio/';


/* ===== assets/js/data.projects.js ===== */
/* Mimo Space - offline fallback snapshot of the portfolio (generated from the live portfolio page).
   The app refreshes this from the live portfolio on every load when the network allows. */
const FALLBACK_PROJECTS = [{"n":"Mimo Sokoban","d":"لعبة الصناديق بـ5 مراحل: حرّك العامل وحط كل صندوق على الهدف، بتراجع وحركات محسوبة، وبتشتغل بالكيبورد أو بأزرار على الموبايل.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Sokoban/","c":"games","i":"📦","t":[],"l":"معاينة Mimo Sokoban 🔗"},{"n":"Mimo Game Hub","d":"خمس ألعاب صغيرة في مكان واحد بقائمة اختيار، وكل لعبة بتحفظ أفضل نتيجة ليك في لوحة أعلى النتائج.","u":"https://ahmedemad0311.github.io/Mimo-Games/","c":"games","i":"🎮","t":[],"l":"معاينة Mimo Game Hub 🔗"},{"n":"Mimo World","d":"عالم 3D تمشي فيه بنفسك بـ WASD أو باللمس، بأبواب ومهام وميني ماب وأصوات مولّدة من المتصفح.","u":"https://ahmedemad0311.github.io/Mimo-World/","c":"games","i":"🚪","t":[],"l":"معاينة Mimo World 🔗"},{"n":"Mimo Chess","d":"شطرنج كامل بقواعده بتلعب ضد كمبيوتر بيفكر: تلات مستويات صعوبة، حركات قانونية بس، تراجع عن الحركة، ومؤشر للمادة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Chess/","c":"games","i":"♟️","t":[],"l":"معاينة Mimo Chess 🔗"},{"n":"Mimo TypeRacer","d":"سباق كتابة: الكلمات بتنزل من فوق واكتبها قبل ما تلمس الأرض، بسرعة بتزيد مع مستواك، بنقط وقلوب ونتيجة في الآخر.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-TypeRacer/","c":"games","i":"⌨️","t":[],"l":"معاينة Mimo TypeRacer 🔗"},{"n":"Mimo Maze3D","d":"متاهة ثلاثية الأبعاد بتتولد عشوائي كل مرة: اوصل للنجمة المضيئة بأسرع وقت بالكيبورد أو بالأسهم، بعدّاد وقت ومستوى وأحسن وقت محفوظ.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Maze3D/","c":"games","i":"🧊","t":[],"l":"معاينة Mimo Maze3D 🔗"},{"n":"Mimo Quiz","d":"مسابقة 12 سؤال عام بالعربي، كل سؤال 15 ثانية والعدّاد بيجري، بنقاط ونتيجة نهائية في الآخر وزرار بدء قبل ما تبدأ.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Quiz/","c":"games","i":"❓","t":[],"l":"معاينة Mimo Quiz 🔗"},{"n":"Mimo Snake","d":"الثعبان الكلاسيكي: كُل التفاح وكبّر نفسك من غير ما تخبط في نفسك أو في الحيطة، اسحب بإيدك أو بالأسهم، بسرعة بتزيد وأحسن نتيجة محفوظة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Snake/","c":"games","i":"🐍","t":[],"l":"معاينة Mimo Snake 🔗"},{"n":"Mimo PhotoLevel","d":"ارفع أي صورة وهي تتحول لمرحلة تلعبها: الصورة نفسها هي الخريطة، الأجزاء الغامقة حواجز، وانت بتمشي تجمع الجواهر وتوصل للنهاية.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-PhotoLevel/","c":"games","i":"🖼️","t":[],"l":"معاينة Mimo PhotoLevel 🔗"},{"n":"Mimo Snake 3D","d":"الثعبان بمنظور 3D: مكعبات ليها وش وضلع، شبكة متساوية القياس، أكل بيلمع، سرعة بتزيد كل ما تاكل، ونتيجة بتتحفظ.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Snake3D/","c":"games","i":"🐍","t":[],"l":"معاينة Mimo Snake 3D 🔗"},{"n":"Mimo Typing","d":"تدريب كتابة بالعربي والإنجليزي: جمل عشوائية، تلوين حرف حرف، سرعة بالكلمة في الدقيقة، دقة وأخطاء، ومود 30 أو 60 ثانية.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Typing/","c":"games","i":"⌨️","t":[],"l":"معاينة Mimo Typing 🔗"},{"n":"Mimo Quiz Pro","d":"مسابقة بعشر أسئلة عشوائية من 26 سؤال في البرمجة والجغرافيا والعلوم والرياضة، 15 ثانية للسؤال، وشرح الإجابات في الآخر.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-QuizPro/","c":"games","i":"🧠","t":[],"l":"معاينة Mimo Quiz Pro 🔗"},{"n":"Mimo Platformer","d":"لعبة منصات بتلات مستويات: قفز وجاذبية وصدامات، عملات وأعداء متحركين وكاميرا بتتبعك، وأزرار لمس للموبايل.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Platformer/","c":"games","i":"🏃","t":[],"l":"معاينة Mimo Platformer 🔗"},{"n":"Mimo Tower Defense","d":"لعبة دفاع: 5 موجات أعداء على طريق، تلات أنواع أبراج بمدى وسرعة مختلفة، تطوير كل برج لـ 3 مستويات، وفلوس وأرواح.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-TowerDefense/","c":"games","i":"🏰","t":[],"l":"معاينة Mimo Tower Defense 🔗"},{"n":"Mimo Racing","d":"سباق بمنظور 3D: طريق بيتلوي وعربيات بتيجي عليك، السرعة بتزيد كل ما تمشي، وأفضل مسافة بتتحفظ.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Racing/","c":"games","i":"🏎️","t":[],"l":"معاينة Mimo Racing 🔗"},{"n":"Mimo Tic Tac Toe","d":"لعبة X و O ضد الكمبيوتر بتلات مستويات: عشوائي، متوسط بيهاجم ويدافع، وصعب بيلعب بأفضل حركة ممكنة (مينيماكس) فصعب تكسبه. بتحسب فوزك وتعادلاتك وخسارتك وبتفضل محفوظة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-TicTacToe/","c":"games","i":"❌","t":[],"l":"معاينة Mimo Tic Tac Toe 🔗"},{"n":"Mimo Memory Pro","d":"لعبة ذاكرة بتلات أحجام لحد 6×5: قلب الكروت بأنيميشن 3D، عدّاد حركات ووقت، وأفضل نتيجة بتتحفظ لكل حجم على حدة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-MemoryPro/","c":"games","i":"🧠","t":[],"l":"معاينة Mimo Memory Pro 🔗"},{"n":"Mimo Sudoku","d":"سودوكو بلوحة كاملة وتوليد ألغاز عشوائية كل مرة: تلات صعوبات، تمييز الصف والعمود والمربع، عدّاد وقت وغلطات، مساعدة وتحقق، وشغال بالكيبورد أو بلوحة أرقام على الشاشة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Sudoku/","c":"games","i":"🔢","t":[],"l":"معاينة Mimo Sudoku 🔗"},{"n":"Mimo 2048","d":"لعبة 2048 بدمج الأرقام: سحب باللمس أو أسهم الكيبورد، أنيميشن للدمج، نقاط وأفضل نتيجة محفوظة، وزرار رجوع حركة لو غلطت.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-2048/","c":"games","i":"🔟","t":[],"l":"معاينة Mimo 2048 🔗"},{"n":"Mimo Breakout","d":"كسر الطوب على canvas: 9 أعمدة و5 صفوف بألوان مختلفة، المضرب بيتحرك بالماوس أو الإصبع أو الأسهم، الكورة بتتسارع كل مستوى، تلات حيوات وأفضل نتيجة محفوظة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Breakout/","c":"games","i":"🧱","t":[],"l":"معاينة Mimo Breakout 🔗"},{"n":"Mimo Pong","d":"تنس كلاسيكي بمضربين على canvas: انت ضد الكمبيوتر بتلات مستويات صعوبة، الكورة بتسرع مع كل تبادل، أول واحد يوصل 7 نقط يكسب، وأطول تبادل ليك بيتحفظ.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Pong/","c":"games","i":"🏓","t":[],"l":"معاينة Mimo Pong 🔗"},{"n":"Mimo Space Shooter","d":"لعبة فضاء: مركبتك بتتحرك بالماوس أو الإصبع وبتضرب بـ space، موجات أعداء بتزيد سرعتها كل موجة، نوعين أعداء، انفجارات جزيئات، تلات حيوات وأفضل نتيجة محفوظة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-SpaceShooter/","c":"games","i":"🚀","t":[],"l":"معاينة Mimo Space Shooter 🔗"},{"n":"Mimo Runner","d":"عدّاء لا نهائي: قفزة مزدوجة، عوائق على الأرض وطايرة، عملات بتجمعها، سرعة بتزيد مع المسافة، وخلفية بطبقات بارالاكس مع أفضل مسافة محفوظة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Runner/","c":"games","i":"🏃","t":[],"l":"معاينة Mimo Runner 🔗"},{"n":"Mimo Dice 3D","d":"زهر ثلاثي الأبعاد بيتلف في الفضاء وبيقف على الرقم: من زهرة لـ 3 زهرات، مجموع وأعلى وأقل رقم، سجل آخر 12 رمية، وصوت خفيف لكل رمية.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Dice3D/","c":"games","i":"🎲","t":[],"l":"معاينة Mimo Dice 3D 🔗"},{"n":"Mimo Word Search","d":"كلمات مبعثرة بثلاث أحجام: اسحب على الحروف أفقياً أو رأسياً أو بالقطر، الكلمة بتتعلّم أخضر لما تلاقيها، وعدّاد وقت للعبة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-WordSearch/","c":"games","i":"🔍","t":[],"l":"معاينة Mimo Word Search 🔗"},{"n":"Mimo Solitaire","d":"سوليتير كلونداي كامل: 7 أعمدة و4 أساسات وكومة، اختيار ونقل بالدوس، دبل كليك يودي الكارت على الأساسة، تراجع، وزرار حركة ممكنة لما تقف.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Solitaire/","c":"games","i":"🃏","t":[],"l":"معاينة Mimo Solitaire 🔗"},{"n":"Mimo Stack","d":"لعبة برج: القطع بتتحرك يمين وشمال وانت بتنزلها فوق بعض، وكل جزء بيطلع برة القطعة اللي تحته بيتكسر ويتطاير. أنيميشن ثلاثي الأبعاد، السرعة بتزيد مع الطول، وبيرفكت كومبو لما تحط القطعة بالظبط.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Stack/","c":"games","i":"🧱","t":[],"l":"معاينة Mimo Stack 🔗"},{"n":"Mimo Checkers","d":"ضامة كاملة على لوحة 8×8 ضد كمبيوتر بيفكر: تلات مستويات صعوبة، أكل إجباري وسلاسل أكل متعددة، ملكة بتتحرك في كل الاتجاهات، تراجع عن الحركة، وأنيميشن لكل نقلة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Checkers/","c":"games","i":"⚫","t":[],"l":"معاينة Mimo Checkers 🔗"},{"n":"Mimo Word Guess","d":"خمّن كلمة إنجليزي من 5 حروف في 6 محاولات: أخضر للمكان الصح وأصفر للحرف في مكان تاني، مع كيبورد على الشاشة بيتلوّن وبيشتغل من الموبايل والكيبورد.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-WordGuess/","c":"games","i":"🔤","t":[],"l":"معاينة Mimo Word Guess 🔗"},{"n":"Mimo Dots","d":"لعبة النقط: وصّل بين النقط بخطوط، واللي يقفل المربع بياخده ويلعب تاني — بتلعب ضد الكمبيوتر اللي بيحاول ياخد المربعات الكبيرة، وممكن تكبّر الشبكة لـ7×7.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Dots/","c":"games","i":"⬛","t":[],"l":"معاينة Mimo Dots 🔗"},{"n":"Mimo Hangman","d":"خمّن الكلمة الإنجليزي قبل ما رسمة المشنقة تكتمل: 6 محاولات غلط، تلميح بالعربي لكل كلمة، وكيبورد على الشاشة بيتلوّن بالأخضر للصح والأحمر للغلط.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Hangman/","c":"games","i":"🪢","t":[],"l":"معاينة Mimo Hangman 🔗"},{"n":"Mimo Neon Runner","d":"عدّاء النيون: عدّاء بينور في نفق نيون: بدّل الحارات باللمس وانط فوق العوائق، والسرعة بتزيد كل ما تقعد أطول، وخد النقط اللي بتنور في السكة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-m/neon-runner/","c":"games","i":"🏃","t":["runner","endless","neon"],"l":"معاينة NEONRUN 🔗"},{"n":"Mimo Block Drop","d":"نزول المكعبات: مكعبات بتنزل من فوق، لف وحرّك ونزّلها في مكانها، وكل صف يتكمل بيختفي ويجيبلك نقط. السرعة بتزيد مع كل عشرة صفوف.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-m/block-drop/","c":"games","i":"🟦","t":["blocks","tetris","puzzle"],"l":"معاينة BLOCKDROP 🔗"},{"n":"Mimo Orbit Dodge","d":"مراوغة المدار: مركبة بتلف حوالين كوكب والصواريخ جاية من كل ناحية: اعكس اتجاه الدوران أو غيّر المدار عشان تعدّي، وكل ثانية بتعيشها نقط.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-m/orbit-dodge/","c":"games","i":"🛰️","t":["space","orbit","dodge"],"l":"معاينة ORBITDODGE 🔗"},{"n":"Mimo Memory Grid","d":"شبكة الذاكرة: الشبكة بتنوّر مربعات بترتيب معين وانت بتعيده. كل مستوى بيزوّد مربع، ولو غلطت الجولة بتخلص وبتشوف أحسن مستوى وصلتله.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-m/memory-grid/","c":"games","i":"🧩","t":["memory","sequence","brain"],"l":"معاينة MEMOGRID 🔗"},{"n":"Mimo Maze","d":"متاهة بتتولد جديدة كل جولة: لف بصباعك أو استخدم الأسهم، لمّ التلات نقط وبعدين اطلع من الباب قبل ما الوقت يخلص.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-m/maze-mimo/","c":"games","i":"🗺️","t":["maze","puzzle","levels"],"l":"معاينة MAZEMIMO 🔗"},{"n":"Mimo Tap Speed","d":"سرعة اللمس: دايرة بتنور في مكان عشوائي وبتصغر مع الوقت: المسها بأسرع ما يمكن، واللعبة بتحسب متوسط رد فعلك بالملي ثانية وتقييمك في الآخر.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-m/reflex-tap/","c":"games","i":"👆","t":["reflex","speed","timing"],"l":"معاينة REFLEXTAP 🔗"},{"n":"Mimo Stack Tower","d":"برج متوازن: بلوك بيتحرك يمين وشمال وانت بتوقفه باللمس فوق اللي قبله. كل ما تظبطه أكتر البلوك يفضل عريض، والبرج يطول والسقف يبعد.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-m/stack-tower/","c":"games","i":"🏗️","t":["stack","timing","arcade"],"l":"معاينة STACKTOWER 🔗"},{"n":"Mimo Word Hunt","d":"صيد الكلمات: شبكة حروف مليانة كلمات عربية مخبّاة أفقي ورأسي: اسحب صباعك على الحروف بالترتيب تطلع الكلمة، وكل كلمة بتضيف وقت و نقط.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-m/word-hunt/","c":"games","i":"🔎","t":["words","arabic","search"],"l":"معاينة WORDHUNT 🔗"},{"n":"Mimo Beat Tiles","d":"إيقاع المربعات: أربع خانات والنغمات بتنزل: دوس على الخانة وقت ما النغمة توصل الخط بالظبط. الكومبو بيضاعف النقط والغلطة بتكسره.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-m/rhythm-pad/","c":"games","i":"🎛️","t":["rhythm","music","timing"],"l":"معاينة RHYTHMPAD 🔗"},{"n":"Mimo Gravity Flip","d":"قلب الجذب: انت ماشي لوحدك واللمسة بتقلب الجذب: تنقل من الأرض للسقف وتعدّي الأشواك. لمّ الكور وخلي بالك من الفجوات.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-m/gravity-flip/","c":"games","i":"🔄","t":["gravity","runner","one-tap"],"l":"معاينة GRAVFLIP 🔗"},{"n":"Mimo Box","d":"صندوق التجارب: صندوق رمل مفتوح: ارسم بإيدك بأحجام فرشاة مختلفة، والرمل والمية والنار والحمم والأحماض بتتفاعل مع بعض في مشهد حي، و95 عنصر تقدر تجربهم.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Box/","c":"games","i":"⏳","t":["sand","elements","simulation"],"l":"معاينة BOX 🔗"},{"n":"Mimo Pipes","d":"المواسير: لف القطع ووصّل المية من المصدر للحنفية، والعدّاد بيحسب حركاتك ووقتك.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-s/mimo-pipes/","c":"games","i":"🔧","t":["لعبة","شبكات","منطق"],"l":"معاينة PIPES 🔗"},{"n":"Mimo Sliding Puzzle","d":"لغز الانزلاق: رتّب الأرقام من 1 لـ15: حرّك أي قطعة جنب الفراغ، والعدّاد بيحسب حركاتك ووقتك لحد ما ترتّبهم كلهم.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-w/mimo-sliding-puzzle/","c":"games","i":"🧩","t":["لغز","لعبة","أرقام"],"l":"معاينة SLIDING PUZZLE 🔗"},{"n":"Mimo Lights Out","d":"أطفئ الأنوار: لعبة إطفاء الأنوار: كل ضغطة بتقلب المربع واللي حواليه، والمطلوب تطفي اللوحة كلها في أقل حركات.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-x/mimo-lights-out/","c":"games","i":"💡","t":["لغز","لعبة","منطق"],"l":"معاينة LIGHTS OUT 🔗"},{"n":"Mimo Sudoku Solver","d":"حلّال سودوكو: الحل بالتراجع: كل خانة بتجرب أرقامها بالترتيب، ولو الطريق كله قفل بترجع خطوة وتجرب غيرها. اللوحة هنا بتتحل قدامك خانة خانة، وشوف كام مرة احتاج يرجع لورا.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-z/mimo-sudoku/","c":"games","i":"🔢","t":["سودوكو","تراجع","ألغاز"],"l":"معاينة SUDOKU SOLVER 🔗"},{"n":"Mimo Chess Engine","d":"محرك الشطرنج: العب شطرنجًا كامل القواعد ضد محرك يولّد النقلات ويبحث بشجرة ألفا-بيتا قبل كل نقلة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-d/chess-engine/","c":"games","i":"♟️","t":["ألعاب","ذكاء","تحدي"],"l":"معاينة Chess Engine 🔗"},{"n":"Mimo Opening Explorer","d":"مستكشف الافتتاحيات: تختار افتتاحية شطرنج وتشوف نقلاتها بتتلعب على الرقعة نقلة نقلة، مع خطة اللعب والأفكار الأساسية لكل دور.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-g/opening-explorer/","c":"games","i":"♟️","t":["شطرنج","ألعاب"],"l":"معاينة OPENING 🔗"},{"n":"Mimo Platform Run","d":"لعبة منصات: لعبة منصة كاملة بمستوى واحد: اقفز على المنصات، اجمع العملات، اوصل العلم، والوقت والقمم بتتحسب.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-g/skyhop/","c":"games","i":"🌆","t":["ألعاب"],"l":"معاينة SKYHOP 🔗"},{"n":"Mimo Reaction Test","d":"اختبار سرعة الرد: خمس محاولات: تستنى إشارة حمرا تظهر وتدوس بأسرع ما تقدر. الأداة بتقيس بالملي ثانية، وبتطلع متوسطك وأسرع محاولة، وبتفضح أي دوسة بدري.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-j/reaction-test/","c":"games","i":"⚡","t":["reaction","reflex","benchmark"],"l":"معاينة MIMOREFLEX 🔗"},{"n":"Mimo Tetris","d":"تتريس: سبع قطع بتنزل على لوحة عشرة في عشرين. الصف الكامل بيختفي وبيسحب اللي فوقه، والمستوى بيطلع كل عشرة صفوف فالنزول بيسرع. فيه حفظ للقطعة ومكان القطعة الجاية، ونزول سريع بيدي نقط أكتر.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-ae/mimo-tetris/","c":"games","i":"🟦","t":["ألعاب","ألغاز","كلاسيك"],"l":"معاينة TETRIS 🔗"},{"n":"Mimo Air Hockey","d":"هوكي الهوا: قرص على ملعب بلا احتكاك تقريبًا. حرّك مضربك وضرب القرص، والضربة بتتأثر بحركة المضرب مش بمكان التلامس بس. الخصم بيتحرك بنفس الفيزياء، وأول واحد يوصل سبعة يكسب.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-ae/mimo-air-hockey/","c":"games","i":"🏒","t":["ألعاب","فيزياء","رياضة"],"l":"معاينة AIR HOCKEY 🔗"},{"n":"Mimo Pool","d":"بلياردو: طاولة وتسع كرات وست جيوب. اسحب من الكرة البيضا في الاتجاه المعاكس للتصويب، وطول السحب هو القوة. كل كرة بتتصادم بالزاوية اللي بين مراكزها، والسرعة بتتقسم عليها.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-ae/mimo-pool/","c":"games","i":"🎱","t":["ألعاب","فيزياء","بلياردو"],"l":"معاينة POOL 🔗"},{"n":"Mimo Connect Four","d":"أربعة في صف: سبعة أعمدة وستة صفوف وأربعة في صف تكسب. الخصم بيحسب نقلاته ونقلاتك لعمق معين قبل ما يلعب، وكل ما الصعوبة تزيد العمق يزيد.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-af/mimo-connect-four/","c":"games","i":"🔴","t":["ألعاب","ذكاء","لوحة"],"l":"معاينة CONNECT FOUR 🔗"},{"n":"Mimo Reversi","d":"أقراص: ثمانية في ثمانية. كل نقلة بتحاصر صف من أقراص الخصم بين قرصين وبتقلبه للونك، ولو مفيش حصار مفيش نقلة. اللي عدده أكتر في الآخر يكسب.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-af/mimo-reversi/","c":"games","i":"⚫","t":["ألعاب","لوحة","ذكاء"],"l":"معاينة REVERSI 🔗"},{"n":"Mimo Darts","d":"سهام: لوحة عشرين قطاع بحلقات الدبل والتريبل والبول. الضربة بتتحسب بالزاوية والمسافة من المركز، والدقة بتتحكم في تشتت السهم، والماتش من 501 لصفر.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-af/mimo-darts/","c":"games","i":"🎯","t":["ألعاب","رياضة","دقة"],"l":"معاينة DARTS 🔗"},{"n":"Mimo Golf","d":"جولف: ست حفر بعوائق. اسحب من الكرة والفلت، وطول السحب هو القوة. الكرة بترتد عن العوائق وبتدخل الحفرة لو وصلت بطيئة، والنتيجة بتتقاس على البار.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-af/mimo-golf/","c":"games","i":"⛳","t":["ألعاب","فيزياء","رياضة"],"l":"معاينة GOLF 🔗"},{"n":"Mimo Battleship","d":"معركة السفن: خمس سفن مخفية على شبكة ثمانية في ثمانية. اضرب نقطة نقطة، والخصم بيصطاد بنفس الطريقة: عشوائي لحد أول إصابة وبعدها بيلف حواليها.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-af/mimo-battleship/","c":"games","i":"🚢","t":["ألعاب","ذكاء","شبكة"],"l":"معاينة BATTLESHIP 🔗"},{"n":"Mimo Pinball","d":"بين بول: كرة على طاولة مائلة بمخمدات ومضارب. الجاذبية بتسحبها والمضارب بتردها، والمضمدات بتدي نقط والمضاعف بيزيد كل تلات ضربات على نفس المخمد.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-af/mimo-pinball/","c":"games","i":"🎱","t":["ألعاب","فيزياء","طاولة"],"l":"معاينة PINBALL 🔗"},{"n":"Mimo Archery","d":"رماية: قوس وهدف بعشر حلقات. اسحب للتصويب والقوة من طول السحب، والريح والجاذبية بيحرّفوا السهم قبل ما يوصل، فالتصويب لازم يسبق الهدف.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-af/mimo-archery/","c":"games","i":"🏹","t":["ألعاب","دقة","فيزياء"],"l":"معاينة ARCHERY 🔗"},{"n":"Mimo Dominoes","d":"دومينو: قطع من صفر لستة. العب اللي طرفه بيساوي طرف الطاولة، واسحب من المخزن لو مفيش، والخصم بيلعب بنفس القاعدة. اللي يخلص قطعه الأول يكسب.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-af/mimo-dominoes/","c":"games","i":"🁫","t":["ألعاب","لوحة","تفكير"],"l":"معاينة DOMINOES 🔗"},{"n":"Mimo Blackjack","d":"بلاك جاك: واحد وعشرين على طاولة كروت. اسحب كارت أو اقف، والموزع مجبر يسحب لحد سبعتاشر. الآس بواحد أو حداشر وأي صورة بعشرة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-ag/mimo-blackjack/","c":"games","i":"🃏","t":["كروت","حظ","قرار"],"l":"معاينة BLACKJACK 🔗"},{"n":"Mimo Ludo","d":"لودو: أربع قطع لكل لاعب على مسار مربع. الزهر لازم يطلع ستة عشان تنزل قطعة، وأول واحد يوصل قطعه كلها للآخر يكسب.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-ag/mimo-ludo/","c":"games","i":"🎲","t":["لوحة","زهر","سباق"],"l":"معاينة LUDO 🔗"},{"n":"Mimo Basketball","d":"سلة: سلة بتتحرك يمين وشمال. ارسم قوس الرمية بالسحب، والجاذبية بتنزّل الكرة. القوس العالي بيدي وقت أكتر للسلة توصل.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-ag/mimo-basketball/","c":"games","i":"🏀","t":["رياضة","فيزياء","دقة"],"l":"معاينة BASKETBALL 🔗"},{"n":"Mimo Penalty","d":"ركلات الترجيح: خمس ركلات لكل فريق. اضرب والحارس بيتحرك في نفس اللحظة، وبعدها الخصم بيضرب عليك بنفس المنطق.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-ag/mimo-penalty/","c":"games","i":"🥅","t":["رياضة","تحدي","دقة"],"l":"معاينة PENALTY 🔗"},{"n":"Mimo Go","d":"جو: لوحة تسعة في تسعة مع قاعدة الأسر. المجموعة عايشة لو ليها نفس فاضي، ولو اتقفل بتتشال من اللوحة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-ag/mimo-go/","c":"games","i":"⚪","t":["لوحة","استراتيجية","ذكاء"],"l":"معاينة GO 🔗"},{"n":"Mimo Invaders","d":"غزاة: صفوف غزاة بينزلوا موجة بعد موجة. رصاصة واحدة في الهوا، والسرعة بتزيد كل ما عددهم يقل.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-ag/mimo-invaders/","c":"games","i":"👾","t":["ألعاب","سرعة","موجات"],"l":"معاينة INVADERS 🔗"},{"n":"Mimo Bomber","d":"قنابل: ملعب صناديق وقنابل بتفجر في أربع اتجاهات. اكسر الصناديق واجمع نقط من غير ما تتحبس في النار.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-ag/mimo-bomber/","c":"games","i":"💣","t":["ألعاب","تفجير","تخطيط"],"l":"معاينة BOMBER 🔗"},{"n":"Mimo Word Chain","d":"سلسلة كلمات: كلمة تبدأ بآخر حرف في اللي قبلها. إنت واللعبة بالتبادل، وممنوع تكرار، والهدف أطول سلسلة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-ag/mimo-word-chain/","c":"games","i":"🔤","t":["كلمات","لغة","تحدي"],"l":"معاينة WORD CHAIN 🔗"},{"n":"Mimo Mastermind","d":"كاسر الكود: أربع خانات من ست ألوان والتكرار مسموح. النقط بتقولك كام لون صح في المكان الصح وكام لون موجود في مكان غلط.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-ag/mimo-mastermind/","c":"games","i":"🔐","t":["منطق","تخمين","ألغاز"],"l":"معاينة MASTERMIND 🔗"},{"n":"Mimo Nim","d":"نيم: تلات أكوام وسحب من كومة واحدة. اللي ياخد آخر حاجة يكسب، والخصم بيلعب بالـ XOR ويقفل عليك.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-ag/mimo-nim/","c":"games","i":"🪵","t":["رياضيات","استراتيجية","ألغاز"],"l":"معاينة NIM 🔗"},{"n":"Mimo Jigsaw","d":"صور مقطعة: صورة متقسمة ستاشر مربع ومخلوطة. بدّل قطعتين لحد ما كل واحدة ترجع مكانها، والأرقام بتوريك المكان الأصلي.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-ag/mimo-jigsaw/","c":"games","i":"🧩","t":["صور","ألغاز","تركيب"],"l":"معاينة JIGSAW 🔗"},{"n":"Mimo Word Ladder","d":"سلم الكلمات: من كلمة لكلمة بتغيير حرف واحد في كل خطوة، والكلمة الجديدة لازم تكون كلمة حقيقية. السلم بيطول ويقصر حسب اختيارك.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-ag/mimo-word-ladder/","c":"games","i":"🪜","t":["كلمات","لغة","ألغاز"],"l":"معاينة WORD LADDER 🔗"},{"n":"Mimo Backgammon","d":"طاولة: خمسة عشر قطعة والزهر بيحركها: القطعة الوحيدة بتتضرب وبترجع للبار، واللي يطلّع قطعه الأول يكسب.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-ah/mimo-backgammon/","c":"games","i":"🎲","t":["طاولة","زهر","ستراتجية"],"l":"معاينة BACKGAMMON 🔗"},{"n":"Mimo Hanoi","d":"أبراج هانوي: خمسة أقراص وتلاتة أعمدة: انقل البرج كله لعمود تاني بقرص واحد في المرة ومن غير قرص كبير فوق صغير.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-ah/mimo-hanoi/","c":"games","i":"🗼","t":["ألغاز","أبراج","تخطيط"],"l":"معاينة HANOI 🔗"},{"n":"Mimo Peg Solitaire","d":"القطعة الوحيدة: لوحة 33 حفرة: القفز فوق قطعة بيشيلها، والهدف تسيب قطعة واحدة في النص، وكل نقلة بتقلل العدد واحد.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-ah/mimo-peg-solitaire/","c":"games","i":"🕳️","t":["ألغاز","قفز","صبر"],"l":"معاينة PEG SOLITAIRE 🔗"},{"n":"Mimo Mancala","d":"منقلة: اتناشر حفرة وأربع حبات في كل واحدة: اختار حفرة وابذر، ولو آخر حبة نزلت في حفرة فاضية قصادك بتاخد اللي قصادها.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-ah/mimo-mancala/","c":"games","i":"🥜","t":["لوحة","حصى","حساب"],"l":"معاينة MANCALA 🔗"},{"n":"Mimo Flap","d":"طيران: طير بضغطة والجاذبية بتسحبك: عدّي من فتحات بتتحرك كل مرة، ولمسة واحدة في الأرض أو الفتحة تخلص الجولة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-ah/mimo-flap/","c":"games","i":"🐤","t":["ضغطة","أنفاق","سرعة"],"l":"معاينة FLAP 🔗"},{"n":"Mimo Bowling","d":"بولينج: عشرة أقواس في آخر الممر: اسحب للتصويب والكرة بترتد، وكل قوس بيوقع بيدي نقط أكتر من اللي قبله.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-ah/mimo-bowling/","c":"games","i":"🎳","t":["رياضة","تصويب","عشر جولات"],"l":"معاينة BOWLING 🔗"},{"n":"Mimo Lanes","d":"حارات: تلات حارات وعربيات جاية في وشك: حرّك بالأسهم أو بالسحب، والسرعة بتزيد كل ما تعدّي، والخبطة بتوقف الجولة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-ah/mimo-lanes/","c":"games","i":"🛣️","t":["طريق","حارات","سرعة"],"l":"معاينة LANES 🔗"},{"n":"Mimo Hoops","d":"حلقة: حلقة بتلف وكرة لازم تنزل في اللحظة الصح: الضغطة بتطلع كرة والمسافة بينها وبين الحلقة هي اللي بتحسب.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-ah/mimo-hoops/","c":"games","i":"🏀","t":["سلة","قوس","تصويب"],"l":"معاينة HOOPS 🔗"},{"n":"Mimo Dice Poker","d":"زهر بوكر: خمس زهرات وأربع رميات: سيب اللي عايزه وارمِ الباقي، والترتيب من خمسة زي بعض لحد خلاص.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-ah/mimo-dice-poker/","c":"games","i":"♠️","t":["زهر","بوكر","قرار"],"l":"معاينة DICE POKER 🔗"},{"n":"Mimo Catapult","d":"مقلاع: مقلاع وقلعة بعيدة: اسحب للقوة والزاوية خمسة وأربعين، والريح بتحرك المسار فالتصويب بيعوّضها.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-ah/mimo-catapult/","c":"games","i":"🏰","t":["قلعة","زاوية","ريح"],"l":"معاينة CATAPULT 🔗"},{"n":"Mimo Marbles","d":"كور: كور في حلبة: الضربة بتطيّر الكور اللي حوالين المؤشر، والخصم بيضرب في مكان تاني، واللي يفضل معاه كور أكتر يكسب.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-ah/mimo-marbles/","c":"games","i":"🔮","t":["كور","حلبة","ضربة"],"l":"معاينة MARBLES 🔗"},{"n":"Mimo Tennis","d":"تنس: ماتش تنس جانبي: حرّك المضرب والكورة بتسرّع مع كل تبادل، والشبكة بترد الكورة اللي تخبط فيها.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-ah/mimo-tennis/","c":"games","i":"🎾","t":["تنس","تبادل","مضرب"],"l":"معاينة TENNIS 🔗"},{"n":"Mimo Curling","d":"كيرلنج: حجار على الجليد: دوس ناحية النقطة والحجر يتزحلق ويلف شوية، وأقرب حجر للدايرة ياخد الجولة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-ah/mimo-curling/","c":"games","i":"🥌","t":["جليد","انزلاق","دقة"],"l":"معاينة CURLING 🔗"},{"n":"Mimo Bocce","d":"بوتشي: ملعب رمل وكورة بيضا: ارمي كراتك وأقرب كورة للبيضا تاخد النقطة، والخصم بيرمي بعدك.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-ah/mimo-bocce/","c":"games","i":"🥎","t":["رمل","رمي","قرب"],"l":"معاينة BOCCE 🔗"},{"n":"Mimo Cipher","d":"آلة تشفير: سيزر وفيجينير وأتباش وعكسي على العربي والإنجليزي، وشريط متحرك بيوريك كل حرف بيروح فين.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Cipher/","c":"tools","i":"🔐","t":[],"l":"معاينة Mimo Cipher 🔗"},{"n":"Mimo Weather","d":"طقس لأي مدينة: اكتب اسم المدينة وتشوف الحرارة والحالة والرطوبة والريح، وتحفظ مدنك المفضلة.","u":"https://ahmedemad0311.github.io/Mimo-Weather/","c":"tools","i":"⛅","t":[],"l":"معاينة Mimo Weather 🔗"},{"n":"Mimo Code","d":"محرر كود بملفات HTML وCSS وJS: تكتب وتشوف النتيجة في معاينة مباشرة، وتحفظ مشروعك أو تحمله على جهازك.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Code/","c":"tools","i":"⌨️","t":[],"l":"معاينة Mimo Code 🔗"},{"n":"Mimo Auth","d":"عرض تجريبي لتسجيل الدخول في المتصفح بس (مفيش سيرفر ولا حسابات حقيقية): إنشاء حساب وهمي، تحقق من البيانات، مقياس قوة كلمة السر، سؤال أمان للاستعادة، وجلسة بتفضل مفتوحة. اكتب بيانات وهمية — متستخدمش كلمة سر حقيقية.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Auth/","c":"tools","i":"🔐","t":[],"l":"معاينة Mimo Auth 🔗"},{"n":"Mimo Sheet","d":"شيت إكسل في المتصفح: خلايا قابلة للتعديل ودوال SUM وAVG وMIN وMAX وCOUNT وشريط معادلات، مع حفظ تلقائي وتحميل CSV.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Sheet/","c":"tools","i":"📊","t":[],"l":"معاينة Mimo Sheet 🔗"},{"n":"Mimo Maps","d":"خريطة مصر تفاعلية: 32 مدينة، تكبير وسحب، بحث، وتحدد مدينتين فيحسب المسافة بينهم بالكيلومتر ووقت السواقة التقريبي.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Maps/","c":"tools","i":"🗺️","t":[],"l":"معاينة Mimo Maps 🔗"},{"n":"Mimo Translate","d":"مترجم شغال من غير إنترنت: قاموس أكتر من 150 كلمة وعبارة عربي وإنجليزي، تبديل الاتجاه، نطق بصوت المتصفح، ونسخ.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Translate/","c":"tools","i":"🌐","t":[],"l":"معاينة Mimo Translate 🔗"},{"n":"Mimo Calc Pro","d":"حاسبة علمية: sin وcos وtan وlog وln والجذر والأس والمضروب والنسبة، درجات أو راديان، ذاكرة، وتاريخ عمليات بيتحفظ.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-CalcPro/","c":"tools","i":"🔬","t":[],"l":"معاينة Mimo Calc Pro 🔗"},{"n":"Mimo Clock World","d":"ساعات العالم: 20 مدينة، ساعة تحليلية بتتحرك كل ثانية، التوقيت والفرق عن توقيتك، وتضيف وتشيل أي مدينة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-ClockWorld/","c":"tools","i":"🌍","t":[],"l":"معاينة Mimo Clock World 🔗"},{"n":"Mimo Timer","d":"مؤقت تنازلي بحلقة تقدم: مدد جاهزة أو مخصصة، إيقاف وكمّل، صوت تنبيه لما يخلص، والوقت بيظهر في عنوان التاب.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Timer/","c":"tools","i":"⏲️","t":[],"l":"معاينة Mimo Timer 🔗"},{"n":"Mimo Weather 3D","d":"مشهد جو ثلاثي الأبعاد: مدينة ومباني بعمق، شمس وقمر حسب وقت اليوم، غيوم بتتحرك، مطر وتلج جزيئات، والجو الحقيقي من Open-Meteo مع توقعات 5 أيام ووضع تجريبي لو مفيش نت.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Weather3D/","c":"tools","i":"🌦️","t":[],"l":"معاينة Mimo Weather 3D 🔗"},{"n":"Mimo Password Vault","d":"عرض تجريبي لخزنة كلمات سر جوه المتصفح بس: تشفير AES-GCM بمفتاح مشتق من كلمة سر رئيسية بـ PBKDF2 120 ألف دورة، إضافة ونسخ وحذف، ومولّد كلمات قوية. جرّب ببيانات وهمية — متكتبش كلمات سر حقيقية.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-PasswordVault/","c":"tools","i":"🔐","t":[],"l":"معاينة Mimo Password Vault 🔗"},{"n":"Mimo Unit Converter","d":"تحويل وحدات في 9 فئات: طول ووزن ومساحة وحجم وسرعة ووقت وحرارة وبيانات وزاوية، تحويل في الاتجاهين، تبديل سريع، وقايمة بالتحويلات الشائعة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-UnitConverter/","c":"tools","i":"📐","t":[],"l":"معاينة Mimo Unit Converter 🔗"},{"n":"Mimo Split Bill","d":"تقسيم فاتورة بين أصحابك: كل واحد يكتب دفع كام، البرنامج يحسب نصيبه الحقيقي ويقول مين يدفع لمين كام بأقل عدد تحويلات، مع بقشيش 10 و12 و15٪.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-SplitBill/","c":"tools","i":"🧾","t":[],"l":"معاينة Mimo Split Bill 🔗"},{"n":"Mimo Graph Plotter","d":"ارسم لحد 3 معادلات بدلالة x زي sin(x) و x^2 في نفس اللحظة، واسحب للتحريك وكبّر بعجلة الماوس أو بصباعين على الموبايل، والشبكة بتتظبط تلقائيًا مع التكبير.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-GraphPlotter/","c":"tools","i":"📈","t":[],"l":"معاينة Mimo Graph Plotter 🔗"},{"n":"Mimo Unit Table","d":"محوّل الوحدات: تحوّل الطول والوزن والمساحة والحجم والحرارة والسرعة والبيانات، وتشوف نفس القيمة في كل الوحدات مرة واحدة بدل ما تفتح سبع مواقع.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-n/unit-convert/","c":"tools","i":"📐","t":["units","convert","length"],"l":"معاينة UNIT 🔗"},{"n":"Mimo Zakat","d":"حاسبة الزكاة: تحسب زكاة مالك على النصاب: كاش ودهب وفضة واستثمارات ناقص اللي عليك، وتشوف ٢.٥٪ كام بالظبط وإنت بعيد عن النصاب بكام.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-n/zakat-calc/","c":"tools","i":"🕌","t":["zakat","money","nisab"],"l":"معاينة ZAKAT 🔗"},{"n":"Mimo Salary Tax","d":"ضريبة المرتب في مصر: تدخل مرتبك الشهري وتشوف ضريبة كسب العمل والتأمينات واللي بيوصلك في إيدك، بجدول الشرائح المصري وقاعدة الشريحة اللي بتنزل شريحة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-n/salary-tax-eg/","c":"tools","i":"🧾","t":["tax","salary","egypt"],"l":"معاينة TAXEG 🔗"},{"n":"Mimo BMI Burn","d":"كتلة الجسم والحرق: تدخل وزنك وطولك وسنك، وتشوف كتلة الجسم ووزنك المثالي وحرق جسمك في الراحة وفي يوم مشغول، من غير ما تفتح أي تطبيق تاني.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-n/bmi-calc/","c":"tools","i":"💪","t":["bmi","health","calories"],"l":"معاينة BMI 🔗"},{"n":"Mimo Date Diff","d":"الفرق بين تاريخين: تحسب الفرق بين أي تاريخين بالأيام والأسابيع والشهور، وتشوف أيام الشغل (الجمعة والسبت أجازة) والتاريخ اللي بعد كام يوم من غير حساب يدوي.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-n/date-diff/","c":"tools","i":"📅","t":["dates","days","calendar"],"l":"معاينة DATEDIFF 🔗"},{"n":"Mimo Text Cleaner","d":"منظّف النصوص: تلزق أي نص عربي وتشيل التشكيل والمسافات الزيادة والتطويل، وتوحّد الهمزات والأرقام، وتشوف النص نضيف وكام حرف وفرت.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-n/text-clean/","c":"tools","i":"🧹","t":["text","arabic","clean"],"l":"معاينة CLEANTEXT 🔗"},{"n":"Mimo Password Gen","d":"مولّد كلمات السر: تختار الطول ونوع الحروف وتطلع كلمة سر عشوائية حقيقية من مولّد المتصفح، وتشوف قوتها بكام بت وتاخد وقت قد إيه على أي محاولة تخمين.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-n/password-gen/","c":"tools","i":"🔑","t":["password","security","random"],"l":"معاينة PASSGEN 🔗"},{"n":"Mimo GPA Calc","d":"حاسبة المعدل التراكمي: تكتب موادك وساعاتها ودرجاتك، وتشوف المعدل الموزون بالساعات وتحويله لجي بي إيه من ٤، وتعرف محتاج كام في المادة الجاية عشان توصل لهدفك.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-n/grade-calc/","c":"tools","i":"🎓","t":["grades","gpa","university"],"l":"معاينة GRADE 🔗"},{"n":"Mimo Currency Rate","d":"محوّل عملات بسعرك: تحوّل فلوس من عملة لعملة بسعر الصرف اللي إنت تكتبه بنفسك، وتشوف العمولة والصافي اللي هيوصلك، من غير أي سعر مزعوم إنه لحظي.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-n/currency-convert/","c":"tools","i":"💱","t":["currency","exchange","travel"],"l":"معاينة FX 🔗"},{"n":"Mimo Regex Lab","d":"مختبر التعبيرات: اكتب تعبير نمطي ونص، وشوف المطابقات بتتلوّن في نفس اللحظة مع عددها ووقت التنفيذ.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-s/mimo-regex/","c":"tools","i":"🔍","t":["برمجة","نصوص","تعابير نمطية"],"l":"معاينة REGEX LAB 🔗"},{"n":"Mimo Text Diff","d":"مقارنة نصوص: حط نسختين من نفس النص وشوف اللي اتغيّر سطر بسطر: المحذوف بالأحمر والمضاف بالأخضر، مع عدد التغييرات.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-w/mimo-text-diff/","c":"tools","i":"🔀","t":["نصوص","مقارنة","أدوات"],"l":"معاينة TEXT DIFF 🔗"},{"n":"Mimo Huffman","d":"ترميز هوفمان: اكتب نص وشوف شجرة هوفمان بتتبني من تكرار الحروف، وكود كل حرف، والبت اللي بيتوفر.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-x/mimo-huffman/","c":"tools","i":"🗜️","t":["ضغط","أكواد","بيانات"],"l":"معاينة HUFFMAN 🔗"},{"n":"Mimo Logic Gates","d":"بوابات منطقية: بوابة منطقية بتدخلين: غيّر A وB وجرّب AND وOR وXOR، وشوف الخرج وجدول الحقيقة بيتغيّروا في نفس اللحظة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-x/mimo-logic-gates/","c":"tools","i":"🔌","t":["منطق","بوابات","دوائر"],"l":"معاينة LOGIC GATES 🔗"},{"n":"Mimo Big-O","d":"نمو الخوارزميات: قارن منحنيات النمو log n و n و n log n و n² و 2ⁿ على نفس المحور، وشوف الفرق عند حجم إدخال معيّن.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-x/mimo-big-o/","c":"tools","i":"📉","t":["خوارزميات","تعقيد","أداء"],"l":"معاينة BIG-O 🔗"},{"n":"Mimo Compiler","d":"مترجم صغير: أي لغة بتتحوّل لخطوات: تقطيع، تحليل، تعليمات، تنفيذ. اكتب برنامج صغير وشوف كل مرحلة، ودوس خطوة عشان تشوف العدّاد والمتغيّرات بيتغيّروا.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-y/mimo-compiler/","c":"tools","i":"🧩","t":["مترجم","لغات","تحليل"],"l":"معاينة COMPILER 🔗"},{"n":"Mimo Code Runner","d":"مشغّل الكود: مشغّل كود حقيقي: جافاسكريبت بتشتغل على محرك المتصفح نفسه، بايثون كامل بيشتغل عن طريق Pyodide، وصفحة HTML و CSS بتتعرض في معاينة مباشرة. أي غلطة بترجعلك بالسطر اللي جاية منه.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-z/mimo-compiler/","c":"tools","i":"🖥️","t":["كود","جافاسكريبت","بايثون"],"l":"معاينة CODE RUNNER 🔗"},{"n":"Mimo Python","d":"بايثون في المتصفح: ملعب بايثون مركّز: بايثون 3 كامل جوه المتصفح عن طريق Pyodide، تلات أمثلة جاهزة، ولوحة مخرجات بتوريك سطر أي خطأ.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-z/mimo-python/","c":"tools","i":"🐍","t":["بايثون","كود","متصفح"],"l":"معاينة PYTHON 🔗"},{"n":"Mimo LZ77","d":"ضغط LZ77: الضغط بيشتغل على التكرار: لو نفس الكلمة رجعت تاني قريب، مش محتاج تخزنها من الأول، كفاية تقول ارجع كام خطوة وانسخ كام حرف. هنا كل رمز بيتحسب قدامك وبتشوف النافذة وهي بتتحرك على النص.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-aa/mimo-lz77/","c":"tools","i":"📦","t":["ضغط","نص","نافذة"],"l":"معاينة LZ77 🔗"},{"n":"Mimo Hamming","d":"تصحيح الأخطاء: البتات بتتغلط في السكة. هنا كل بايت بيتبعت مع أربع بتات زيادة محسوبة منه، ولو بت واحد اتقلب، المستقبل بيحسب الفرق ويعرف مكان الغلط بالظبط ويصلّحه. جرّب تشوّش أكتر من بت وشوف إمتى الطريقة بتسكت.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-aa/mimo-hamming/","c":"tools","i":"🛡️","t":["تصحيح","بتات","اتصالات"],"l":"معاينة HAMMING 🔗"},{"n":"Mimo Bin Packing","d":"تعبئة الصناديق: عندك قطع وصناديق بنفس السعة، وعايز أقل عدد صناديق. المشكلة صعبة، فبتستخدم قواعد بسيطة: أول صندوق يفضى، ولا الأكبر الأول، ولا أحسن صندوق بعدد المساحة الفاضية. الفروق بينهم هي اللي بتفرق في الشغل الحقيقي.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-ab/mimo-bin-packing/","c":"tools","i":"🧱","t":["تعبئة","تحسين","خوارزمية"],"l":"معاينة BIN PACKING 🔗"},{"n":"Mimo Edit Distance","d":"مسافة التحرير: كل خانة بتسأل: لو عندي أول حرفين من الكلمة الأولى وأول تلاتة من التانية، أقل عدد تعديلات إيه؟ الحل بيتبني من الإجابة اللي قبلها، والطريق بيرجعلك التعديلات نفسها خطوة خطوة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-ac/mimo-edit-distance/","c":"tools","i":"✏️","t":["نصوص","مقارنة","جدول"],"l":"معاينة EDIT DISTANCE 🔗"},{"n":"Mimo Heap","d":"أكبر عنصر دايمًا في الجذر، والصفيف والشجرة بيتحركوا مع بعض. الإضافة بتطلع العنصر لفوق والسحب بينزّل آخر عنصر لحد ما يلاقي مكانه، والطريق طوله بارتفاع الشجرة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-ad/mimo-heap/","c":"tools","i":"🌳","t":["بنية بيانات","شجرة","ترتيب"],"l":"معاينة HEAP 🔗"},{"n":"Mimo Color Vision","d":"لو مستقبل لون واحد ناقص، إشارتين بس بيوصلوا للمخ، وألوان كتير بتفرق عندنا بتتقارب عنده. اختار النوع وحرّك الشدة وشوف الأزواج اللي بقت متشابهة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-ad/mimo-color-vision/","c":"tools","i":"👁️","t":["ألوان","وصول","بصريات"],"l":"معاينة COLOR VISION 🔗"},{"n":"Mimo Trip Compare","d":"محاكي المسار الشخصي: يبني الرحلة على شبكة مواصلات حقيقية ويقارن الوقت والكربون والتكلفة، ويقول لك أنسب دقيقة تنزل فيها من البيت.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-a/route-sim/","c":"tools","i":"🚇","t":["نقل","تخطيط"],"l":"معاينة RouteLab 🔗"},{"n":"Mimo Curb Planner","d":"جدولة مساحة الرصيف: يوزّع مساحة الرصيف على طلبات التحميل والتاكسي والباركنج بأعلى منفعة وبأقل تعارض بين المواعيد.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-a/curb-scheduler/","c":"tools","i":"🚇","t":["نقل","مدن"],"l":"معاينة CurbShift 🔗"},{"n":"Mimo Carbon Ledger","d":"دفتر كربون الحي: يسجل انبعاثات الحي شهر بشهر بعوامل الانبعاث الرسمية، ويحسب نصيب الفرد والمسافة الباقية للهدف.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-a/carbon-ledger/","c":"tools","i":"🌍","t":["مناخ","مدن"],"l":"معاينة Carbon Ledger 🔗"},{"n":"Mimo Cash Forecast","d":"ميزان: يتوقع رصيدك يوم بيوم على مدى شهر كامل من مصروفك اليومي ودخلك الثابت، وينبهك قبل ما الفلوس تخلص.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-c/mizan/","c":"tools","i":"⚖️","t":["money","budget","forecast"],"l":"معاينة MIZAN 🔗"},{"n":"Mimo Savings Goal","d":"محاكي هدف التوفير: يحسب مدة الوصول لهدف التوفير بالعائد المركب والتضخم، ويوريك الفايدة الحقيقية في الطريق.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-c/savings-engine/","c":"tools","i":"🌆","t":["savings","compounding","planning"],"l":"معاينة COMPOUND 🔗"},{"n":"Mimo Hour Rate","d":"سعر ساعتك: يطلع سعر ساعة شغلك الحر من دخلك المطلوب والضرائب والمصاريف والإجازات، ويسعّر مشروع كامل عليه.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-c/freelance-rate/","c":"tools","i":"🌆","t":["freelance","pricing","income"],"l":"معاينة RATE 🔗"},{"n":"Mimo Invoice","d":"فاتورة: يطلع فاتورة كاملة بالبنود والخصم وضريبة 14% وإجمالي بالجنيه، ويصدّرها ملف نصي جاهز للعميل.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-c/invoice-2060/","c":"tools","i":"🌆","t":["billing","invoice","business"],"l":"معاينة INVOICE 🔗"},{"n":"Mimo Print Cost","d":"تكلفة الطبعة: يحسب تكلفة النسخة لمطبعة من الورق والحبر والماكينة والتشغيل، ويطلع سعر البيع ونقطة التعادل.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-c/press-cost/","c":"tools","i":"🌆","t":["costing","print","business"],"l":"معاينة PRESS COST 🔗"},{"n":"Mimo Launch Window","d":"نافذة الإطلاق: اعرف أقرب ثلاث نوافذ إطلاق نحو المريخ أو الزهرة أو المشتري، مع زمن الرحلة وسرعة الانتقال المحسوبة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-d/window-launch/","c":"tools","i":"🌍","t":["فضاء","أدوات","حسابات"],"l":"معاينة Launch Window 🔗"},{"n":"Mimo Roof Solar","d":"شمس السطح: قدّر إنتاج ألواح سطحك في القاهرة بالكيلوواط-ساعة سنويًا، وقارن زاوية الميل بزاوية مثالية محسوبة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-d/solar-cairo/","c":"tools","i":"⚡","t":["طاقة","أدوات","مناخ"],"l":"معاينة Rooftop Solar 🔗"},{"n":"Mimo Wind Yield","d":"مقياس الريح: حوّل سرعة ريح مقاسة عند 10 أمتار إلى إنتاج سنوي لتوربين، مع معامل القدرة ومنحنى القدرة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-d/wind-site/","c":"tools","i":"⚡","t":["طاقة","أدوات","إحصاء"],"l":"معاينة Wind Site 🔗"},{"n":"Mimo Tonight Sky","d":"مرصد الليلة: رتّب أهداف التلسكوب الليلة حسب ارتفاعها وكثافة الهواء أمامها وبعدها عن القمر من موقعك في القاهرة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-d/sky-tonight/","c":"tools","i":"🌍","t":["فضاء","أدوات","رصد"],"l":"معاينة Night Sky 🔗"},{"n":"Mimo Heat Strain","d":"تقدير الإجهاد الحراري: يوضّح تقديرًا تعليميًا للإجهاد الحراري وفقد العرق في جو القاهرة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-b/heat-hydration/","c":"tools","i":"🌆","t":["حرارة","سوائل","صيف"],"l":"معاينة Heat Load 🔗"},{"n":"Mimo Buy or Rent","d":"شراء ولا إيجار في القاهرة: بيحسب القسط والفوايد وسنة التعادل بين إنك تشتري شقة بتمويل أو تسكن بإيجار وتستثمر الفرق، ويرسم صافي الثروة في الحالتين سنة بسنة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-f/rent-vs-buy/","c":"tools","i":"🏠","t":["تمويل","عقار","حاسبة"],"l":"معاينة Rent vs Buy 🔗"},{"n":"Mimo Cash Runway","d":"عدّاد الكاش للمشروع الصغير: بتحط إيرادك ومصاريفك وموسمية السوق، وبيوريك كام شهر الكاش هيصمد وفين خط التحذير قبل ما توصل لصفر.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-f/cashflow-runway/","c":"tools","i":"🌆","t":["مشروع","كاش","تخطيط"],"l":"معاينة Runway 🔗"},{"n":"Mimo Contract Check","d":"فاحص بنود العقود: الصق نص أي عقد، وبيظلل البنود اللي بتحمّلك المخاطرة ويشرحها بعربي بسيط مع السؤال اللي تسأله قبل التوقيع.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-f/contract-scanner/","c":"tools","i":"⚖️","t":["قانون","عقود","تحليل نص"],"l":"معاينة Clause Scan 🔗"},{"n":"Mimo Traffic Fines","d":"حاسبة مخالفات المرور: تختار المحافظة ونوع المخالفة والسرعة، وبيحسب الغرامة والنقاط ويوريك نص البند اللي المخالفة بتتنسب له في قانون المرور.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-f/traffic-fine/","c":"tools","i":"🚦","t":["مرور","حاسبة","قانون"],"l":"معاينة Fine Calc 🔗"},{"n":"Mimo Zakat Calc","d":"حاسبة الزكاة: أصولك ودهبك وديونك في مكان واحد، مع نصاب ٨٥ جرام ذهب بسعر تحطه انت من السوق النهارده، وتفصيل كامل للمبلغ المستحق.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-f/zakat/","c":"tools","i":"💰","t":["مال","زكاة","حاسبة"],"l":"معاينة Zakat 🔗"},{"n":"Mimo Password Lab","d":"مختبر كلمات السر: يحسب عشوائية كلمة السر بالبت ويقدّر زمن كسرها على ثلاث سرعات هجوم مختلفة، وبعدها يقول لك بالظبط إيه اللي لازم يتغير فيها.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-g/password-lab/","c":"tools","i":"🔐","t":["أمن","أدوات"],"l":"معاينة KEYSTRENGTH 🔗"},{"n":"Mimo Terminal","d":"طرفية: شل وهمي بـ١٥ أمر شغالة فعلاً على نظام ملفات داخلي، بتاريخ أوامر ومؤشر بيبرق زي الطرفية الحقيقية.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-g/shell-2060/","c":"tools","i":"🌆","t":["أدوات","تجارب"],"l":"معاينة SHELL 🔗"},{"n":"Mimo Data Studio","d":"استوديو البيانات: تلصق أرقام CSV أو أعمدة من إكسل، تختار شكل الرسم، وتشوفه بيترسم بحركة مع إحصاءات محسوبة على طول.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-g/dataviz-studio/","c":"tools","i":"📊","t":["بيانات","أدوات"],"l":"معاينة CHARTROOM 🔗"},{"n":"Mimo Arud Scanner","d":"فاحص أوزان الشعر: تلزق شطر من قصيدة، والأداة تقطعه لمتحرك وساكن، وتقارنه بأوزان البحور الستاشر وتقولك أقرب بحر ونسبة المطابقة وأنهي تفعيلة مكسورة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-i/arud-scanner/","c":"tools","i":"🎼","t":["poetry","arabic","prosody"],"l":"معاينة MIMOARUD 🔗"},{"n":"Mimo Eye Chart","d":"لوحة فحص النظر: لوحة حروف E بمقاسات محسوبة بالمليمتر على أساس بعدك عن الشاشة، بتعلّم على آخر سطر قدرت تقراه فيطلعلك حدة النظر، ومعاها اختبار اتجاه الحرف ومسطرة المسافة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-j/eye-chart/","c":"tools","i":"👁️","t":["vision","optometry","screen-test"],"l":"معاينة MIMOVISION 🔗"},{"n":"Mimo Posture Check","d":"مدرب الوقفة: ست نقاط فحص في جسمك من الجنب: راسك، كتافك، ظهرك، حوضك، ركبك ووزنك. تعلّم على اللي عندك، والمجسّم بيتحرك معاك، ويطلعلك سكور وتمرين تصحيح لكل نقطة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-j/posture-trainer/","c":"tools","i":"🧍","t":["posture","body","checklist"],"l":"معاينة MIMOPOSTURE 🔗"},{"n":"Mimo Hearing Test","d":"اختبار السمع (محاكاة): نغمات حقيقية بتتولّد في المتصفح على ترددات من ٢٥٠ لـ ٨٠٠٠ هرتز. ترفع الصوت لحد ما تسمع، تدوس «سمعتها»، والأداة بترسم لك رسم سمعي على المحور الصح.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-j/hearing-test/","c":"tools","i":"👂","t":["hearing","audio","audiogram"],"l":"معاينة MIMOHEAR 🔗"},{"n":"Mimo Concrete Mix","d":"حاسبة خلطة خرسانة: تحدد المقاومة المطلوبة وظروف الصب فيطلعلك وزن الأسمنت والرمل والزلط والمية للمتر المكعب، وتكلفة المتر، ومقطع خرسانة بتشوف فيه الزلط والرمل بعينك.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-l/concrete-mix/","c":"tools","i":"🧱","t":["concrete","mix-design","construction"],"l":"معاينة MIXDESK 🔗"},{"n":"Mimo Solar Sizing","d":"تحجيم إنفرتر شمسي: تدخل استهلاك البيت وعدد الألواح وساعات الشمس، فيطلعلك حجم الإنفرتر والبطاريات، ومنحنى ٢٤ ساعة بيوضّح إمتى بتصدّر للشبكة وإمتى بتسحب منها.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-l/solar-inverter/","c":"tools","i":"☀️","t":["solar","energy","sizing"],"l":"معاينة INVSIZE 🔗"},{"n":"Mimo Turbine Curve","d":"منحنى قدرة توربين رياح: اسحب سرعة الريح وقطر الريشة وتشوف التوربين بيلف قدامك، ومنحنى القدرة بيتحرك معاه، وحدود التشغيل (cut-in و cut-out) بتظهر بالأحمر.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-l/wind-power/","c":"tools","i":"🌬️","t":["wind","energy","turbine"],"l":"معاينة WINDGRID 🔗"},{"n":"Mimo Print Slice","d":"محاكي تقطيع الطباعة ثلاثية الأبعاد: تحط مقاس الموديل وسماكة الطبقة ونسبة الحشو، فيطلعلك زمن الطباعة ووزن الفتيل والتكلفة، ومقطع طبقة طبقة بيترسم قدامك لحد آخر طبقة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-l/slicer-3d/","c":"tools","i":"🖨️","t":["3d-printing","manufacturing","slicer"],"l":"معاينة SLICERLAB 🔗"},{"n":"Mimo Drone Route","d":"مخطط رحلة درون: دوس على الخريطة تحط نقاط المسار، والدرون بيحسب المسافة والطاقة، ويحذّرك لو الطريق عدّى منطقة ممنوعة أو البطارية مش هتكفي.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-l/drone-route/","c":"tools","i":"🚁","t":["drone","routing","energy"],"l":"معاينة DRONEPATH 🔗"},{"n":"Mimo Warehouse Map","d":"تحسين تخطيط مخزن: تحدد عدد الممرات ورفوف كل ممر، وتشوف خريطة المخزن بتتلوّن حسب كثافة السحب، وكم متر بتمشيه في الطلب الواحد قبل وبعد ترتيب الأصناف السريعة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-l/warehouse-layout/","c":"tools","i":"📦","t":["warehouse","logistics","layout"],"l":"معاينة AISLEFLOW 🔗"},{"n":"Mimo Flat Load","d":"حاسبة أحمال كهرباء شقة: تعلّم الأجهزة اللي عندك في الشقة وتشوف الحمل الكلي وحمل الطلب، والقاطع والكابل المناسبين، وكل جهاز بياخد قد إيه من الحمل على شريط واحد.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-l/flat-loads/","c":"tools","i":"🔌","t":["electrical","loads","panel"],"l":"معاينة LOADPANEL 🔗"},{"n":"Mimo Roof Potential","d":"إمكانيات الطاقة الشمسية لسطح عمارة في القاهرة: حدّد مساحة السطح وميل الألواح والظل، وتشوف إنتاج كل شهر في القاهرة، والفلوس اللي هترجع ومن امتى.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-h/roof-solar/","c":"tools","i":"🔆","t":["solar","cairo","rooftop"],"l":"معاينة ROOFSUN 🔗"},{"n":"Mimo Leak Finder","d":"كاشف تسريب في شبكة مياه عمارة: تقرا ضغط المياه في كل دور، وتحدد مكان التسريب من الفرق بين الأدوار، وتشوف كام متر مكعب بيروح في الشهر.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-h/leak-detect/","c":"tools","i":"🚿","t":["water","leak","building"],"l":"معاينة LEAKFINDER 🔗"},{"n":"Mimo Unit Price","d":"سعر الوحدة: السعر الكلي بيضلل. اقسمه على الكمية يطلع السعر للوحدة، والعبوة الكبيرة بتبان أوفر فعلًا ولا لأ في سطر، والفرق بيتحسب بالنسبة المئوية.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-af/mimo-unit-price/","c":"tools","i":"🧾","t":["مشتريات","حساب","مقارنة"],"l":"معاينة UNIT PRICE 🔗"},{"n":"Mimo Contrast","d":"تباين الألوان: اختار لون نص ولون خلفية وشوف نسبة التباين على طول. النص العادي محتاج 4.5 والنص الكبير محتاج 3، والأداة بتقولك النتيجة فورًا.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-af/mimo-contrast/","c":"tools","i":"🔆","t":["ألوان","وصول","تصميم"],"l":"معاينة CONTRAST 🔗"},{"n":"Mimo Url Codec","d":"ترميز الرابط: ترميز وفك روابط: حوّل نص عربي أو رموز لصيغة آمنة في الرابط، وافصل أجزاء الرابط والباراميتر.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-ai/mimo-url-codec/","c":"tools","i":"🔗","t":["ترميز","روابط","نص"],"l":"معاينة URL CODEC 🔗"},{"n":"Mimo Flash","d":"بطاقات مذاكرة بثلاث مجموعات، الكارت بيتقلب بثلاثة أبعاد، وبتتبع اللي عرفته واللي لسه.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Flash/","c":"apps","i":"⚡","t":[],"l":"معاينة Mimo Flash 🔗"},{"n":"Mimo Fractions","d":"مختبر الكسور: جمع وطرح وضرب وقسمة ومقارنة بقطع متحركة، والخطوات مكتوبة بالعربي.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Fractions/","c":"apps","i":"🍕","t":[],"l":"معاينة Mimo Fractions 🔗"},{"n":"Mimo Offline","d":"مكتبة أوفلاين على الـPC: تحمّل فيها ملفات وصور وروابط وملاحظات وانت عندك نت، بتتخزن على الجهاز، وتفتحها كلها من غير إنترنت لما الباقة تخلص — مع بحث فوري بالعربي ومساحة المتصفح محسوبة لك.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Offline/","c":"apps","i":"🗄️","t":[],"l":"معاينة Mimo Offline 🔗"},{"n":"Mimo Space","d":"سطح مكتب كامل جوه المتصفح: كل مشاريعي وسيرتي وقنواتي وطريقة التواصل في مكان واحد، بنوافذ ودوك وملفات شغّالة من غير أي مكتبة خارجية.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Space/","c":"apps","i":"🖥️","t":[],"l":"معاينة Mimo Space 🔗"},{"n":"Mimo Store (Shoes)","d":"متجر سنيكرز كامل بصفحة منتجات وسلة وطلب على واتساب، ولوحة تحكم سرية تضيف وتعدل وتمسح المنتجات، وكل حاجة بتتحفظ في المتصفح.","u":"https://ahmedemad0311.github.io/Mimo-Store-Shoes/","c":"apps","i":"🛍️","t":[],"l":"معاينة Mimo Store (Shoes) 🔗"},{"n":"Mimo Restaurant","d":"موقع مطعم بستايل مظلم: منيو بخمسة أقسام و١٨ طبق، بحث فوري، سلة بتجمع الإجمالي، وطلب على الواتساب برسالة جاهزة.","u":"https://ahmedemad0311.github.io/Mimo-Restaurant/","c":"apps","i":"🍽️","t":[],"l":"معاينة Mimo Restaurant 🔗"},{"n":"Mimo Tasks","d":"تنظيم مهامك اليومية: إضافة وتعديل وحذف وعلامة تم، وفلترة المفتوح والمكتمل، وكل المهام بتفضل محفوظة.","u":"https://ahmedemad0311.github.io/Mimo-Tasks/","c":"apps","i":"✅","t":[],"l":"معاينة Mimo Tasks 🔗"},{"n":"Mimo Flix","d":"تصفح أفلام: كروت ببوسترات وتقييمات، صفحة تفاصيل لكل فيلم، ترتيب بالأعلى تقييم والأحدث، وقائمة مفضلة بتتحفظ.","u":"https://ahmedemad0311.github.io/Mimo-Flix/","c":"apps","i":"🎬","t":[],"l":"معاينة Mimo Flix 🔗"},{"n":"Mimo Fit","d":"خطة تمارين أسبوعية: جدول أيام، تايمر لكل تمرين، عدّاد سعرات وتتبع تقدمك — وكل ده بيتحفظ في متصفحك.","u":"https://ahmedemad0311.github.io/Mimo-Fit/","c":"apps","i":"🔥","t":[],"l":"معاينة Mimo Fit 🔗"},{"n":"Mimo Learn","d":"دروس قصيرة واختبارات في تلات كورسات: تجمع نقاط XP وسلسلة أيام وشارات، وتقدمك بيتحفظ — اتعلم واختبر واكسب.","u":"https://ahmedemad0311.github.io/Mimo-Learn/","c":"apps","i":"🎓","t":[],"l":"معاينة Mimo Learn 🔗"},{"n":"Mimo OS","d":"نظام تشغيل كامل جوه المتصفح: شاشة تحميل وتسجيل دخول، مدير ملفات بفولدرز ورفع صور من جهازك، وعشرة تطبيقات شغالة جوه النظام: حاسبة وتقويم وموسيقى وصور ورسم ومحرر كود وشات وألعاب ومتصفح ومتجر.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-OS/","c":"apps","i":"🖥️","t":[],"l":"معاينة Mimo OS 🔗"},{"n":"Mimo Chat","d":"شات كامل جوه المتصفح: محادثات ومجموعات، تلات بوتات محلية بترد عليك، وكل الرسائل محفوظة وبتفضل بعد ما تقفل الصفحة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Chat/","c":"apps","i":"💬","t":[],"l":"معاينة Mimo Chat 🔗"},{"n":"Mimo Learn Pro","d":"تلات كورسات بدروس ورا بعض واختبار في آخر كل كورس، نقاط XP بتتحفظ، وشهادة بتطلعلك لما تخلص.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Learn/","c":"apps","i":"🎓","t":[],"l":"معاينة Mimo Learn Pro 🔗"},{"n":"Mimo Docs","d":"محرر مستندات: عناوين وقوائم وألوان ومحاذاة، عدة مستندات جنب بعض، حفظ تلقائي، وتحميل HTML أو TXT.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Docs/","c":"apps","i":"📄","t":[],"l":"معاينة Mimo Docs 🔗"},{"n":"Mimo Budget","d":"متابعة مصاريفك: تسجل دخل ومصروف بأقسام، تشوف الإجمالي والفاضل، رسمة بالأقسام، وحد شهري بيحذرك لما تقرب توصله.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Budget/","c":"apps","i":"💰","t":[],"l":"معاينة Mimo Budget 🔗"},{"n":"Mimo Habit","d":"متابعة عاداتك: تعلم كل يوم، تشوف سلسلة الأيام المتواصلة، نسبة الأسبوع، وخريطة حرارية لآخر 30 يوم.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Habit/","c":"apps","i":"🌱","t":[],"l":"معاينة Mimo Habit 🔗"},{"n":"Mimo Notes Pro","d":"ملاحظات بألوان ووسوم: بطاقة بلون لكل ملاحظة، تثبيت المهم فوق، بحث في العنوان والنص والوسوم، وفلترة بالوسم.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-NotesPro/","c":"apps","i":"🗒️","t":[],"l":"معاينة Mimo Notes Pro 🔗"},{"n":"Mimo Cards","d":"كروت مذاكرة بقلب 3D: مجموعات كروت، وش وضهر، خلط عشوائي، «عرفتها» أو «راجعها»، وشريط تقدم وإحصائيات.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Cards/","c":"apps","i":"🃏","t":[],"l":"معاينة Mimo Cards 🔗"},{"n":"Mimo Calendar Pro","d":"تقويم شهري: تنقل بين الشهور، أحداث بوقت ولون، نقاط على الأيام اللي فيها أحداث، وقايمة بالأحداث الجاية.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-CalendarPro/","c":"apps","i":"🗓️","t":[],"l":"معاينة Mimo Calendar Pro 🔗"},{"n":"Mimo Gallery","d":"معرض صورك: ارفع صور من جهازك وبتفضل محفوظة، عرض كبير بالسابق والتالي ولوحة المفاتيح، بحث وتحميل وحذف.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Gallery/","c":"apps","i":"🖼️","t":[],"l":"معاينة Mimo Gallery 🔗"},{"n":"Mimo Player","d":"مشغل فيديو وصوت: افتح ملفاتك بالسحب أو من الجهاز، قائمة تشغيل وتنقل بينها، تقديم وتأخير، سرعة، تكرار، شاشة كاملة، واختصارات كيبورد.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Player/","c":"apps","i":"🎬","t":[],"l":"معاينة Mimo Player 🔗"},{"n":"Mimo Bot","d":"بوت شغال جوه المتصفح من غير سيرفر: يحسب معادلات، يقول الوقت والتاريخ، نكت ونصايح، ويعرّفك على مشاريع Mimo، والمحادثة بتتحفظ.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Bot/","c":"apps","i":"🤖","t":[],"l":"معاينة Mimo Bot 🔗"},{"n":"Mimo Countdown","d":"عدّاد تنازلي لأي مناسبة: اسم وتاريخ ووقت، أربع خانات أيام وساعات ودقايق وثواني بتتحدث كل ثانية، ترتيب تلقائي بالأقرب، وتحذير لما الوقت يوصل.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Countdown/","c":"apps","i":"⏳","t":[],"l":"معاينة Mimo Countdown 🔗"},{"n":"Mimo Quick Notes","d":"ملاحظاتي: بتكتب ملاحظة وتلاقيها مستنياك بعد ما تقفل الصفحة وتفتحها تاني، وكل حاجة بتتخزن في المتصفح نفسه.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-o/notes-local/","c":"apps","i":"🗒️","t":["notes","localstorage","writing"],"l":"معاينة NOTES 🔗"},{"n":"Mimo Today Tasks","d":"مهام اليوم: تكتب المهمة، تعلّم عليها لما تخلص، وتشوف نسبة الإنجاز قدامك، وكل ده محفوظ بعد الريفريش.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-o/todo-local/","c":"apps","i":"✅","t":["tasks","productivity","localstorage"],"l":"معاينة TASKS 🔗"},{"n":"Mimo Budget Tracker","d":"ميزانيتي: تسجّل الدخل والمصروف، وتشوف الباقي ونسبة اللي اتصرف من مرتبك، والحركات كلها محفوظة في المتصفح.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-o/budget-tracker/","c":"apps","i":"💰","t":["budget","money","tracker"],"l":"معاينة BUDGET 🔗"},{"n":"Mimo Habit Grid","d":"شبكة العادات: تضيف العادة وتعلّم كل يوم بتعمله، والشبكة بتفضل محفوظة، وتشوف الستريك بتاعك كام يوم ورا بعض.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-o/habit-grid/","c":"apps","i":"🔁","t":["habits","streak","tracker"],"l":"معاينة HABITS 🔗"},{"n":"Mimo Pomodoro","d":"مؤقت بومودورو: ٢٥ دقيقة شغل و٥ دقايق راحة، والجلسات اللي خلصتها بتتعد وتتحفظ عشان تشوف شغل النهاردة كله.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-o/pomodoro/","c":"apps","i":"🍅","t":["timer","focus","study"],"l":"معاينة POMO 🔗"},{"n":"Mimo Water Track","d":"تتبع المية: تعلّم كل كباية مية بتشربها، وتشوف وصلت لكام من هدفك، والتاريخ بيفضل محفوظ لكل يوم.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-o/water-tracker/","c":"apps","i":"🥤","t":["water","health","tracker"],"l":"معاينة WATER 🔗"},{"n":"Mimo Recipe Box","d":"صندوق وصفات: بتكتب الوصفة بمكوناتها وخطواتها، وتلاقيها محفوظة في المتصفح جاهزة كل مرة تدخل المطبخ.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-o/recipe-box/","c":"apps","i":"🍲","t":["recipes","food","notes"],"l":"معاينة RECIPES 🔗"},{"n":"Mimo Study Plan","d":"خطة مذاكرة: توزّع المواد على أيام الأسبوع بالساعات، وتشوف كل يوم شايل كام ساعة وإجمالي الأسبوع كله.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-o/study-planner/","c":"apps","i":"🗓️","t":["planner","study","week"],"l":"معاينة PLAN 🔗"},{"n":"Mimo Braille","d":"مدرب برايل: اتعلم خلايا برايل السداسية: الحرف بيظهر، وانت بتضغط النقط الصح، والنتيجة بتتحسب على طول.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-s/mimo-braille/","c":"apps","i":"🖐️","t":["تعليم","برايل","إتاحة"],"l":"معاينة BRAILLE 🔗"},{"n":"Mimo Morse Drill","d":"مدرب المورس: حوّل أي نص لمورس واسمعه بسرعة تختارها، واختبر نفسك في سماع الحروف مع نتيجة ودقة وسلسلة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-t/mimo-morse/","c":"apps","i":"📡","t":["مورس","تعليم","صوت"],"l":"معاينة MORSE DRILL 🔗"},{"n":"Mimo Metronome","d":"مترونوم: اضبط السرعة وعدد الضربات في المقياس واضغط تشغيل: النقرة الأولى بتختلف عن الباقي، وفيه ضبط بالإيقاع لو مش عارف السرعة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-v/mimo-metronome/","c":"apps","i":"🥁","t":["موسيقى","إيقاع","صوت"],"l":"معاينة METRONOME 🔗"},{"n":"Mimo Elevator","d":"مصعد: الطلبات بتوصل لوحدها ومفيش مصعد بيعرف اللي جاي. السياسة هي اللي بتحدد مين ياخد الطلب: الأقرب ولا الأقدم. غيّر السياسة وشوف المتوسط وأطول انتظار بيتحركوا في اتجاهين مختلفين.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-ab/mimo-elevator/","c":"apps","i":"🛗","t":["محاكاة","جدولة","طلبات"],"l":"معاينة ELEVATOR 🔗"},{"n":"Mimo Week Plan","d":"أسبوعك: يرتب بلوكات الشغل والدراسة في أسبوع واحد، ويكشف التعارض ويقترح أقرب وقت فاضي تزحزحله.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-c/shift-planner/","c":"apps","i":"🌆","t":["schedule","planning","study"],"l":"معاينة GRID 🔗"},{"n":"Mimo Focus Timer","d":"تركيز: مؤقت جلسات يسجل كل جلسة بالدقيقة ويرسم آخر أسبوعين عشان تشوف تركيزك الحقيقي مش إحساسك بيه.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-c/focus-log/","c":"apps","i":"🌆","t":["focus","timer","habits"],"l":"معاينة PULSE 🔗"},{"n":"Mimo Spaced Cards","d":"كروت: نظام تكرار متباعد بيحدد لكل كارت ميعاد مراجعة من تقييمك ليه، فالصعب يرجع بكرة والسهل بعد أسبوعين.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-c/srs-deck/","c":"apps","i":"🌆","t":["memory","study","flashcards"],"l":"معاينة SPACED 🔗"},{"n":"Mimo Grade Track","d":"درجاتك: يحسب اللي محققه بأوزان كل بند، ويتوقع نتيجة آخر الترم، ويقولك إيه المطلوب بالظبط في اللي فاضل.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-c/grade-tracker/","c":"apps","i":"🌆","t":["grades","school","projection"],"l":"معاينة MARK 🔗"},{"n":"Mimo Skill Map","d":"مهاراتك: يرسم كل مهارة مقابل هدفها ويرتب الفجوات بالأولوية عشان تعرف تبدأ بإيه.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-c/skills-map/","c":"apps","i":"🌆","t":["skills","learning","planning"],"l":"معاينة ATLAS 🔗"},{"n":"Mimo Metabolic Age","d":"تقدير العمر الأيضي: يعرض تقديرًا تعليميًا للعمر الأيضي من المقاييس المدخلة، للمقارنة الشكلية فقط.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-b/metabolic-age/","c":"apps","i":"❤️","t":["صحة","قياس","تتبع"],"l":"معاينة Metabolic Index 🔗"},{"n":"Mimo Sleep Debt","d":"دَين النوم: يحسب دين نومك المتراكم من لياليك ويرسم خطة ليالٍ تعوّضه.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-b/sleep-debt/","c":"apps","i":"😴","t":["نوم","تخطيط"],"l":"معاينة Sleep Debt 🔗"},{"n":"Mimo Meal Builder","d":"بنّاء الوجبة: يبني لك وجبة بأرخص تركيبة توصّل هدف البروتين داخل ميزانيتك.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-b/meal-builder/","c":"apps","i":"⚖️","t":["تغذية","ميزانية"],"l":"معاينة Meal Forge 🔗"},{"n":"Mimo Fast Window","d":"نافذة الصيام: يرتّب نافذة أكلك حول المدرسة والصلاة ويحسب ساعات الصيام والموية.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-b/fasting-window/","c":"apps","i":"🌆","t":["صيام","تخطيط"],"l":"معاينة Fast Window 🔗"},{"n":"Mimo Food Waste","d":"دفتر هدر الأكل: يسجّل أكل البيت وقيمته ويكشف اللي بيترمى وكم كلّفك.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-b/food-waste-ledger/","c":"apps","i":"💰","t":["أكل","فلوس"],"l":"معاينة Waste Ledger 🔗"},{"n":"Mimo Digestion Log","d":"دفتر الهضم: يسجّل أكل الألياف والموية والزبادي كل يوم ويحوّلهم لدرجة متابعة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-b/gut-journal/","c":"apps","i":"🌆","t":["هضم","متابعة"],"l":"معاينة Gut Signal 🔗"},{"n":"Mimo Label Reader","d":"فاكّ الملصق: يحوّل جدول القيم الغذائية على أي منتج لحكم واضح بالنسب اليومية.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-b/label-decoder/","c":"apps","i":"🌆","t":["تغذية","ملصقات"],"l":"معاينة Label Decode 🔗"},{"n":"Mimo Lab Trends","d":"تتبّع التحاليل: يسجّل قراءات تحاليلك ويرسم اتجاهها جنب المدى الطبيعي المطبوع في التقرير.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-b/lab-trends/","c":"apps","i":"🌆","t":["تحاليل","رسوم"],"l":"معاينة Lab Trace 🔗"},{"n":"Mimo Body Clock","d":"ساعة الجسم: يحسب مواقيت الصلاة للقاهرة ويرتّب يومك حوالين المدرسة والصلاة والأكل والنوم.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-b/body-clock/","c":"apps","i":"❤️","t":["وقت","صلاة","يوم"],"l":"معاينة Body Clock 🔗"},{"n":"Mimo Case Timeline","d":"خط سير القضية: كل مذكرة وجلسة وميعاد قانوني في خط زمني واحد، بيتحرك لوحده وبيعلّم المتأخر بالأحمر عشان مايفوتكش ميعاد.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-f/court-timeline/","c":"apps","i":"⚖️","t":["قانون","قضايا","مواعيد"],"l":"معاينة CaseLine 🔗"},{"n":"Mimo City Reports","d":"متابع شكاوى الحي: تسجّل شكوى نظافة أو إنارة أو حفرة، وتشوفها بتتحرك على خمس مراحل بشريط حالة وسجل وقت لكل خطوة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-f/complaint-tracker/","c":"apps","i":"🏙️","t":["مدني","شكاوى","متابعة"],"l":"معاينة Civic Track 🔗"},{"n":"Mimo Envelope Budget","d":"مخطط ميزانية البيت: طريقة الظروف بالعربي: كل فئة ليها ظرف وحلقة بتوريك نسبة الصرف، واللي يفضل بيتحوّل تلقائي للشهر الجاي.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-f/budget-envelopes/","c":"apps","i":"⚖️","t":["ميزانية","أسرة","ادخار"],"l":"معاينة Envelopes 🔗"},{"n":"Mimo Phish Trainer","d":"مدرب كشف التصيّد: ثمان رسائل بشكل حقيقي، تقرر حقيقي ولا احتيال، وفي الآخر تشوف العلامات اللي فاتتك ودرجتك في الدقة والسرعة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-g/phish-trainer/","c":"apps","i":"🔐","t":["أمن","تعليم"],"l":"معاينة HOOKLINE 🔗"},{"n":"Mimo Sleep Cycles","d":"مهندس دورات النوم: تدخل معاد نومك وصحيتك فيحسب لك دورات النوم ويرسمها، ويقولك أوقات الاستيقاظ اللي هتصحى فيها صاحي فعلاً بدل ما تبقى مكسّر.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-e/sleep-cycles/","c":"apps","i":"😴","t":["sleep","health","planner"],"l":"معاينة CYCLESLEEP 🔗"},{"n":"Mimo Proverb Book","d":"قاموس الأمثال المصرية: بتبحث في أمثال مصرية شغالة لحد النهارده، وكل مثل معاه معناه الحقيقي و«استخدمها امتى» في موقف محدد، وكمان وسوم عشان تلاقي المثل اللي على لسانك.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-i/amthal-dict/","c":"apps","i":"📖","t":["egypt","proverbs","language"],"l":"معاينة MIMOAMTHAL 🔗"},{"n":"Mimo Exam Countdown","d":"عدّاد الامتحان: بتحدد تاريخ الامتحان والمواد والساعات اللي تقدر تذاكرها في اليوم، فيطلعلك خطة يوم بيوم متوزعة على المواد بالوزن، مع شريط تقدم بيمشي معاك كل يوم تخلصه.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-i/exam-plan/","c":"apps","i":"⏳","t":["education","study-plan","school"],"l":"معاينة MIMOPLAN 🔗"},{"n":"Mimo Spelling Drill","d":"تدريب الإملاء: بينطقلك كلمة كلمة، تكتبها على طول، وبيصححها حرف حرف ويوريك مكان الغلط بالظبط. كل غلطة بتتسجل في سجل الغلطات عشان تعرف إيه اللي محتاج ترجع له.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-i/imlaa-trainer/","c":"apps","i":"📝","t":["arabic","spelling","dictation"],"l":"معاينة MIMOIMLAA 🔗"},{"n":"Mimo Library Index","d":"فهرس مكتبة مدرسة: فهرس حقيقي لمكتبة المدرسة: تضيف كتاب وعدد نسخه، تبحث بالاسم أو المؤلف، تستعير وترجّع، والشارة بتقولك النسخ المتاحة دلوقتي. الفهرس بيتحفظ في المتصفح.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-i/library-index/","c":"apps","i":"🗂️","t":["library","school","index"],"l":"معاينة MIMOSHELF 🔗"},{"n":"Mimo Reading Speed","d":"مدرب سرعة القراءة: بيقرا عليك نص كلمة كلمة بسرعة تختارها، وبيقيس كام كلمة في الدقيقة، وبعد ما تخلص بيسألك تلات أسئلة على اللي قريته عشان تعرف إنت بتقرا بسرعة ولا بتعدي.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-i/read-speed/","c":"apps","i":"📚","t":["reading","speed","comprehension"],"l":"معاينة MIMOREAD 🔗"},{"n":"Mimo Study Groups","d":"منسّق مجموعة مذاكرة: تدخل قوة أربع طلبة في كل مادة، والأداة تجرب كل التوزيعات الممكنة وتختار التوزيع اللي بيطلع مجموع الفريقين متقارب وكل ثنائي فيه واحد قوي في المادة والتاني محتاجها.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-i/study-group/","c":"apps","i":"🤝","t":["study","group","education"],"l":"معاينة MIMOPAIR 🔗"},{"n":"Mimo Symptom Sort","d":"فرز الأعراض: تعلّم أعراضك، مدة الشكوى، شدتها وسنّك، والتطبيق يحسبلك درجة استعجال بثلاث مستويات ويعرض علامات الخطر اللي لازم تروح بيها الطوارئ فوراً. مش تشخيص، بس ترتيب للأولوية.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-j/symptom-triage/","c":"apps","i":"🩺","t":["medicine","triage","symptoms"],"l":"معاينة MIMOCHECK 🔗"},{"n":"Mimo Med Schedule","d":"جدول الأدوية: تحط أدويتك وجرعاتها في اليوم، فتشوف جدول الجرعات على مدار ٢٤ ساعة، وتنبيه لتداخل خطر بين أي دوائين، ونسبة التزام أسبوعية بتتحسب من الشبكة اللي بتعلّم عليها.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-j/med-schedule/","c":"apps","i":"💊","t":["medicine","medication","adherence"],"l":"معاينة MIMODOSE 🔗"},{"n":"Mimo First Aid Cards","d":"بطاقات الإسعافات الأولية: تمان بطاقات لكل موقف طوارئ شائع، كل واحدة بخطوات مرقّمة ومؤقّت بيشتغل معاك: عدّاد تنازلي للتبريد والضغط، وعدّاد تصاعدي لتسجيل مدة التشنج أو الإغماء.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-j/first-aid-cards/","c":"apps","i":"🚑","t":["first-aid","emergency","health"],"l":"معاينة MIMOAID 🔗"},{"n":"Mimo Breathing Coach","d":"مدرب التنفس: دايرة بتكبر وانت بتشهق وبتصغر وانت بتزفر، على نمط ٤-٧-٨ أو الصندوق ٤-٤-٤-٤، مع عدّاد للدورات والدقايق اللي قعدتها تتنفس بنظام.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-j/breath-trainer/","c":"apps","i":"💨","t":["breathing","calm","animation"],"l":"معاينة MIMOBREATHE 🔗"},{"n":"Mimo Mood Diary","d":"مفكرة المزاج: سبع أيام، وكل يوم فيه مزاجك وساعات نومك وطاقتك. علّم على اليوم من الشمال، ظبّط الأرقام، والرسم بيرسملك الاتجاه، ويطلعلك أقوى يوم وعلاقة النوم بالمزاج بالأرقام.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-j/mood-log/","c":"apps","i":"📓","t":["mood","sleep","tracking"],"l":"معاينة MIMOMOD 🔗"},{"n":"Mimo Pantry","d":"مخزن البيت: سجل اللي في المطبخ بعدد وتاريخ انتهاء. الحاجات بتترتب بالأقرب انتهاءً، واللي باقي له تلات أيام أو أقل بياخد علامة برتقالي، واللي خلص بيتحط في آخر القائمة. زوّد أو قلّل أو شيل بضغطة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-ae/mimo-pantry/","c":"apps","i":"🧺","t":["مطبخ","مخزون","تنظيم"],"l":"معاينة PANTRY 🔗"},{"n":"Mimo Contacts","d":"دفتر الأسماء: دفتر أسماء في المتصفح. كل شخص ليه تصنيف ونجمة مفضلة، والبحث بيلاقيه بالاسم أو بجزء من الرقم، والاتصال بيفتح تطبيق التليفون على طول.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-af/mimo-contacts/","c":"apps","i":"📇","t":["أسماء","تنظيم","متصفح"],"l":"معاينة CONTACTS 🔗"},{"n":"Mimo Grocery","d":"قائمة السوق: قائمة مشتريات بأسعار تقديرية. علّم اللي اشتريته وهو بينزل تحت، والمجموع التقديري بيتحدث قبل ما تنزل السوق، والأقسام بتخليك تمشي السوق مرة واحدة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-af/mimo-grocery/","c":"apps","i":"🛒","t":["سوق","تنظيم","ميزانية"],"l":"معاينة GROCERY 🔗"},{"n":"Mimo Journal","d":"يوميات: تدوينة بالتاريخ والمزاج وعدد الكلمات. اكتب اللي حصل، وارجع للقديم بالبحث، وكل حاجة بتقعد في المتصفح بتاعك.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-af/mimo-journal/","c":"apps","i":"📓","t":["كتابة","مزاج","متابعة"],"l":"معاينة JOURNAL 🔗"},{"n":"Mimo Chores","d":"عجلة الأدوار: عجلة بتلف وبتوزع أدوار البيت على الأفراد واحد واحد. ضيف الأفراد والأدوار واضغط لف، والعجلة بتقف عند واحد والنتيجة بتظهر.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-af/mimo-chores/","c":"apps","i":"🎡","t":["بيت","تنظيم","قرعة"],"l":"معاينة CHORES 🔗"},{"n":"Mimo Petty Cash","d":"مصروفي: سجل مصاريفك اليومية بقسم ومبلغ. المجموع والباقي من الميزانية بيتحدثوا فورًا، والأشرطة بتوريك القسم اللي بياكل أكتر من غيره.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-af/mimo-petty-cash/","c":"apps","i":"💸","t":["فلوس","ميزانية","مصاريف"],"l":"معاينة PETTY CASH 🔗"},{"n":"Mimo Hijri","d":"هجري: تقويم هجري وميلادي جانب بعض: تاريخ النهارده، شبكة الشهر، وتحويل في الاتجاهين بضبط يوم.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-ah/mimo-hijri/","c":"apps","i":"🌙","t":["تقويم","هجري","تحويل"],"l":"معاينة HIJRI 🔗"},{"n":"Mimo Fuel","d":"وقود: حساب بنزين المشوار: المسافة والاستهلاك وسعر اللتر، وتكلفة الرحلة ونصيب كل راكب.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-ah/mimo-fuel/","c":"apps","i":"⛽","t":["بنزين","مشوار","حساب"],"l":"معاينة FUEL 🔗"},{"n":"Mimo Electric","d":"كهربا: حساب فاتورة الكهربا من الأجهزة: وات كل جهاز وساعات استخدامه، والناتج كيلووات وتكلفة شهرية.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-ah/mimo-electric/","c":"apps","i":"⚡","t":["كهربا","أجهزة","فاتورة"],"l":"معاينة ELECTRIC 🔗"},{"n":"Mimo Tiles","d":"سيراميك: حساب بلاط الأوضة: المساحة وعدد البلاطات والكراتين والتكلفة، مع رسم يوضح القص عند الأطراف.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-ah/mimo-tiles/","c":"apps","i":"🧱","t":["سيراميك","مساحة","تكلفة"],"l":"معاينة TILES 🔗"},{"n":"Mimo Coffee","d":"قهوة: نسبة تحضير القهوة: وزن البن والنسبة تحدد وزن المية وعدد الكوبايات ووقت الاستخلاص.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-ai/mimo-coffee/","c":"apps","i":"☕","t":["قهوة","نسبة","تحضير"],"l":"معاينة COFFEE 🔗"},{"n":"Mimo Taxi Fare","d":"تاكسي: حساب أجرة المشوار: بداية العداد وسعر الكيلو والانتظار وزيادة الليل، مع تعديل الأسعار بنفسك.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-ai/mimo-taxi-fare/","c":"apps","i":"🚕","t":["أجرة","مشوار","تعريفة"],"l":"معاينة TAXI FARE 🔗"},{"n":"Mimo Bread","d":"عجين: نسب العجين على الدقيق: الترطيب والملح والخميرة، ووزن المية والعجين وحصة كل رغيف.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-ai/mimo-bread/","c":"apps","i":"🍞","t":["عجين","نسب","خبز"],"l":"معاينة BREAD 🔗"},{"n":"Mimo Warranty","d":"ضمان: متابعة ضمانات الأجهزة: تاريخ الشراء وشهور الضمان تحدد تاريخ الانتهاء والأيام الباقية.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-ai/mimo-warranty/","c":"apps","i":"🧾","t":["ضمان","أجهزة","تواريخ"],"l":"معاينة WARRANTY 🔗"},{"n":"Mimo Service","d":"صيانة: صيانة العربية بالكيلومتر: آخر صيانة والفترة والعداد الحالي يحددوا موعد الصيانة الجاية بالأيام.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-ai/mimo-service/","c":"apps","i":"🔧","t":["عربية","صيانة","عداد"],"l":"معاينة SERVICE 🔗"},{"n":"Mimo Rent Split","d":"قسمة الشقة: تقسيم الإيجار والفواتير على السكان، مع زيادة اختيارية للغرفة الكبيرة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-ai/mimo-rent-split/","c":"apps","i":"🏠","t":["إيجار","فواتير","تقسيم"],"l":"معاينة RENT SPLIT 🔗"},{"n":"Mimo Solar","d":"سولار: تقدير منظومة شمسية: الاستهلاك الشهري وساعات الشمس تحدد القدرة وعدد الألواح والمساحة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-ai/mimo-solar/","c":"apps","i":"🔆","t":["طاقة","ألواح","سطح"],"l":"معاينة SOLAR 🔗"},{"n":"Mimo Packing","d":"شنطة: قايمة شنطة السفر على عدد الأيام ونوع الرحلة، بكميات محسوبة وعلم اللي اتحزم.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-ai/mimo-packing/","c":"apps","i":"🧳","t":["سفر","شنطة","قايمة"],"l":"معاينة PACKING 🔗"},{"n":"Mimo Dues","d":"أقساط: تقسيم مبلغ على شهور: القسط الشهري وتاريخ آخر قسط وجدول أول ستة شهور.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-ai/mimo-dues/","c":"apps","i":"💳","t":["أقساط","شهور","جدول"],"l":"معاينة DUES 🔗"},{"n":"Mimo Bills","d":"فواتير: فواتير الشهر بمواعيدها ومبالغها: الإجمالي وأقرب فاتورة وباقي كام يوم عليها.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-ai/mimo-bills/","c":"apps","i":"📅","t":["فواتير","مواعيد","شهر"],"l":"معاينة BILLS 🔗"},{"n":"Mimo Time Machine","d":"آلة زمن سينمائية: السنة بتتغير وانت بتنزل بالسكرول عبر 9 محطات، كل محطة بلوحة وألوان ورسم مختلف، والقشرة كلها شاشة كونسول من سنة 2140.","u":"https://ahmedemad0311.github.io/Mimo-Assets/TimeMachine/TimeMachine/TimeMachine.html","c":"creative","i":"🌌","t":[],"l":"معاينة Mimo Time Machine 🔗"},{"n":"Mimo Tarot","d":"اسحب كارت تاروت واحد أو ثلاثة، وكل كارت بيتقلب في الهوا بمعناه في السياق اللي انت فيه.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Tarot/","c":"creative","i":"🔮","t":[],"l":"معاينة Mimo Tarot 🔗"},{"n":"Mimo Plants","d":"دليل زراعة على السطح في مصر: 18 نبات بصورة حقيقية لكل واحد، بحث وفلتر بالأقسام، ولكل نبات مواعيد زراعته والضوء والري وخطوات من البذرة لحد الحصاد.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Plants/","c":"creative","i":"🌱","t":[],"l":"معاينة Mimo Plants 🔗"},{"n":"Mimo Intro","d":"أنيميشن للاسم واللقب مع سيرة ذاتية بتتكتب حرف حرف، وخلفية متحركة، وبيشتغل على أي مقاس شاشة.","u":"https://ahmedemad0311.github.io/Mimo-Intro/","c":"creative","i":"✨","t":[],"l":"معاينة Mimo Intro 🔗"},{"n":"Mimo Hamo","d":"مشغل أغاني حمو الطيخا: مختارات فوق وكل أغانيه تحت بلينكاتها، بواجهة مظلمة وقائمة أغاني من غير ما تخرج من الصفحة.","u":"https://ahmedemad0311.github.io/Mimo-Hamo/","c":"creative","i":"🎤","t":[],"l":"معاينة Mimo Hamo 🔗"},{"n":"Mimo Paint","d":"رسم بالفرشة والألوان: حجم وشفافية للفرشة، تراجع وإعادة، حفظ PNG وإضافة الرسمة لمعرض جوه الموقع، وشغال باللمس على الموبايل.","u":"https://ahmedemad0311.github.io/Mimo-Paint/","c":"creative","i":"🎨","t":[],"l":"معاينة Mimo Paint 🔗"},{"n":"Mimo Music","d":"مشغل موسيقى وبيت ميكر: تراكات مولّدة جوه المتصفح وبيت ميكر 16 خطوة، تسجل إيقاعك وتشغله وتحمّله WAV — مفيش ملفات صوت ولا حقوق.","u":"https://ahmedemad0311.github.io/Mimo-Music/","c":"creative","i":"🎧","t":[],"l":"معاينة Mimo Music 🔗"},{"n":"Mimo Studio","d":"استوديو تصميم وبرمجة (خيالي): صفحة كاملة بخدمات وأعمال وأسعار وأسئلة شائعة ونموذج تواصل، بستايل مظلم وأنيميشن.","u":"https://ahmedemad0311.github.io/Mimo-Studio/","c":"creative","i":"✦","t":[],"l":"معاينة Mimo Studio 🔗"},{"n":"Mimo WordBeat","d":"اكتب أي كلمة أو اسم ويتحول لتراك موسيقي، ونفس الكلمة بتدي نفس التراك دايماً، مع فيجواليزر ولينك تشارك بيه.","u":"https://ahmedemad0311.github.io/Mimo-WordBeat/","c":"creative","i":"🎵","t":[],"l":"معاينة Mimo WordBeat 🔗"},{"n":"Mimo SoundMap","d":"خريطة صوت: ارسم بإيدك أو بالماوس وكل نقطة بتطلع نغمة، وبعدين شغّل رسمتك كأنها أغنية، مع رسمة عشوائية ومسح وحفظ PNG.","u":"https://ahmedemad0311.github.io/Mimo-SoundMap/","c":"creative","i":"🎵","t":[],"l":"معاينة Mimo SoundMap 🔗"},{"n":"Mimo Echo","d":"سجّل 3 ثواني من صوتك، اعكسها، وكررها لوب وضيف طبقات فوقها لحد ما يطلع بيت — كله بيتعمل في المتصفح من غير رفع أي حاجة.","u":"https://ahmedemad0311.github.io/Mimo-Echo/","c":"creative","i":"🔊","t":[],"l":"معاينة Mimo Echo 🔗"},{"n":"Mimo GravityDraw","d":"ارسم والأشكال بتقع وبتترطم وبتتصادم مع بعض بفيزياء حقيقية، غيّر الجاذبية والحجم وشكل الشكل، ونزّل مطر أشكال واحفظ الرسمة PNG.","u":"https://ahmedemad0311.github.io/Mimo-GravityDraw/","c":"creative","i":"🪂","t":[],"l":"معاينة Mimo GravityDraw 🔗"},{"n":"Mimo BeatBox","d":"بيت بوكس بمربعات إيقاع: اضغط المربعات تعمل لوب درمز، غيّر السرعة بالـBPM، اسمعه بيتكرر، ونزّله ملف WAV — كل الأصوات مولّدة من المتصفح.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-BeatBox/","c":"creative","i":"🥁","t":[],"l":"معاينة Mimo BeatBox 🔗"},{"n":"Mimo Piano","d":"بيانو بأصوات مولّدة من المتصفح: اعزف بالمفاتيح أو بكيبورد الكمبيوتر، سجّل لحنك وشغّله تاني، وبدّل نوع الصوت.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Piano/","c":"creative","i":"🎹","t":[],"l":"معاينة Mimo Piano 🔗"},{"n":"Mimo Studio Pro","d":"كانفس تصميم حر: مستطيل ودايرة ومثلث ونص وخط وصور، تحرّكهم بالماوس وترتّب الطبقات وتغيّر اللون والحجم وتصدّر التصميم PNG.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Studio/","c":"creative","i":"🎨","t":[],"l":"معاينة Mimo Studio Pro 🔗"},{"n":"Mimo Paint Pro","d":"رسم بالفرشة والخط والمستطيل والدائرة والممحاة وشفط اللون، بتراجع وتكرار وتحميل PNG، وشغال باللمس.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-PaintPro/","c":"creative","i":"🖌️","t":[],"l":"معاينة Mimo Paint Pro 🔗"},{"n":"Mimo Camera","d":"كاميرا جوه المتصفح: صوّر من كاميرا جهازك بست فلاتر، مؤقت 3 و5 ثواني، مرايا وتبديل الكاميرا، معرض للجلسة، وتحميل PNG.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Camera/","c":"creative","i":"📸","t":[],"l":"معاينة Mimo Camera 🔗"},{"n":"Mimo Voice","d":"مسجل صوت: يسجل من المايك برسم بياني حي للموجة، إيقاف مؤقت وكمّل، ومكتبة تسجيلات تشغلها أو تحملها.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Voice/","c":"creative","i":"🎙️","t":[],"l":"معاينة Mimo Voice 🔗"},{"n":"Mimo Piano Pro","d":"بيانو متولّد بالكامل من Web Audio من غير أي ملفات صوت: 13 مفتاح بأسودهم، أربع أشكال موجة، تغيير اوكتاف، تسجيل وتشغيل اللي عزفته، مترونوم، وتلات ألحان جاهزة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-PianoPro/","c":"creative","i":"🎹","t":[],"l":"معاينة Mimo Piano Pro 🔗"},{"n":"Mimo Drum Machine","d":"درم ماكينة 16 خطوة بـ 8 أصوات متولّدة من Web Audio (كيك، سنير، هات، كلاب، توم، ريم، كراش): سرعة من 60 لـ 180، أربع أنماط جاهزة، نمط عشوائي، وحفظ للنمط.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-DrumMachine/","c":"creative","i":"🥁","t":[],"l":"معاينة Mimo Drum Machine 🔗"},{"n":"Mimo Whiteboard","d":"سبورة رسم: قلم وممحاة وخط ومستطيل ودايرة وسهم، 8 ألوان وحجم متغير، تراجع وإعادة، ومسح وتحميل الرسمة PNG. بتشتغل بالماوس واللمس.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Whiteboard/","c":"creative","i":"🖌️","t":[],"l":"معاينة Mimo Whiteboard 🔗"},{"n":"Mimo Gradient Lab","d":"مولّد تدرجات لونية: خطي ودائري ومخروطي، لحد 6 ألوان بمواقع متغيرة، زاوية كاملة، 8 تدرجات جاهزة، نسخ كود CSS، وتحميل التدرج صورة PNG.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-GradientLab/","c":"creative","i":"🌈","t":[],"l":"معاينة Mimo Gradient Lab 🔗"},{"n":"Mimo Pixel Art","d":"محرر رسم بكسل بشبكة 16 أو 24 أو 32: 16 لون جاهز ولون مخصص، قلم ومسح وتعبئة، تراجع، وتحميل الرسمة PNG بحجم 512.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-PixelArt/","c":"creative","i":"🎨","t":[],"l":"معاينة Mimo Pixel Art 🔗"},{"n":"Mimo Name Particles","d":"اسم من جزيئات: اكتب أي اسم وشوف ألف جزيء بيتجمعوا ويكوّنوه، وبعدين انثرهم تاني بزرار واحد.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-p/particle-name/","c":"creative","i":"✨","t":["particles","type","canvas"],"l":"معاينة PARTICLE NAME 🔗"},{"n":"Mimo Wave Mixer","d":"مُركّب الموجات: تلات موجات فوق بعض، تحرّك التردد والشكل والسرعة وتشوف الرسم بيتغيّر، وتسمع النغمة لو حبيت.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-p/wave-synth/","c":"creative","i":"🎚️","t":["sound","waveform","canvas"],"l":"معاينة WAVE SYNTH 🔗"},{"n":"Mimo Gradient Studio","d":"معمل التدرجات: لونين وزاوية ونوع تدرج وحبيبات، وتشوف الخلفية اللي تصلح لموقعك بتتكوّن قدامك، وتنزلها صورة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-p/gradient-lab/","c":"creative","i":"🌈","t":["gradient","color","design"],"l":"معاينة GRADIENT LAB 🔗"},{"n":"Mimo ASCII Cam","d":"كاميرا أسكي: شاشة بتتحول لحروف، من غير كاميرا ولا إذن: النقش بيتولّد جوه الصفحة وبيترجم أسكي حرف حرف.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-p/ascii-cam/","c":"creative","i":"📷","t":["ascii","generative","type"],"l":"معاينة ASCII CAM 🔗"},{"n":"Mimo Pixel Draw","d":"رسم بيكسل: شبكة بيكسلات وألوان جاهزة، ارسم بصباعك على الموبايل ونزّل الرسمة صورة في لحظة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-p/pixel-paint/","c":"creative","i":"🖌️","t":["paint","pixel","canvas"],"l":"معاينة PIXEL PAINT 🔗"},{"n":"Mimo Letter Stage","d":"مسرح الحروف: اكتب كلمة وشوفها بترقص: موجة أو دوران أو نبض أو قوس، بسرعة وحجم تحت إيدك.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-p/type-play/","c":"creative","i":"🔤","t":["typography","motion","canvas"],"l":"معاينة TYPE PLAY 🔗"},{"n":"Mimo Pattern Mirror","d":"مشكال: ارسم خط واحد وشوفه بيتكرر في مرايا متقابلة لحد ما يبقى مشكال كامل، وزوّد الأضلاع أو وقّف الدوران.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-p/kaleidoscope/","c":"creative","i":"🔮","t":["symmetry","drawing","canvas"],"l":"معاينة KALEIDOSCOPE 🔗"},{"n":"Mimo Sound Draw","d":"رسم الصوت: تحرّك التردد والعلو والتلاشي وتشوف الصوت مرسوم شرايط، وتسمع النغمة اللي رسمتها بنفسك.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-p/sound-paint/","c":"creative","i":"🎶","t":["sound","visual","canvas"],"l":"معاينة SOUND PAINT 🔗"},{"n":"Mimo Mandala","d":"مولّد الماندالا: بتلات وطبقات وألوان، وكل زرار بيولّد ماندالا جديدة ببذرة مختلفة، وتنزلها صورة بضغطة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-p/mandala-gen/","c":"creative","i":"🌸","t":["mandala","generative","art"],"l":"معاينة MANDALA GEN 🔗"},{"n":"Mimo Light Trails","d":"خطوط الضوء: نقط مضيئة بتسيب وراها خطوط، تحرّك سرعتها وطول أثرها ولونها، وتلفّ صباعك على الشاشة تسوقها.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-p/light-trails/","c":"creative","i":"🌠","t":["particles","glow","canvas"],"l":"معاينة LIGHT TRAILS 🔗"},{"n":"Mimo Gradient","d":"مختبر التدرجات: ظبّط الزاوية والمحطات وشوف التدرج بيتغيّر في نفس اللحظة، وخد كود CSS جاهز للنسخ.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-u/mimo-gradient/","c":"creative","i":"🎨","t":["تدرج","CSS","تصميم"],"l":"معاينة GRADIENT 🔗"},{"n":"Mimo Markov","d":"نص ماركوف: سلسلة ماركوف بتتعلّم من نص وتولّد نص جديد بنفس الإيقاع: غيّر طول السلسلة وشوف الناتج بيتغيّر.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-x/mimo-markov/","c":"creative","i":"✒️","t":["نصوص","توليد","إحصاء"],"l":"معاينة MARKOV 🔗"},{"n":"Mimo Shader Lab","d":"ملعب شيدر: الشيدر برنامج صغير بيتنفّذ على كل بكسل في نفس اللحظة، وده اللي بيخلي الشكل ده ممكن. عدّل الكود على الشمال وشوف الصورة بتتغيّر، ولو غلطت هتقولك السطر اللي فيه المشكلة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-y/mimo-shader-lab/","c":"creative","i":"🌈","t":["شيدر","ويب جي إل","رسومات"],"l":"معاينة SHADER LAB 🔗"},{"n":"Mimo Soft Body","d":"جسم طري: مفيش شكل ثابت هنا، فيه نقط وسوست بينها. كل نقطة بتتحرك بالسرعة اللي كانت عليها، وكل سلك بيحاول يرجع لطوله الأصلي. اسحب أي نقطة بإيدك وشوف باقي الجسم بيرد عليها.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-z/mimo-soft-body/","c":"creative","i":"🪀","t":["فيزياء","سوست","محاكاة"],"l":"معاينة SOFT BODY 🔗"},{"n":"Mimo Metaballs","d":"كرات لزجة: مفيش شكل مرسوم هنا. كل نقطة في الشبكة بتجمع تأثير الكرات اللي حواليها، وأي نقطة عدّت الحد بتبقى جوه الشكل. الحدود بين جوه وبره بتترسم خطوة خطوة، وده اللي بيعمل الاندماج اللي بتشوفه.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-aa/mimo-metaballs/","c":"creative","i":"🫧","t":["رسومات","كفاف","مجال"],"l":"معاينة METABALLS 🔗"},{"n":"Mimo Kernel","d":"نواة الفلتر: كل فلتر صورة هو تسعة أرقام. بتضربهم في البكسلات اللي حوالين كل بكسل وتجمع، والناتج هو الصورة الجديدة. التنعيم بيوزّع القيمة، التحديد بيطرّح الجيران، والحواف بتظهر لما الجيران يختلفوا عن بعض.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-ac/mimo-kernel/","c":"creative","i":"🔲","t":["صور","فلتر","بكسل"],"l":"معاينة KERNEL 🔗"},{"n":"Mimo Dither","d":"التمويه بيحوّل الصورة لنقطتين بس، أسود وأبيض، من غير ما تفقد الشكل. كل خلية بتتقارن بقيمة في مصفوفة مرتبة، فالخلايا اللي جنب بعض بتدي درجات رمادي مش موجودة في الملف أصلاً.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-ad/mimo-dither/","c":"creative","i":"🌗","t":["صور","تمويه","بكسل"],"l":"معاينة DITHER 🔗"},{"n":"Mimo Maqam Machine","d":"آلة النغم: ولّد موسيقى حية بمقام عربي: باس وإيقاع ولحن يتغير مع كل بذرة، بصوت محسوب داخل المتصفح.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-d/sound-engine/","c":"creative","i":"🎵","t":["صوت","إبداعي","موسيقى"],"l":"معاينة Sound Engine 🔗"},{"n":"Mimo Craft Atlas","d":"أطلس الحرف المصرية: خريطة لدبابيس الحرف اليدوية في مصر: الخيامية والنحاس والسجاد والتلي والخوص، كل دبوس بيفتح كارت للحرفة ومكانها.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-f/heritage-crafts/","c":"creative","i":"🏺","t":["تراث","خريطة","حرف"],"l":"معاينة Craft Atlas 🔗"},{"n":"Mimo Dialect Lab","d":"معمل اللهجات: نفس الجملة بالقاهري والإسكندري والصعيدي جنب بعض، والكلمات اللي بتختلف بتتعلّم بالأحمر مع زرار نطق.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-f/dialect-lab/","c":"creative","i":"💼","t":["لغة","لهجات","صوت"],"l":"معاينة Dialect Lab 🔗"},{"n":"Mimo Synth Board","d":"لوحة السينث: ١٢ باد بولي فونيك بفلتر وموجة قابلة للتغيير وراسم إشارة حي، تشتغل باللمس والماوس والكيبورد.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-g/synth-pad/","c":"creative","i":"🎵","t":["صوت","إبداعي"],"l":"معاينة REDPAD 🔗"},{"n":"Mimo Calligraphy Coach","d":"مدرب الخط العربي: تختار حرف، تشوف مسار القلم بتاعه، وترسم فوقه بإيدك. المدرب بيقيس تغطيتك للمسار ودقتك ويديك نتيجة من ١٠٠، وتقدر تعيد المحاولة على نفس الحرف.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-i/khat-coach/","c":"creative","i":"🖋️","t":["arabic","handwriting","practice"],"l":"معاينة MIMOKHAT 🔗"},{"n":"Mimo Sleep Noise","d":"محلل ضوضاء النوم: تحرّك الشارع والتكييف والجيران والنافذة، وتشوف ضوضاء كل ساعة من ساعات نومك على رسم واحد، مع درجة إزعاج وعدد مرات الاستيقاظ المتوقعة وأهدأ ٣ ساعات في ليلتك.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-j/sleep-noise/","c":"creative","i":"😴","t":["sleep","noise","simulation"],"l":"معاينة MIMONIGHT 🔗"},{"n":"Mimo Watercolor","d":"ألوان مية: فرشة على ورق خشن. كل لمسة شفافة وبتتراكم، فاللون بيغمق كل ما تعدي على نفس المكان، والبلل بيخلي الحدود تسيح بره. ملمس الورق بيقطع الشفافية عشان تبان حبيبات الصبغة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-ae/mimo-watercolor/","c":"creative","i":"🎨","t":["رسم","ألوان","فن"],"l":"معاينة WATERCOLOR 🔗"},{"n":"Mimo Neon","d":"لافتة نيون: اكتب أي كلمة وشوفها لافتة نيون. التوهج بيتحسب على تلات طبقات: هالة واسعة وهالة ضيقة وقلب الحرف، والرمشة بتقطع الكهرباء لجزء من الثانية.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-af/mimo-neon/","c":"creative","i":"🪩","t":["نيون","تصميم","نص"],"l":"معاينة NEON 🔗"},{"n":"Mimo Paper Cut","d":"ورق مقصوص: طبقات ورق مقصوص فوق بعضها بألوان غامقة بالتدريج. كل طبقة شكلها متكرر بحجم أصغر، والظل بينهم هو اللي بيدي الإحساس بالعمق.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-af/mimo-paper-cut/","c":"creative","i":"🗂️","t":["ورق","فن","ظل"],"l":"معاينة PAPER CUT 🔗"},{"n":"Mimo Ink Blot","d":"بقعة حبر: حبر على ورق مطوي. دوس على الورقة تضيف بقعة، وكل بقعة بتتنسخ على النص التاني بالمرايا، فالتماثل نتيجة الطية مش رسم.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-af/mimo-ink-blot/","c":"creative","i":"🖤","t":["حبر","تماثل","فن"],"l":"معاينة INK BLOT 🔗"},{"n":"Mimo Chalkboard","d":"سبورة طبشورة: سبورة خضرا وطبشورة بتسيب حبيبات. كل لمسة فيها عشوائية صغيرة، فالحرف بيبان فيه فراغات زي الطبشورة الحقيقية.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-ag/mimo-chalkboard/","c":"creative","i":"🖍️","t":["رسم","طبشورة","ملمس"],"l":"معاينة CHALKBOARD 🔗"},{"n":"Mimo Truchet","d":"تروشيه: بلاطات بأقواس متعاكسة بتكوّن شكل بيتغير: دوس تلف بلاطة، وغيّر اللوحة والألوان.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-ah/mimo-truchet/","c":"creative","i":"🧩","t":["بلاط","ألوان","حركة"],"l":"معاينة TRUCHET 🔗"},{"n":"Mimo Aurora","d":"شفق: ستارة شفق مرسومة بموجات متراكبة بتتحرك، مع نجوم وأرض سودة وألوان بتتبدل.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-ai/mimo-aurora/","c":"creative","i":"🌌","t":["شفق","موجات","ضوء"],"l":"معاينة AURORA 🔗"},{"n":"Mimo Kintsugi","d":"كنتسوجي: إناء خزفي بشقوق متفرعة متملية بمعدن ذهب أو فضة، وكل ضغطة بتضيف شق جديد.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-aj/mimo-kintsugi/","c":"creative","i":"🏺","t":["كنتسوجي","شقوق","ذهب"],"l":"معاينة KINTSUGI 🔗"},{"n":"Mimo Terrazzo","d":"تيرازو: بلاطة تيرازو بشظايا رخام مضلعة بألوان محدودة، وكثافة الشظايا بتتغير من السلايدر.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-aj/mimo-terrazzo/","c":"creative","i":"🪨","t":["تيرازو","شظايا","رخام"],"l":"معاينة TERRAZZO 🔗"},{"n":"Mimo Diorama","d":"ديوراما: مشهد ديوراما بست طبقات جبال كل واحدة بتتحرك بسرعة مختلفة، مع ليل ونهار وطيور.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-aj/mimo-diorama/","c":"creative","i":"🏔️","t":["ديوراما","طبقات","عمق"],"l":"معاينة DIORAMA 🔗"},{"n":"Mimo Lenticular","d":"لينتيكولار: طبعة لينتيكولار بشرايط بتعرض صورتين، والصورة بتتبدل مع موضع النظر.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-aj/mimo-lenticular/","c":"creative","i":"🎞️","t":["لينتيكولار","شرايط","عدسة"],"l":"معاينة LENTICULAR 🔗"},{"n":"Mimo Orbit","d":"المجموعة الشمسية بسرعات الكواكب الحقيقية نسبة لبعض، ودوس على أي كوكب تشوف بياناته.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Orbit/","c":"experiments","i":"🪐","t":[],"l":"معاينة Mimo Orbit 🔗"},{"n":"Mimo GravityText","d":"اكتب أي كلمة وارميها: كل حرف بيقع بفيزياء ويتصادم مع التاني، وتسحب الحروف بإيدك أو تفجّرهم كلهم.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-GravityText/","c":"experiments","i":"🔤","t":[],"l":"معاينة Mimo GravityText 🔗"},{"n":"Mimo DNA","d":"اكتب اسمك والموقع يولّد كائن حي جيناته من حروف الاسم: الجسم والحركة والعيون والقرون والألوان، وبيكبر مع كل زيارة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-DNA/","c":"experiments","i":"🧬","t":[],"l":"معاينة Mimo DNA 🔗"},{"n":"Mimo Particle Field","d":"حقل جزيئات تفاعلي: 4 أنماط (شبكة، حرة، دوامة، جذب للماوس)، خطوط بتوصل الجزيئات القريبة، عدد وسرعة وألوان متغيرة، وزرار انفجار.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-ParticleField/","c":"experiments","i":"✨","t":[],"l":"معاينة Mimo Particle Field 🔗"},{"n":"Mimo Fluid Dots","d":"محاكاة سائل بالنقط: حرّك اللزوجة والجذب وعدد النقط، وتشوف السائل بيتماسك ويتقسّم ويتحرك قدامك، مع سرعة وطاقة بيتغيروا في اللحظة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-q/fluid-sim/","c":"experiments","i":"💦","t":["fluid","particles","simulation"],"l":"معاينة FLUID 🔗"},{"n":"Mimo Flock","d":"سرب طيور بيطير لوحده: ظبط التباعد والمحاذاة والتجاذب، وتشوف السرب بيتحول من فرقة مبعثرة لقطعة واحدة ماشية في اتجاه، والصقر بيقلب الدنيا.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-q/flocking/","c":"experiments","i":"🐦","t":["boids","flocking","emergence"],"l":"معاينة FLOCK 🔗"},{"n":"Mimo Sand Gravity","d":"رمل وجاذبية: صبّ رمل وميّة على صندوق، حرّك الرياح، وشوف الحبات بتبني كومات لوحدها من غير أي معادلة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-q/sand-gravity/","c":"experiments","i":"🏖️","t":["sand","gravity","cellular"],"l":"معاينة SANDGRAV 🔗"},{"n":"Mimo Cellular","d":"أوتوماتا خلوية: غيّر القاعدة والسرعة والكثافة، وشوف الشبكة بتولّد أنماط وبتدور في دورات، وبتفضل حية أو بتموت بالكامل.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-q/automata/","c":"experiments","i":"🧫","t":["cellular-automata","life","rules"],"l":"معاينة AUTOMATA 🔗"},{"n":"Mimo Ray Trace","d":"تتبع أشعة صغير: مشهد كرات وضوء بيترسم شعاع بشعاع قدامك، مع ظل ناعم وانعكاسات، والأرقام بتقولك كام عينة اتراكمت في كل بكسل.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-q/mini-trace/","c":"experiments","i":"🔦","t":["raytracing","lighting","render"],"l":"معاينة RAYTRACE 🔗"},{"n":"Mimo Wind Cloth","d":"قماش في الريح: علّق قماش والرياح بتضربه، امسكه بإيدك، وشوف الخيوط بتشد وبتقطع لما تعدّي مقاومة التمزق.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-q/cloth-sim/","c":"experiments","i":"🧵","t":["cloth","verlet","tearing"],"l":"معاينة CLOTH 🔗"},{"n":"Mimo Fretboard","d":"لوحة الجيتار: اختار المقام والجذر وشوف النغمات على زند الجيتار، واسمعلها طالعة بالترتيب.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-s/mimo-fretboard/","c":"experiments","i":"🎸","t":["موسيقى","جيتار","مقامات"],"l":"معاينة FRETBOARD 🔗"},{"n":"Mimo Lissajous","d":"لوحة ليساجو: حرّك فرق الطور والنسبة والسرعة وشوف منحنى ليساجو بيتحوّل ويتقفل على نفسه، مع عدد الدورات.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-t/mimo-lissajous/","c":"experiments","i":"🌀","t":["رياضيات","منحنيات","حركة"],"l":"معاينة LISSAJOUS 🔗"},{"n":"Mimo Mandelbrot","d":"ماندلبرو: كبّر في مجموعة ماندلبرو وشوف التفاصيل بتتكرر على كل مقياس: اسحب بإيدك للتحريك، وزوّد التكرارات عشان تطلع تفاصيل أكتر.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-w/mimo-mandelbrot/","c":"experiments","i":"🌀","t":["فركتال","كانفس","رياضيات"],"l":"معاينة MANDELBROT 🔗"},{"n":"Mimo Boids","d":"أسراب: ميّة طير بيطيروا مع بعض من غير قائد: كل واحد بيتبع تلات قواعد بسيطة، والنظام كله بيتصرف كأنه حي.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-w/mimo-boids/","c":"experiments","i":"🐦","t":["محاكاة","أسراب","فيزياء"],"l":"معاينة BOIDS 🔗"},{"n":"Mimo Pascal","d":"مثلث باسكال: شوف مثلث باسكال بيتكوّن سطر ورا سطر: كل رقم مجموع اللي فوقه، والأسطر دي هي معاملات مفكوك (a+b)ⁿ.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-w/mimo-pascal/","c":"experiments","i":"🔺","t":["رياضيات","مثلث","أنماط"],"l":"معاينة PASCAL 🔗"},{"n":"Mimo Turing","d":"آلة تورينج: آلة تورينج بشريط حقيقي: شوف الرأس بيتحرك والحالة بتتغيّر خطوة بخطوة، من زيادة رقم ثنائي لقندس مشغول.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-x/mimo-turing/","c":"experiments","i":"🤖","t":["حوسبة","آلة","حالات"],"l":"معاينة TURING 🔗"},{"n":"Mimo Quadtree","d":"شجرة رباعية: نقاط على المستوى وشجرة رباعية بتقسم الفراغ لأربع خلايا كل ما تزيد النقط، مع استعلام بيلاقي اللي جوه مربع بسرعة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-x/mimo-quadtree/","c":"experiments","i":"🔲","t":["بنية بيانات","فراغ","استعلام"],"l":"معاينة QUADTREE 🔗"},{"n":"Mimo Perlin Field","d":"حقل بيرلين: ضوضاء بيرلين بطبقات: غيّر المقياس وعدد الطبقات والثبات وشوف الحقل بيتغيّر من سحابة ناعمة لتضاريس حادة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-x/mimo-perlin-field/","c":"experiments","i":"🌫️","t":["ضوضاء","إجرائية","تضاريس"],"l":"معاينة PERLIN FIELD 🔗"},{"n":"Mimo Pathfinder","d":"إيجاد المسار: تلات خوارزميات على نفس الخريطة: A* بتوازن بين البعد والمسار، دايكسترا بتفحص كل حاجة حواليها، والجشع بيجري ورا الهدف. ارسم حواجز وشوف الفرق في عدد النقط اللي كل واحدة فحصتها.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-y/mimo-pathfinder/","c":"experiments","i":"🧭","t":["خوارزمية","مسارات","رسم بياني"],"l":"معاينة PATHFINDER 🔗"},{"n":"Mimo Erosion","d":"تعرية: التضاريس اللي بتتولّد بالضوضاء بتبان ناعمة ومش حقيقية، لأن مفيش حاجة نحتتها. هنا المطر بينحت: كل قطرة بتنزل وتشيل رمل وتحطه في مكان تاني، وبعد آلاف القطرات بيطلع وديان وحواف.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-y/mimo-erosion/","c":"experiments","i":"🏔️","t":["تضاريس","محاكاة","ضوضاء"],"l":"معاينة EROSION 🔗"},{"n":"Mimo Genetic Cars","d":"سيارات جينية: مفيش حد بيقول للعربية تلف إزاي. كل واحدة عندها شبكة عصبية صغيرة بتقرا حساساتها، واللي بيوصل أبعد بيسيب نسله في الجيل اللي بعده. سيبها شوية وشوف السواقة بتتحسن.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-y/mimo-genetic-cars/","c":"experiments","i":"🧬","t":["خوارزمية جينية","شبكات عصبية","محاكاة"],"l":"معاينة GENETIC CARS 🔗"},{"n":"Mimo IK Arm","d":"ذراع IK: عايز الذراع توصل لنقطة معينة، بس إنت مش بتحدد الزوايا، إنت بتحدد الهدف. FABRIK بيرجع من الهدف للقاعدة وبعدين للهدف تاني، لحد ما المفاصل تلاقي وضعها. جرّب تبعد الهدف عن المدى وشوف الذراع بتعمل إيه.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-z/mimo-ik-arm/","c":"experiments","i":"🦾","t":["حركة","مفاصل","خوارزمية"],"l":"معاينة IK ARM 🔗"},{"n":"Mimo Key Exchange","d":"تبادل المفاتيح: أحمد وسارة بيتفقوا على سر واحد، وكل اللي بيتبعت على الخط أرقام عادية. اللي بيتنصّت شايف كل حاجة ومش عارف يوصل للسر إلا إنه يجرّب كل الاحتمالات. الأرقام هنا صغيرة عشان تشوف الفكرة، وفي الحقيقة الطول بيخلي التخمين مستحيل.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-aa/mimo-key-exchange/","c":"experiments","i":"🔐","t":["تشفير","أمان","أرقام"],"l":"معاينة KEY EXCHANGE 🔗"},{"n":"Mimo TSP","d":"أقصر دورة: المشكلة اسمها بائع متجول: لف على كل المدن مرة واحدة وارجع لأول واحدة بأقل مسافة. مفيش حل سريع ليها، بس فيه تحسينات محلية: خد قطعة من الدورة واعكسها، ولو الطول قل خدها. كرّر وده اللي بيحصل قدامك.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-ab/mimo-tsp/","c":"experiments","i":"🗺️","t":["تحسين","مسارات","خوارزمية"],"l":"معاينة TSP 🔗"},{"n":"Mimo Graph Coloring","d":"تلوين الشبكات: التلوين بيظهر في كل حاجة من جداول الحصص لتوزيع ترددات الشبكات: عايز أقل عدد ألوان من غير ما يتلاقى لونين على خط واحد. الجشع بيمشي بالترتيب، وDSATUR بيبدأ بالنقط اللي عندها أكتر جيران ملونة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-ab/mimo-graph-coloring/","c":"experiments","i":"🎯","t":["تلوين","شبكات","خوارزمية"],"l":"معاينة GRAPH COLORING 🔗"},{"n":"Mimo Kalman","d":"مرشّح كالمان: الحساس بيقرا غلط دايماً. بدل ما تصدّقه أو ترميه، المرشّح بيجمع قراءته مع توقّعه للحركة بوزن محسوب. غيّر ضجيج القياس وثقة الحركة وشوف الفرق بين الخطأ الخام وخطأ المرشّح.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-ab/mimo-kalman/","c":"experiments","i":"📉","t":["إشارات","ضجيج","تقدير"],"l":"معاينة KALMAN 🔗"},{"n":"Mimo Knapsack","d":"حقيبة الظهر: مش بتختار الأغلى ولا الأخف، بتختار اللي يجيب أعلى قيمة في حدود الوزن. الحل بيتبني من غير ما تجرّب كل التوليفات: كل خانة في الجدول بتسأل سؤال واحد، آخد القطعة دي ولا لأ، وبتشيل أحسن إجابة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-ac/mimo-knapsack/","c":"experiments","i":"🎒","t":["برمجة ديناميكية","تحسين","جدول"],"l":"معاينة KNAPSACK 🔗"},{"n":"Mimo Collision","d":"تصادم: مفيش صندوق حوالين الشكل هنا. الطريقة بتاخد كل ضلع، تمدّه في محور، وتشوف الشكلين متداخلين على المحور ده ولا لأ. لو فيه محور واحد بيفصلهم، يبقى مفيش تصادم، وخلاص.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-ac/mimo-collision/","c":"experiments","i":"💥","t":["ألعاب","هندسة","فيزياء"],"l":"معاينة COLLISION 🔗"},{"n":"Mimo Regression","d":"حط نقط والخط بيرسم لوحده. الخط مش بيعدي على النقط، هو اللي بيقلل مجموع مربعات البواقي، وكل نقطة بتسحبه ناحيتها بقدر مربع بعدها. الميل والتقاطع و R² بيتحدثوا مع كل نقطة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-ad/mimo-regression/","c":"experiments","i":"📈","t":["إحصاء","انحدار","بيانات"],"l":"معاينة REGRESSION 🔗"},{"n":"Mimo N-Queens","d":"حط ملكات على اللوحة من غير ما يتقابلوا. البحث بيحط ملكة في كل صف وينزل، ويرجع خطوة لورا أول ما يقفل، فبتشوف الشجرة وهي بتتقطع بدل ما تتجرب كاملة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-ad/mimo-nqueens/","c":"experiments","i":"👑","t":["خوارزميات","رجوع","شطرنج"],"l":"معاينة N-QUEENS 🔗"},{"n":"Mimo Ant Colony","d":"مستعمرة النمل: سبعين نملة بتدور على الأكل وترجع للعش. الأثر الكيماوي بيتبخر، فالطريق القصير بيتزحم أسرع ويفضل ظاهر. مفيش خريطة ولا قائد.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-af/mimo-ant-colony/","c":"experiments","i":"🐜","t":["نمل","خوارزميات","محاكاة"],"l":"معاينة ANT COLONY 🔗"},{"n":"Mimo Traffic Flow","d":"سير المرور: عربيات على طريق واحد كل واحدة بتقيس اللي قدامها. فرملة صغيرة بتكبر لموجة اختناق بتمشي لورا، والموجة دي هي اللي بتعمل الزحمة من غير سبب.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-af/mimo-traffic-flow/","c":"experiments","i":"🚗","t":["مرور","محاكاة","موجات"],"l":"معاينة TRAFFIC FLOW 🔗"},{"n":"Mimo Predator Prey","d":"مفترس وفريسة: فريسة بتاكل وتتكاثر ومفترس بيصطادها. العددين بيتنازلوا ويطلعوا في دورة، والرسم بيوريك الدورة دي وهي بتحصل.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-af/mimo-predator-prey/","c":"experiments","i":"🐺","t":["أحياء","محاكاة","دورة"],"l":"معاينة PREDATOR PREY 🔗"},{"n":"Mimo Heat Diffusion","d":"انتشار الحرارة: صفيحة معدنية بتتسخن نقطة فيها. الحرارة بتزحف للجيران حسب معامل التوصيل، وتقدر تبرّد الطرف وتشوف التدرج.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-ag/mimo-heat-diffusion/","c":"experiments","i":"🌡️","t":["حرارة","فيزياء","محاكاة"],"l":"معاينة HEAT DIFFUSION 🔗"},{"n":"Mimo Wave Packet","d":"حزمة موجية: حزمة من موجات بترددات قريبة. الحزمة بتتحرك وبتفرد مع الوقت، وكل ما العرض يقل الفرد يبقى أسرع.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-ag/mimo-wave-packet/","c":"experiments","i":"〰️","t":["موجات","فيزياء","محاكاة"],"l":"معاينة WAVE PACKET 🔗"},{"n":"Mimo Double Pendulum","d":"بندول مزدوج: بندولين متصلين بحركة فوضوية ومسار بيتسجل، وأي تغيير صغير بيغيّر المسار كله.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-aj/mimo-double-pendulum/","c":"experiments","i":"⏱️","t":["بندول مزدوج","فوضى","مسار"],"l":"معاينة DOUBLE PENDULUM 🔗"},{"n":"Mimo Three Body","d":"ثلاث أجسام: تلات أجسام بتجذب بعض بجاذبية نيوتن، بمسارات وقياس انحراف الطاقة كل خطوة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-aj/mimo-three-body/","c":"experiments","i":"🌌","t":["ثلاث أجسام","جاذبية","طاقة"],"l":"معاينة THREE BODY 🔗"},{"n":"Mimo Air Grid","d":"مخطط جودة الهواء على مستوى الشارع: يحسب تركيز الجسيمات في كل بقعة من الحي من الحركة والورش ومواقع البناء، ويقارنه بحد منظمة الصحة العالمية قبل ما تقرر تسكن فين.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-a/cairo-airgrid/","c":"experiments","i":"💨","t":["بيئة","مدن","نقل"],"l":"معاينة AirGrid 🔗"},{"n":"Mimo Block Energy","d":"ميزانية طاقة الحي: يحاكي كل ساعة في اليوم: حمل الكهرباء، توليد الشمس، وشغل البطارية، ويطلع نسبة الاكتفاء الذاتي وتكلفة الشبكة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-a/district-energy/","c":"experiments","i":"⚡","t":["طاقة","مدن"],"l":"معاينة District 24 🔗"},{"n":"Mimo Transit Demand","d":"نموذج الطلب على النقل: يوزّع رحلات السكان على المناطق بجاذبية الوظائف، ويطلع عدد الركاب على كل خط ومستوى الزحمة في الذروة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-a/transit-demand/","c":"experiments","i":"🚇","t":["نقل","مدن"],"l":"معاينة Demand Model 🔗"},{"n":"Mimo Vertical Farm","d":"توزيع مساحات الزراعة العمودية: يوزّع صواني الزراعة على المحاصيل بأعلى ربح مع تغطية طلب السوق، ويحسب المية والطاقة اللي بيستهلكها كل محصول.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-a/vertical-farm/","c":"experiments","i":"🌱","t":["غذاء","مدن"],"l":"معاينة Vertical Allocator 🔗"},{"n":"Mimo Noise Map","d":"خريطة الضوضاء: يرسم مستوى الضوضاء في كل نقطة من الحي ويحدد ارتفاع الحواجز اللي ترجّع الشارع تحت الحد القانوني.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-a/noise-map/","c":"experiments","i":"💨","t":["بيئة","مدن"],"l":"معاينة Quiet Grid 🔗"},{"n":"Mimo Flood Risk","d":"مخاطر الفيضان: يحسب جريان المطر على الأحواض وشبكة المواسير، ويقول لك أي شارع بيغرق وإلى أي عمق في كل عاصفة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-a/flood-risk/","c":"experiments","i":"🌊","t":["مياه","مناخ"],"l":"معاينة Storm Ledger 🔗"},{"n":"Mimo Dark Sky","d":"مخطط إضاءة يحمي سماء الليل: يوازن إضاءة الشارع مع وهج السماء ويقترح تبديل الكشافات اللي يحافظ على الأمان ويقلل التلوث الضوئي.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-a/skyglow-lighting/","c":"experiments","i":"💨","t":["بيئة","طاقة"],"l":"معاينة NightGuard 🔗"},{"n":"Mimo Satellite Orbit","d":"مدار: احسب مسار قمر صناعي حول الأرض من ارتفاع الحضيض والشذوذ، وشاهد السرعة والدورة والطاقة لحظة بلحظة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-d/madar-orbit/","c":"experiments","i":"🌍","t":["فضاء","محاكاة","فيزياء"],"l":"معاينة Orbit 🔗"},{"n":"Mimo Home Battery","d":"خزان البيت: شغّل يومًا كاملًا لبطارية منزلية: متى تشحن من الشمس، ومتى تغذي البيت، وكم توفّر في الفاتورة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-d/battery-home/","c":"experiments","i":"⚡","t":["طاقة","محاكاة","اقتصاد"],"l":"معاينة Home Battery 🔗"},{"n":"Mimo Mars Storm","d":"عاصفة المريخ: حرّك عمق الغبار على المريخ وشاهد ما يتبقى من ضوء الشمس وحرارة السطح ومدى الرؤية.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-d/mars-dust/","c":"experiments","i":"🌍","t":["فضاء","فيزياء","محاكاة"],"l":"معاينة Mars Dust 🔗"},{"n":"Mimo Physics Box","d":"مختبر الفيزياء: ارمِ الكرات داخل صندوق وشاهد التصادمات والارتداد والطاقة تُحسب أمامك في الوقت الحقيقي.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-d/physics-lab/","c":"experiments","i":"🧪","t":["فيزياء","محاكاة","تفاعل"],"l":"معاينة Physics Lab 🔗"},{"n":"Mimo Neural Playground","d":"ملعب الشبكة العصبية: ترسم نقط على اللوحة والتصنيف الصغير بيتدرّب قدامك، وحد الفصل بين الفئتين بيتحرك مع كل جولة تدريب.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-g/neural-play/","c":"experiments","i":"🌐","t":["ذكاء اصطناعي","تجارب"],"l":"معاينة NEURON 🔗"},{"n":"Mimo Packet Trip","d":"رحلة الحزمة: تتبع الطلب من الموبايل للسيرفر قفزة قفزة: زمن كل قفزة، نسبة فقد الحزم، إعادة الإرسال، وإجمالي زمن الاستجابة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-g/packet-route/","c":"experiments","i":"🌆","t":["شبكات","أدوات"],"l":"معاينة HOPTRACE 🔗"},{"n":"Mimo Maze Lab","d":"مختبر المتاهات: تولّد متاهة بأي حجم وتشوف خوارزمية البحث بتلف فيها خطوة بخطوة قبل ما ترسم أقصر طريق للمخرج.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-g/maze-lab/","c":"experiments","i":"🌆","t":["خوارزميات","تجارب"],"l":"معاينة LABYRINTH 🔗"},{"n":"Mimo Gene Expression","d":"مستكشف التعبير الجيني: تختار نسيج من جسمك فيقوم مشغّل الجينات اللي اتشغلت فيه، بأرقام حقيقية من أطلس التعبير، وتشوف الفرق بين الأنسجة على شريط حرارة واحد.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-e/gene-switch/","c":"experiments","i":"🧬","t":["biology","genomics","expression"],"l":"معاينة GENESWITCH 🔗"},{"n":"Mimo Protein Fold","d":"ملعب طي البروتين: اسحب الفقرات بإيدك وشوف سلسلة البروتين بتطوى، والطاقة بتقل كل ما التلامسات الكارهة للماء تقرب. آلة طي صغيرة بتلعبها في المتصفح.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-e/protein-fold/","c":"experiments","i":"🧬","t":["biology","protein","simulation"],"l":"معاينة FOLDLAB 🔗"},{"n":"Mimo Neuron Spike","d":"محاكي سيال العصبون: تطلق سيال عصبي وتشوف قنوات الصوديوم والبوتاسيوم بتفتح واحدة ورا التانية، والجهد الكهربي بيرتفع وينزل زي ما بيحصل في خلاياك بالظبط.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-e/neuron-signal/","c":"experiments","i":"🧠","t":["biology","neuroscience","simulation"],"l":"معاينة SPIKE 🔗"},{"n":"Mimo Outbreak Model","d":"نموذج انتشار الوباء: تحرّك R0 والتطعيم والزمن وتشوف منحنى العدوى بيطلع وينزل، وخريطة نقط بتتحول من حي للعدوى لشفاء، مع رقم صريح للوفيات المتوقعة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-e/pandemic-spread/","c":"experiments","i":"🦠","t":["epidemiology","model","public-health"],"l":"معاينة OUTBREAK 🔗"},{"n":"Mimo Resistance Track","d":"متتبع مقاومة المضادات: تشغّل مستعمرة بكتيريا تحت جرعة مضاد حيوي وتشوف الطفرات المقاومة وهي بتنجو وتتكاثر جيل ورا جيل لحد ما الدوا يبقى مية مية بلا فايدة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-e/antibiotic-resistance/","c":"experiments","i":"🔬","t":["microbiology","evolution","simulation"],"l":"معاينة RESIST 🔗"},{"n":"Mimo Soil Health","d":"لوحة صحة التربة: تحرّك حموضة ونيتروجين ورطوبة التربة وتشوف المحصول المتوقع بيتحرك معاها بالطن للفدان، مع توصية واحدة واضحة باللي ناقص.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-e/soil-health/","c":"experiments","i":"🌱","t":["agriculture","soil","yield"],"l":"معاينة SOILLAB 🔗"},{"n":"Mimo Reef Bleach","d":"محاكي ابيضاض الشعاب: تحرّك حرارة البحر وسيناريو الانبعاثات وتشوف الشعاب بتفقد لونها سنة ورا سنة، ومؤشر التنوع بيرجع لورا معاها.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-e/coral-bleaching/","c":"experiments","i":"🐠","t":["ocean","climate","ecology"],"l":"معاينة REEFWATCH 🔗"},{"n":"Mimo Microbiome Map","d":"خريطة الميكروبيوم: خريطة لأمعائك من المعدة للقولون، فيها أربع عائلات بكتيريا بتتزاحم على المكان، وتغيّر الأكل أو مضاد حيوي بيقلب الميزان في ثانية.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-e/microbiome-map/","c":"experiments","i":"🦠","t":["biology","microbiome","health"],"l":"معاينة GUTMAP 🔗"},{"n":"Mimo Cold Chain","d":"مراقب سلسلة التبريد: تتابع شحنة لقاح من المصنع للقرية، وتشوف كل ساعة عدّت برة المدى المسموح ٢–٨ درجات، وكل اختراق بياخد من فعالية الجرعات.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-e/vaccine-cold-chain/","c":"experiments","i":"🔬","t":["health","logistics","monitoring"],"l":"معاينة COLDLINE 🔗"},{"n":"Mimo Handwriting Reader","d":"محوّل خط اليد لنص: لوحة تكتب عليها بإيدك، والأداة تقرا شكل الخط وترجّعه نص مع نسبة ثقة، وتوريك أهم تلات احتمالات ومعالم الخط اللي بنت عليها القراءة. محاكاة تعليمية مش محرّك تعرف حقيقي.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-i/handwriting-ocr/","c":"experiments","i":"✍️","t":["handwriting","canvas","simulation"],"l":"معاينة MIMOINK 🔗"},{"n":"Mimo Grammar Tree","d":"شجرة الإعراب: تختار تركيب الجملة فالشجرة بترسم نفسها فرع فرع، وكل كلمة بتظهر بموقعها الإعرابي وعلامة إعرابها، وتدوس على أي كلمة تشوف سبب الحكم بالتفصيل.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-i/irab-tree/","c":"experiments","i":"🌳","t":["arabic","grammar","education"],"l":"معاينة MIMOTREE 🔗"},{"n":"Mimo Bridge Load","d":"اختبار تحميل كوبري: تحرّك البحر والحمل وعمق الكمرة وتشوف الكوبري بينحني قدامك، مع ترخيم بالمليمتر ومعامل أمان بيحكم لو التصميم آمن ولا لأ.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-l/bridge-load/","c":"experiments","i":"🌉","t":["structure","bridge","civil-engineering"],"l":"معاينة SPANLOAD 🔗"},{"n":"Mimo Line Balance","d":"موازنة خط إنتاج: ست محطات على خط واحد، تحرّك زمن كل محطة وتشوف الاختناق بيظهر بالأحمر، والمنتجات بتتحرك على الخط بسرعة المحطة الأبطأ، والطاقة الإنتاجية بتتغير معاها.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-l/line-balance/","c":"experiments","i":"⚖️","t":["manufacturing","lean","throughput"],"l":"معاينة TAKTLINE 🔗"},{"n":"Mimo Robot Arm","d":"حركية ذراع روبوت: ذراع بمفصلين: تحرّك الطولين والزوايا وتشوف منطقة الوصول بتكبر وتصغر، ودوس على أي نقطة والذراع يتحرك ناحيتها بحساب عكسي للزوايا.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-l/robot-arm/","c":"experiments","i":"🦾","t":["robotics","kinematics","arm"],"l":"معاينة ARMTWO 🔗"},{"n":"Mimo Desal Plant","d":"محطة تحلية: تظبط ملوحة البحر وقدرة المحطة ونسبة الاستخلاص، وتشوف الطاقة والتكلفة والرجيع بيتحركوا قدامك قبل ما تفتح المحطة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-h/desal-plant/","c":"experiments","i":"💧","t":["desalination","water","energy"],"l":"معاينة DESAL 🔗"},{"n":"Mimo Aquifer Drop","d":"خريطة استنزاف المياه الجوفية: تحرّك السنين ومعدل الضخ وتشوف منسوب المياه بينزل في المقطع، والأرض بتهبط معاه، والآبار بتجف واحدة ورا التانية.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-h/aquifer-drain/","c":"experiments","i":"🚰","t":["groundwater","aquifer","subsidence"],"l":"معاينة AQUIFER 🔗"},{"n":"Mimo Delta Flood","d":"مخاطر الغرق في قرية دلتا: حرّك منسوب البحر والعاصفة والهبوط، وتشوف البيوت اللي بتغرق في القرية واحدة ورا التانية، وعدد الناس والأرض اللي بتضيع.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-h/delta-flood/","c":"experiments","i":"🌊","t":["sea-level","delta","flood"],"l":"معاينة DELTARISK 🔗"},{"n":"Mimo Crop Rotation","d":"مخطط الدورة الزراعية: تركّب دورة أربع مواسم بمحاصيل مختلفة وتشوف النيتروجين والآفات والمحصول بيتحركوا سنة ورا سنة قبل ما تزرع.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-h/rotation-plan/","c":"experiments","i":"🌾","t":["crops","rotation","soil"],"l":"معاينة ROTATE 🔗"},{"n":"Mimo Food Journey","d":"رحلة الغذاء من الأرض للرف: حرّك نسبة الفقد في كل مرحلة من الحصاد للرف، وتشوف كام فعلاً بيوصل للأكل، وكام فلوس ومياه بيروحوا في الطريق.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-h/food-loss/","c":"experiments","i":"🗑️","t":["food-loss","supply-chain","waste"],"l":"معاينة FARMLOSS 🔗"},{"n":"Mimo Cold Storage","d":"حاسبة طاقة التخزين البارد: حدّد حجم غرفة التبريد والعزل والحرارة برة وعدد مرات فتح الباب، وتشوف كام كيلوواط ساعة في اليوم والفاتورة الشهرية.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-h/cold-store/","c":"experiments","i":"❄️","t":["cold-chain","energy","food"],"l":"معاينة COLDSTORE 🔗"},{"n":"Mimo School Air","d":"توقع جودة الهواء لمدرسة: تحرّك سرعة الريح وكثافة المرور والموسم، وتشوف منحنى الجسيمات لـ٢٤ ساعة وحكم واضح: فسحة ولا مفيش فسحة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-h/school-air/","c":"experiments","i":"🏫","t":["air-quality","pm25","school"],"l":"معاينة AIRWATCH 🔗"},{"n":"Mimo Street Trees","d":"مخطط أشجار الشارع ضد الحرارة: زوّد الأشجار وحرّك نصف قطر ظلها وشوف الأسفلت بينزل كام درجة، والتغطية بتوصل لكام في المية من الشارع.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-h/street-trees/","c":"experiments","i":"🌲","t":["trees","heat","street"],"l":"معاينة TREECOOL 🔗"},{"n":"Mimo Orbital Workshop","d":"حاكي مدار كوكب وشوف زمن دورانه وسرعته حول النجم.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb01/mimo-heavy-601/","c":"experiments","i":"🪐","t":["فضاء","مدارات","محاكاة"],"l":"معاينة ORBITAL WORKSHOP 🔗"},{"n":"Mimo Pixel Forge","d":"صمّم بلاطة فن بكسل بنمط وألوان تقدر تعيد توليدها.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb01/mimo-heavy-602/","c":"creative","i":"🎨","t":["بكسل","رسم","ألوان"],"l":"معاينة PIXEL FORGE 🔗"},{"n":"Mimo Beat Kitchen","d":"كوّن إيقاعك واضبط السرعة وعدد النقرات والتأرجح.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb01/mimo-heavy-603/","c":"creative","i":"🥁","t":["إيقاع","موسيقى","صوت"],"l":"معاينة BEAT KITCHEN 🔗"},{"n":"Mimo Circuit Garden","d":"جرّب دائرة مقاومات وشوف التيار والقدرة حسب قانون أوم.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb01/mimo-heavy-604/","c":"experiments","i":"🔌","t":["كهرباء","دوائر","فيزياء"],"l":"معاينة CIRCUIT GARDEN 🔗"},{"n":"Mimo Type Foundry","d":"جرّب شكل النص وحجمه والمسافات بين الحروف.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb01/mimo-heavy-605/","c":"creative","i":"🔤","t":["خطوط","كتابة","تصميم"],"l":"معاينة TYPE FOUNDRY 🔗"},{"n":"Mimo Data Loom","d":"حوّل مجموعة أرقام صغيرة لمخطط وشوف المتوسط والمدى.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb01/mimo-heavy-606/","c":"tools","i":"📊","t":["بيانات","مخططات","تحليل"],"l":"معاينة DATA LOOM 🔗"},{"n":"Mimo Story Cartographer","d":"ابني بذرة حكاية بفكرة ومكان وشيء غامض يحرّك الأحداث.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb01/mimo-heavy-607/","c":"creative","i":"🗺️","t":["حكايات","كتابة","أفكار"],"l":"معاينة STORY CARTOGRAPHER 🔗"},{"n":"Mimo Time Atlas","d":"قسّم وقتك لمراحل واضحة واعرف توقيت كل مرحلة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb01/mimo-heavy-608/","c":"tools","i":"⏱️","t":["وقت","تخطيط","مراحل"],"l":"معاينة TIME ATLAS 🔗"},{"n":"Mimo Habit Garden","d":"سجّل تقدم عادة يومية وخلي بياناتك محفوظة على جهازك.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb01/mimo-heavy-609/","c":"apps","i":"🌱","t":["عادات","تقدم","يومي"],"l":"معاينة HABIT GARDEN 🔗"},{"n":"Mimo Cipher Lab","d":"شفّر أو فك رسالة بإزاحة قيصر مع الحفاظ على الرموز.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb01/mimo-heavy-610/","c":"experiments","i":"🔐","t":["تشفير","رسائل","حروف"],"l":"معاينة CIPHER LAB 🔗"},{"n":"Mimo Color Signal","d":"كوّن تناغم ألوان واختبر وضوح النص على الخلفية.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb01/mimo-heavy-611/","c":"creative","i":"🎛️","t":["ألوان","تباين","تصميم"],"l":"معاينة COLOR SIGNAL 🔗"},{"n":"Mimo Recipe Engine","d":"كبّر أو صغّر مقادير الوصفة حسب عدد الحصص.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb01/mimo-heavy-612/","c":"tools","i":"🍲","t":["وصفات","مقادير","طبخ"],"l":"معاينة RECIPE ENGINE 🔗"},{"n":"Mimo Focus Deck","d":"رتّب فترات التركيز والراحة واحسب وقت خطتك بالكامل.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb01/mimo-heavy-613/","c":"apps","i":"🎯","t":["تركيز","وقت","إنجاز"],"l":"معاينة FOCUS DECK 🔗"},{"n":"Mimo Terrain Composer","d":"ولّد خريطة تضاريس من بذرة وتدرّج في خشونة الأرض.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb01/mimo-heavy-614/","c":"creative","i":"🏞️","t":["تضاريس","خرائط","توليد"],"l":"معاينة TERRAIN COMPOSER 🔗"},{"n":"Mimo Logic Room","d":"قارن بوابات منطقية وشوف جدول الحقيقة لكل المدخلات.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb01/mimo-heavy-615/","c":"experiments","i":"🧠","t":["منطق","بوابات","تعليم"],"l":"معاينة LOGIC ROOM 🔗"},{"n":"Mimo Star Journal","d":"سجّل رصدك للنجوم واحفظ الملاحظات على جهازك.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb01/mimo-heavy-616/","c":"apps","i":"🌟","t":["نجوم","رصد","فضاء"],"l":"معاينة STAR JOURNAL 🔗"},{"n":"Mimo Flight Desk","d":"قدّر وقت الرحلة واستهلاك الوقود والانبعاثات بشكل تقريبي.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb01/mimo-heavy-617/","c":"tools","i":"✈️","t":["رحلات","مسافة","تقدير"],"l":"معاينة FLIGHT DESK 🔗"},{"n":"Mimo Memory Museum","d":"جهّز أسئلة مراجعة لموضوعك وقِس ثقتك في تذكّره.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb01/mimo-heavy-618/","c":"apps","i":"🗂️","t":["ذاكرة","مراجعة","تعلم"],"l":"معاينة MEMORY MUSEUM 🔗"},{"n":"Mimo Motion Studio","d":"غيّر القوة والكتلة وشوف التسارع والطاقة الحركية.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb01/mimo-heavy-619/","c":"experiments","i":"⚙️","t":["حركة","قوة","فيزياء"],"l":"معاينة MOTION STUDIO 🔗"},{"n":"Mimo Signal Scope","d":"شوف شكل الموجة واحسب ترددها وفترتها وسعتها.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb01/mimo-heavy-620/","c":"experiments","i":"〰️","t":["موجات","تردد","صوت"],"l":"معاينة SIGNAL SCOPE 🔗"},{"n":"Mimo Card Table","d":"اسحب بطاقات أسئلة ملهمة عشان تفتح زاوية تفكير جديدة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb01/mimo-heavy-621/","c":"games","i":"🃏","t":["بطاقات","أفكار","اختيار"],"l":"معاينة CARD TABLE 🔗"},{"n":"Mimo Reading Track","d":"خطط لقراءة كتابك واحسب الأيام الباقية حسب سرعتك.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb01/mimo-heavy-622/","c":"apps","i":"📚","t":["قراءة","كتب","تقدم"],"l":"معاينة READING TRACK 🔗"},{"n":"Mimo Garden Planner","d":"قدّر كمية المية الأسبوعية ووزعها على مواعيد الري.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb01/mimo-heavy-623/","c":"tools","i":"🪴","t":["حديقة","ري","مياه"],"l":"معاينة GARDEN PLANNER 🔗"},{"n":"Mimo Water Budget","d":"قدّر استهلاك البيت للمياه وقارنه بخطة الاستخدام.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb01/mimo-heavy-624/","c":"tools","i":"💧","t":["مياه","منزل","استهلاك"],"l":"معاينة WATER BUDGET 🔗"},{"n":"Mimo Geometry Desk","d":"احسب مساحة الشكل ومحيطه من أبعاده الأساسية.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb01/mimo-heavy-625/","c":"experiments","i":"📐","t":["هندسة","مساحة","أشكال"],"l":"معاينة GEOMETRY DESK 🔗"},{"n":"Mimo Panelorama","d":"كوّن شريط كوميكس بإيقاع اللوحات وتتابع الكلام ومسار قراءة واضح.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc04/mimo-heavy-876/","c":"creative","i":"💬","t":["كوميكس","لوحات","قصص"],"l":"معاينة PANELORAMA 🔗"},{"n":"Mimo Sleeve Signal","d":"صمّم غلاف موسيقى بطبقات هندسية وعلامة متحركة في المنتصف.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc04/mimo-heavy-877/","c":"creative","i":"💿","t":["غلاف","موسيقى","تصميم"],"l":"معاينة SLEEVE SIGNAL 🔗"},{"n":"Mimo Logo Motion Lab","d":"كوّن شعار متحرك من أشكال وتوقيتات ومراحل ظهور مختلفة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc04/mimo-heavy-878/","c":"creative","i":"🔴","t":["شعار","حركة","تصميم"],"l":"معاينة LOGO MOTION LAB 🔗"},{"n":"Mimo Gradient Forge","d":"اخلط طبقات وألوان مختلفة وشوف تأثير التدرج على المساحة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc04/mimo-heavy-879/","c":"creative","i":"🌈","t":["ألوان","تدرج","تصميم"],"l":"معاينة GRADIENT FORGE 🔗"},{"n":"Mimo Riso Pattern Press","d":"رتّب طبقات الحبر فوق بعض واطبع نقش متكرر بألوان جريئة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc04/mimo-heavy-880/","c":"creative","i":"🖨️","t":["طباعة","نقوش","حبر"],"l":"معاينة RISO PATTERN PRESS 🔗"},{"n":"Mimo Podcast Console","d":"رتّب المقاطع على مسارات صوتية وشغّل مراجعة لتتابعها.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc04/mimo-heavy-881/","c":"tools","i":"🎙️","t":["بودكاست","صوت","مونتاج"],"l":"معاينة PODCAST CONSOLE 🔗"},{"n":"Mimo Voice Booth","d":"شكّل مستوى الصوت للكلام وراقب الإشارة وهي بتتغير مع الوقت.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc04/mimo-heavy-882/","c":"tools","i":"🎤","t":["صوت","تسجيل","موجة"],"l":"معاينة VOICE BOOTH 🔗"},{"n":"Mimo Soundscape Painter","d":"وزّع مصادر الصوت في مساحة واسمع المشهد الصوتي بشكل مباشر.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc04/mimo-heavy-883/","c":"creative","i":"🎧","t":["صوت","مساحة","موسيقى"],"l":"معاينة SOUNDSCAPE PAINTER 🔗"},{"n":"Mimo Scene Rail","d":"رتّب لحظات القصة في مشاهد وغيّر ترتيب القطع السينمائي.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc04/mimo-heavy-884/","c":"creative","i":"🎬","t":["مشاهد","فيلم","مونتاج"],"l":"معاينة SCENE RAIL 🔗"},{"n":"Mimo Frame Bloom","d":"كوّن إطارات متتابعة وشغّلها كحلقة حركة قصيرة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc04/mimo-heavy-885/","c":"creative","i":"🌀","t":["أنيميشن","إطارات","حركة"],"l":"معاينة FRAME BLOOM 🔗"},{"n":"Mimo Kinetic Letterpress","d":"رتّب حروف متحركة على بوستر وشغّل توقيت حركتها.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc04/mimo-heavy-886/","c":"creative","i":"🔤","t":["حروف","بوستر","حركة"],"l":"معاينة KINETIC LETTERPRESS 🔗"},{"n":"Mimo Roomlight Composer","d":"حط مصادر إضاءة في الغرفة وشوف درجات اللون وهي بتتداخل.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc04/mimo-heavy-887/","c":"creative","i":"💡","t":["إضاءة","غرفة","ألوان"],"l":"معاينة ROOMLIGHT COMPOSER 🔗"},{"n":"Mimo Tile Interior Lab","d":"رتّب البلاط على مخطط الغرفة واختبر نقشة متكررة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc04/mimo-heavy-888/","c":"creative","i":"🔶","t":["بلاط","ديكور","نقوش"],"l":"معاينة TILE INTERIOR LAB 🔗"},{"n":"Mimo Gallery Wall Planner","d":"رتّب اللوحات على الحائط واضبط المسافات بينها.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc04/mimo-heavy-889/","c":"tools","i":"🖼️","t":["معرض","لوحات","ترتيب"],"l":"معاينة GALLERY WALL PLANNER 🔗"},{"n":"Mimo Coverflow Studio","d":"رتّب المقاطع في تسلسل إصدار موسيقي وشوف انتقالها من الغلاف للتراك.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc04/mimo-heavy-890/","c":"creative","i":"🎵","t":["ألبوم","موسيقى","ترتيب"],"l":"معاينة COVERFLOW STUDIO 🔗"},{"n":"Mimo Jacket Draft","d":"صمّم غلاف كتاب مع كعب وعنوان ورسمة بتلف حوالين الغلاف.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc04/mimo-heavy-891/","c":"creative","i":"📕","t":["كتاب","غلاف","نشر"],"l":"معاينة JACKET DRAFT 🔗"},{"n":"Mimo Poster Grid Lab","d":"حط عناصر التصميم على شبكة وحدات واضبط توازن التكوين.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc04/mimo-heavy-892/","c":"creative","i":"🧩","t":["بوستر","شبكة","تصميم"],"l":"معاينة POSTER GRID LAB 🔗"},{"n":"Mimo Cinemagraph Bench","d":"حدد منطقة حركة وشوف صورة ثابتة فيها شريط واحد بيتحرك.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc04/mimo-heavy-893/","c":"creative","i":"🎞️","t":["صورة","حركة","فيديو"],"l":"معاينة CINEMAGRAPH BENCH 🔗"},{"n":"Mimo Texture Synth","d":"كوّن طبقات نسيج رقمية وغيّر شكل سطح الخامة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc04/mimo-heavy-894/","c":"creative","i":"🪨","t":["خامات","نسيج","فن"],"l":"معاينة TEXTURE SYNTH 🔗"},{"n":"Mimo Shader Garden","d":"كوّن مجال ألوان متحرك من موجات وطبقات متدرجة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc04/mimo-heavy-895/","c":"creative","i":"🌺","t":["ألوان","موجات","فن توليدي"],"l":"معاينة SHADER GARDEN 🔗"},{"n":"Mimo Puppet Rig Studio","d":"حط مفاصل الدمية ووصل هيكلها واختبر دورة حركة قصيرة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc04/mimo-heavy-896/","c":"creative","i":"🪆","t":["دمى","تحريك","مفاصل"],"l":"معاينة PUPPET RIG STUDIO 🔗"},{"n":"Mimo Vector Glyph Workshop","d":"ابني أيقونة من نقاط تحكم وشوف مسارات الشكل.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc04/mimo-heavy-897/","c":"tools","i":"✒️","t":["أيقونات","متجهات","تصميم"],"l":"معاينة VECTOR GLYPH WORKSHOP 🔗"},{"n":"Mimo Wireframe Orchard","d":"رتّب شاشات الواجهة ووصل مسارات التنقل بينها.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc04/mimo-heavy-898/","c":"tools","i":"📱","t":["واجهات","تطبيقات","تدفق"],"l":"معاينة WIREFRAME ORCHARD 🔗"},{"n":"Mimo Package Shape Lab","d":"كوّن شبكة طي العبوة وشوف أوجهها الأمامية والجانبية والعلوية.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc04/mimo-heavy-899/","c":"creative","i":"📦","t":["عبوات","تغليف","تصميم"],"l":"معاينة PACKAGE SHAPE LAB 🔗"},{"n":"Mimo Color Grade Bench","d":"وازن ألوان الظلال والدرجات المتوسطة والإضاءة في مشهد سينمائي.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc04/mimo-heavy-900/","c":"tools","i":"🎨","t":["ألوان","سينما","تدرج"],"l":"معاينة COLOR GRADE BENCH 🔗"},{"n":"Mimo Canopy Climber","d":"كوّن طريق فوق الشجر وانط بين منصات آمنة واختار القفزة الجاية.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc05/mimo-heavy-901/","c":"games","i":"🌳","t":["قفز","منصات","لعبة"],"l":"معاينة CANOPY CLIMBER 🔗"},{"n":"Mimo Tidal Runner","d":"تفادى التيارات المتغيرة في سباق تحت الميه وخلي الغطاس على المسار.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc05/mimo-heavy-902/","c":"games","i":"🌊","t":["سباق","تيارات","غوص"],"l":"معاينة TIDAL RUNNER 🔗"},{"n":"Mimo Echo Vault","d":"ابعت نبضات صوت في التوقيت الصح واكشف نمط الغرفة وافتح الخزنة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc05/mimo-heavy-903/","c":"games","i":"🔐","t":["صدى","لغز","صوت"],"l":"معاينة ECHO VAULT 🔗"},{"n":"Mimo Orbital Salvage","d":"وجّه مركبة الإنقاذ بين الحطام واجمع الشحنات المضيئة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc05/mimo-heavy-904/","c":"games","i":"🧲","t":["فضاء","إنقاذ","قيادة"],"l":"معاينة ORBITAL SALVAGE 🔗"},{"n":"Mimo Drift Circuit","d":"كوّن مضمار ووجّه العربية حوالين المنحنيات من غير ما تفقد سرعتها.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc05/mimo-heavy-905/","c":"games","i":"🏎️","t":["سباق","مضمار","انجراف"],"l":"معاينة DRIFT CIRCUIT 🔗"},{"n":"Mimo Beacon Keeper","d":"لفّ مرايا المنارة عشان تعدّي الشعاع من البوابات للنقطة البعيدة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc05/mimo-heavy-906/","c":"games","i":"🔦","t":["منارة","شعاع","ألغاز"],"l":"معاينة BEACON KEEPER 🔗"},{"n":"Mimo Lantern Labyrinth","d":"استكشف متاهة بتتغير بعلامات الفانوس وحدد طريق الرجوع للمخرج.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc05/mimo-heavy-907/","c":"games","i":"🏮","t":["متاهة","استكشاف","فانوس"],"l":"معاينة LANTERN LABYRINTH 🔗"},{"n":"Mimo Crate Relay","d":"حرّك الصناديق جوه المخزن وحط كل صندوق على علامة الهدف.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc05/mimo-heavy-908/","c":"games","i":"📦","t":["صناديق","ألغاز","مخزن"],"l":"معاينة CRATE RELAY 🔗"},{"n":"Mimo Starship Duel","d":"حدد مكان المركبة في القطاع واطلق هجمة بتوقيت مناسب على الأسطول.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc05/mimo-heavy-909/","c":"games","i":"🚀","t":["مركبات","فضاء","مبارزة"],"l":"معاينة STARSHIP DUEL 🔗"},{"n":"Mimo Goalkeeper Grid","d":"اقرأ نمط ضربة الجزاء وحرّك الحارس للمنطقة اللي هيصد فيها الكرة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc05/mimo-heavy-910/","c":"games","i":"🥅","t":["كرة","حارس","رياضة"],"l":"معاينة GOALKEEPER GRID 🔗"},{"n":"Mimo Glacier Rescue","d":"خطط طريق إنقاذ فوق كتل جليد بتتحرك لحد الإشارة البعيدة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc05/mimo-heavy-911/","c":"games","i":"🧊","t":["إنقاذ","جليد","مسارات"],"l":"معاينة GLACIER RESCUE 🔗"},{"n":"Mimo Word Forge","d":"ركّب حروف في كلمات جديدة وكمّل سلاسل صحيحة على اللوحة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc05/mimo-heavy-912/","c":"games","i":"🔠","t":["كلمات","حروف","ألغاز"],"l":"معاينة WORD FORGE 🔗"},{"n":"Mimo Rune Match","d":"بدّل أماكن الرموز عشان تعمل خطوط متشابهة وتبدأ سلسلة مطابقة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc05/mimo-heavy-913/","c":"games","i":"🔮","t":["مطابقة","رموز","ألغاز"],"l":"معاينة RUNE MATCH 🔗"},{"n":"Mimo Tower Orchard","d":"ازرع أبراج دفاعية على مسار البستان قبل ما تبدأ الموجة الجاية.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc05/mimo-heavy-914/","c":"games","i":"🏰","t":["أبراج","دفاع","موجات"],"l":"معاينة TOWER ORCHARD 🔗"},{"n":"Mimo Balloon Courier","d":"وجّه البالون بين مسارات الهوا المتحركة عشان تسلّم الطرد.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc05/mimo-heavy-915/","c":"games","i":"🎈","t":["بالون","توصيل","طيران"],"l":"معاينة BALLOON COURIER 🔗"},{"n":"Mimo Rogue Cartographer","d":"اكشف خريطة مخفية مربع بمربع واختار طريق آمن وسط الأطلال.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc05/mimo-heavy-916/","c":"games","i":"🗺️","t":["خريطة","مغامرة","استكشاف"],"l":"معاينة ROGUE CARTOGRAPHER 🔗"},{"n":"Mimo Time Loop Detective","d":"قارن أدلة من خطوط زمن بتتكرر واكتشف الحدث اللي بيتغير.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc05/mimo-heavy-917/","c":"games","i":"🕵️","t":["زمن","تحقيق","أدلة"],"l":"معاينة TIME LOOP DETECTIVE 🔗"},{"n":"Mimo Bridge Builder Dash","d":"وصل جسر سريع فوق الفجوة واختبر إذا العداء هيقدر يعدّي.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc05/mimo-heavy-918/","c":"games","i":"🌉","t":["جسر","بناء","لعبة"],"l":"معاينة BRIDGE BUILDER DASH 🔗"},{"n":"Mimo Mechanic Garage","d":"افحص عربية بايظة ووصل قطعها وشغّل اختبار سريع للإصلاح.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc05/mimo-heavy-919/","c":"games","i":"🛠️","t":["ميكانيكا","عربية","إصلاح"],"l":"معاينة MECHANIC GARAGE 🔗"},{"n":"Mimo Ancient Codebreaker","d":"رتّب رموز التشفير وجرّب مفتاحك على رسالة مشفّرة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc05/mimo-heavy-920/","c":"games","i":"🔑","t":["تشفير","رموز","لغز"],"l":"معاينة ANCIENT CODEBREAKER 🔗"},{"n":"Mimo Orbital Switch","d":"بدّل بوابات المدار بالترتيب ووجّه الإشارة بين الأقمار المتحركة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc05/mimo-heavy-921/","c":"games","i":"🪐","t":["مدار","إشارات","ألغاز"],"l":"معاينة ORBITAL SWITCH 🔗"},{"n":"Mimo Puzzle Painter","d":"علّم خلايا شبكة المنطق واكشف الصورة المخبأة خطوة بخطوة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc05/mimo-heavy-922/","c":"games","i":"🧩","t":["منطق","شبكة","صورة"],"l":"معاينة PUZZLE PAINTER 🔗"},{"n":"Mimo Shadow Courier","d":"تحرك بين مناطق الظل وسلّم الطرد قبل رجوع دورية الضوء.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc05/mimo-heavy-923/","c":"games","i":"🌒","t":["تسلل","ظلال","توقيت"],"l":"معاينة SHADOW COURIER 🔗"},{"n":"Mimo Tumble Tower","d":"رصّ الأشكال المتحركة في برج ثابت وخليه واقف بعد كل قطعة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc05/mimo-heavy-924/","c":"games","i":"🗼","t":["تركيب","توازن","أشكال"],"l":"معاينة TUMBLE TOWER 🔗"},{"n":"Mimo Museum Heist Lab","d":"خطط طريق هادي حوالين الحساسات ووصل القطعة الأثرية للمخرج.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc05/mimo-heavy-925/","c":"games","i":"🏛️","t":["تسلل","متحف","مسار"],"l":"معاينة MUSEUM HEIST LAB 🔗"},{"n":"Mimo Coral Cartographer","d":"حط مستعمرات مرجان وراقب الشعاب وهي بتتغيّر مع الضوء والتيار.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc01/mimo-heavy-801/","c":"experiments","i":"🪸","t":["مرجان","بيئة بحرية","محاكاة"],"l":"معاينة CORAL CARTOGRAPHER 🔗"},{"n":"Mimo Orbit Foundry","d":"ضيف كواكب وعدّل الجاذبية وشغّل حركة النظام الشمسي.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc01/mimo-heavy-802/","c":"experiments","i":"🪐","t":["فضاء","مدارات","فيزياء"],"l":"معاينة ORBIT FOUNDRY 🔗"},{"n":"Mimo Flowfield Atelier","d":"حط نقاط قوة وشوف الجسيمات وهي بترسم مسارات حرة على اللوحة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc01/mimo-heavy-803/","c":"creative","i":"🌊","t":["فن توليدي","جسيمات","رسم"],"l":"معاينة FLOWFIELD ATELIER 🔗"},{"n":"Mimo Maze Architect","d":"ولّد متاهة جديدة وعلّم نقط البداية والنهاية ودوّر على طريق الحل.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc01/mimo-heavy-804/","c":"games","i":"🧩","t":["متاهة","ألغاز","مسارات"],"l":"معاينة MAZE ARCHITECT 🔗"},{"n":"Mimo Pocket Terrarium","d":"رتّب نباتاتك وقدّم المواسم وشوف البيئة الصغيرة وهي بتنمو.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc01/mimo-heavy-805/","c":"apps","i":"🌱","t":["حديقة","نباتات","بيئة"],"l":"معاينة POCKET TERRARIUM 🔗"},{"n":"Mimo Tessera Tile Lab","d":"لفّ البلاطات وغيّر ألوانها عشان تعمل نقشة هندسية متكررة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc01/mimo-heavy-806/","c":"creative","i":"🔷","t":["نقوش","تصميم","بلاطات"],"l":"معاينة TESSERA TILE LAB 🔗"},{"n":"Mimo Pulse Grid","d":"كوّن إيقاع من 16 خطوة واسمعه بمركّب صوتي مباشر.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc01/mimo-heavy-807/","c":"creative","i":"🥁","t":["موسيقى","إيقاع","صوت"],"l":"معاينة PULSE GRID 🔗"},{"n":"Mimo Terrain Sculptor","d":"ارفع التلال وشكّل الأحواض وبعدين شغّل محاكاة التعرية.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc01/mimo-heavy-808/","c":"experiments","i":"⛰️","t":["تضاريس","نحت","محاكاة"],"l":"معاينة TERRAIN SCULPTOR 🔗"},{"n":"Mimo Star Threader","d":"حط نجوم على الخريطة ووصلها عشان تكوّن كوكبة جديدة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc01/mimo-heavy-809/","c":"creative","i":"✨","t":["نجوم","كوكبات","رسم"],"l":"معاينة STAR THREADER 🔗"},{"n":"Mimo Pendulum Bench","d":"غيّر طول البندول وزاوية البداية وشوفه بيتأرجح قدامك.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc01/mimo-heavy-810/","c":"experiments","i":"⚖️","t":["بندول","فيزياء","حركة"],"l":"معاينة PENDULUM BENCH 🔗"},{"n":"Mimo Spectrum Mixer","d":"امزج 3 موجات صوتية وراقب شكلها وإنت بتغيّر تردد كل واحدة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc01/mimo-heavy-811/","c":"creative","i":"🎚️","t":["صوت","موجات","تردد"],"l":"معاينة SPECTRUM MIXER 🔗"},{"n":"Mimo Wayfinder Atlas","d":"ضيف أماكن وارسم طرق بينها وقارن طول كل مسار.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc01/mimo-heavy-812/","c":"tools","i":"🗺️","t":["خرائط","تخطيط","مسارات"],"l":"معاينة WAYFINDER ATLAS 🔗"},{"n":"Mimo Conductive Circuit Garden","d":"ركّب مسارات ومفاتيح ووصل مصدر الكهرباء بالمصابيح.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc01/mimo-heavy-813/","c":"games","i":"🔌","t":["دوائر","منطق","كهرباء"],"l":"معاينة CONDUCTIVE CIRCUIT GARDEN 🔗"},{"n":"Mimo Tiny Biome","d":"ابدأ بيئة مصغّرة وغيّر الموسم عشان تتابع تغيّر الكائنات.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc01/mimo-heavy-814/","c":"experiments","i":"🦠","t":["بيئة","كائنات","محاكاة"],"l":"معاينة TINY BIOME 🔗"},{"n":"Mimo Mosaic Memory","d":"لوّن مربعات الفسيفساء واعكسها عشان تعمل تصميم متوازن.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc01/mimo-heavy-815/","c":"creative","i":"🎨","t":["فسيفساء","بكسل","رسم"],"l":"معاينة MOSAIC MEMORY 🔗"},{"n":"Mimo Wind Atlas","d":"حط مراكز ضغط على الخريطة وشوف مسارات الرياح وهي بتتحرك.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc01/mimo-heavy-816/","c":"experiments","i":"💨","t":["طقس","رياح","خريطة"],"l":"معاينة WIND ATLAS 🔗"},{"n":"Mimo Night Bloom","d":"اطلق انفجارات جسيمات ملونة في السما واعمل عرضك الختامي.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc01/mimo-heavy-817/","c":"creative","i":"🎆","t":["ألعاب نارية","جسيمات","فن"],"l":"معاينة NIGHT BLOOM 🔗"},{"n":"Mimo Polyomino Works","d":"لفّ القطع وحطها على اللوحة عشان تكمل صفوف وتجمع نقاط.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc01/mimo-heavy-818/","c":"games","i":"🧱","t":["قطع","ألغاز","لوحة"],"l":"معاينة POLYOMINO WORKS 🔗"},{"n":"Mimo Kinetic Letter Foundry","d":"صمّم بوستر متحرك وعدّل العنوان والمسافات والزاوية واللون.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc01/mimo-heavy-819/","c":"creative","i":"🔠","t":["خطوط","بوستر","تصميم"],"l":"معاينة KINETIC LETTER FOUNDRY 🔗"},{"n":"Mimo Molecule Builder","d":"ضيف ذرات ووصل القريبة منها عشان تبني تركيب جزيئي.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc01/mimo-heavy-820/","c":"experiments","i":"🧬","t":["جزيئات","ذرات","علوم"],"l":"معاينة MOLECULE BUILDER 🔗"},{"n":"Mimo Cellular Loom","d":"ابدأ نمط خلايا وشغّل أجيال متتابعة من المحاكاة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc01/mimo-heavy-821/","c":"experiments","i":"🧫","t":["خلايا","أنماط","علوم"],"l":"معاينة CELLULAR LOOM 🔗"},{"n":"Mimo Sun Tracker","d":"وزّع ألواح الطاقة وغيّر اتجاهها مع حركة الشمس.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc01/mimo-heavy-822/","c":"experiments","i":"☀️","t":["شمس","طاقة","ألواح"],"l":"معاينة SUN TRACKER 🔗"},{"n":"Mimo Deep Ping","d":"ابعت نبضات سونار واقرأ صداها عشان تحدد الأجسام المخفية.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc01/mimo-heavy-823/","c":"games","i":"📡","t":["سونار","رادار","لعبة"],"l":"معاينة DEEP PING 🔗"},{"n":"Mimo Mirror Bloom","d":"ارسم على لوحة بتكرر كل حركة بشكل متماثل حول المركز.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc01/mimo-heavy-824/","c":"creative","i":"🌼","t":["مرايا","ماندالا","رسم"],"l":"معاينة MIRROR BLOOM 🔗"},{"n":"Mimo Grid Tactician","d":"حرّك القطع بين المربعات وسجّل النقلات في لغز تكتيكي صغير.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc01/mimo-heavy-825/","c":"games","i":"♟️","t":["تكتيك","قطع","لعبة"],"l":"معاينة GRID TACTICIAN 🔗"},{"n":"Mimo Metro Mesh","d":"خطّط شبكة مترو بين الأحياء وشوف ربط المحطات بعد ما ترسم المسار.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc02/mimo-heavy-826/","c":"apps","i":"🚇","t":["مترو","محطات","تخطيط"],"l":"معاينة METRO MESH 🔗"},{"n":"Mimo Traffic Flow Lab","d":"ضيف تقاطعات وشغّل تدفق العربيات بين الشوارع.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc02/mimo-heavy-827/","c":"experiments","i":"🚦","t":["مرور","شوارع","محاكاة"],"l":"معاينة TRAFFIC FLOW LAB 🔗"},{"n":"Mimo Aquifer Watch","d":"حط آبار على خريطة القطاع وتابع مستوى المياه مع تغيّر السحب.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc02/mimo-heavy-828/","c":"experiments","i":"💧","t":["مياه جوفية","آبار","بيئة"],"l":"معاينة AQUIFER WATCH 🔗"},{"n":"Mimo Floodline Studio","d":"حدّد المناطق المعرضة وجرّب تأثير ارتفاع منسوب المياه عليها.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc02/mimo-heavy-829/","c":"experiments","i":"🌧️","t":["فيضان","مناخ","خريطة"],"l":"معاينة FLOODLINE STUDIO 🔗"},{"n":"Mimo Solar Farm Designer","d":"رتّب صفوف الألواح وقارن تعرضها للشمس خلال اليوم.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc02/mimo-heavy-830/","c":"apps","i":"🔆","t":["طاقة شمسية","ألواح","تصميم"],"l":"معاينة SOLAR FARM DESIGNER 🔗"},{"n":"Mimo Room Tone Planner","d":"وزّع السماعات وشوف انتشار الصوت ونقطة الاستماع الأنسب.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc02/mimo-heavy-831/","c":"tools","i":"🔊","t":["صوت","سماعات","غرف"],"l":"معاينة ROOM TONE PLANNER 🔗"},{"n":"Mimo Orbital Transfer Window","d":"جهّز منصة الإطلاق وتابع مسار الصاروخ لحد نافذة الدخول للمدار.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc02/mimo-heavy-832/","c":"experiments","i":"🚀","t":["فضاء","صواريخ","مدار"],"l":"معاينة ORBITAL TRANSFER WINDOW 🔗"},{"n":"Mimo Robo Assembly Bench","d":"ركّب وحدات الروبوت واختبر توازنه قبل ما تطوّره.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc02/mimo-heavy-833/","c":"experiments","i":"🤖","t":["روبوت","تركيب","هندسة"],"l":"معاينة ROBO ASSEMBLY BENCH 🔗"},{"n":"Mimo Firebreak Command","d":"ارسم حواجز النار في الغابة واختبر تأثيرها على انتشار الحريق.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc02/mimo-heavy-834/","c":"experiments","i":"🔥","t":["حرائق","غابات","سلامة"],"l":"معاينة FIREBREAK COMMAND 🔗"},{"n":"Mimo Bridge Load Studio","d":"ضيف دعامات للجسر واختبر قدرة سطحه على تحمل الأحمال.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc02/mimo-heavy-835/","c":"experiments","i":"🌉","t":["جسور","هندسة","أحمال"],"l":"معاينة BRIDGE LOAD STUDIO 🔗"},{"n":"Mimo Crop Rotation Desk","d":"قسّم الحقول وبدّل المحاصيل عشان تتابع صحة التربة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc02/mimo-heavy-836/","c":"apps","i":"🌾","t":["زراعة","محاصيل","تربة"],"l":"معاينة CROP ROTATION DESK 🔗"},{"n":"Mimo Battery Cycle Lab","d":"شغّل دورات شحن وتفريغ وتابع الحرارة والسعة المتوقعة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc02/mimo-heavy-837/","c":"experiments","i":"🔋","t":["بطارية","شحن","طاقة"],"l":"معاينة BATTERY CYCLE LAB 🔗"},{"n":"Mimo Satellite Pathfinder","d":"حط قمرك الصناعي في المدار وقارن مساره بهدف المهمة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc02/mimo-heavy-838/","c":"experiments","i":"🛰️","t":["قمر صناعي","مدار","فضاء"],"l":"معاينة SATELLITE PATHFINDER 🔗"},{"n":"Mimo Stormfront Tracker","d":"ضيف مراكز ضغط وتابع حركة العاصفة على خريطة المنطقة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc02/mimo-heavy-839/","c":"experiments","i":"🌪️","t":["عواصف","طقس","ضغط"],"l":"معاينة STORMFRONT TRACKER 🔗"},{"n":"Mimo Glacier Margin Lab","d":"ارسم حدود الجليد وقارن مكانها بعد موسم دافئ.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc02/mimo-heavy-840/","c":"experiments","i":"🧊","t":["جليد","مناخ","ذوبان"],"l":"معاينة GLACIER MARGIN LAB 🔗"},{"n":"Mimo Volcano Pressure Lab","d":"تابع حجرة الصهارة وغيّر ضغطها وشوف شكل الثوران المحاكى.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc02/mimo-heavy-841/","c":"experiments","i":"🌋","t":["بركان","صهارة","علوم"],"l":"معاينة VOLCANO PRESSURE LAB 🔗"},{"n":"Mimo Waterworks Control","d":"وصل الخزانات والصمامات وشغّل المياه في مراحل المعالجة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc02/mimo-heavy-842/","c":"apps","i":"🚰","t":["مياه","معالجة","محطة"],"l":"معاينة WATERWORKS CONTROL 🔗"},{"n":"Mimo Harbor Crane Planner","d":"رتّب الحاويات وخطط حركة الرافعة عشان تفتح ممر التحميل.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc02/mimo-heavy-843/","c":"apps","i":"⚓","t":["ميناء","حاويات","لوجستيات"],"l":"معاينة HARBOR CRANE PLANNER 🔗"},{"n":"Mimo Exit Route Mapper","d":"حط المخارج وحدد طريق إخلاء آمن جوه مخطط المبنى.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc02/mimo-heavy-844/","c":"tools","i":"🧭","t":["طوارئ","إخلاء","مسارات"],"l":"معاينة EXIT ROUTE MAPPER 🔗"},{"n":"Mimo Urban Shade Lab","d":"ازرع أشجار على الشوارع وشوف تأثير الظل على حرارة الأحياء.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc02/mimo-heavy-845/","c":"experiments","i":"🌳","t":["مدن","ظل","حرارة"],"l":"معاينة URBAN SHADE LAB 🔗"},{"n":"Mimo Deep Sky Logger","d":"سجّل مواقع النجوم في مجال التلسكوب وابني خريطة للرصد.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc02/mimo-heavy-846/","c":"tools","i":"🔭","t":["تلسكوب","نجوم","رصد"],"l":"معاينة DEEP SKY LOGGER 🔗"},{"n":"Mimo Aquaculture Steward","d":"وازن الأسماك والمياه ومناطق المعيشة في مزرعة سمكية صغيرة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc02/mimo-heavy-847/","c":"experiments","i":"🐟","t":["أسماك","مياه","استزراع"],"l":"معاينة AQUACULTURE STEWARD 🔗"},{"n":"Mimo Wastewater Works","d":"شغّل المياه على مراحل المعالجة وتابع درجة صفائها.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc02/mimo-heavy-848/","c":"experiments","i":"♻️","t":["مياه","معالجة","بيئة"],"l":"معاينة WASTEWATER WORKS 🔗"},{"n":"Mimo River Delta Mapper","d":"ارسم فروع النهر وقارن تدفق المياه وهي واصلة للساحل.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc02/mimo-heavy-849/","c":"experiments","i":"🏞️","t":["أنهار","دلتا","جغرافيا"],"l":"معاينة RIVER DELTA MAPPER 🔗"},{"n":"Mimo Material Stress Atlas","d":"ضيف نقاط اختبار على سطح المادة وتابع توزيع الإجهاد.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc02/mimo-heavy-850/","c":"experiments","i":"🧱","t":["مواد","إجهاد","هندسة"],"l":"معاينة MATERIAL STRESS ATLAS 🔗"},{"n":"Mimo Markdown Atelier","d":"اكتب ملاحظتك وشوف معاينة مبسطة وعدد الكلمات والعناوين.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb02/mimo-heavy-626/","c":"tools","i":"✍️","t":["كتابة","ماركداون","معاينة"],"l":"معاينة MARKDOWN ATELIER 🔗"},{"n":"Mimo Budget Signal","d":"وزّع دخلك الشهري على المصاريف والادخار وشوف المتبقي.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb02/mimo-heavy-627/","c":"tools","i":"💸","t":["ميزانية","مصاريف","ادخار"],"l":"معاينة BUDGET SIGNAL 🔗"},{"n":"Mimo Packlight","d":"جهّز قائمة حاجات السفر حسب المدة والجو والأنشطة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb02/mimo-heavy-628/","c":"apps","i":"🧳","t":["سفر","قائمة","تجهيز"],"l":"معاينة PACKLIGHT 🔗"},{"n":"Mimo Pattern Lab","d":"اختبر تعبيرًا منتظمًا على نص واعرف أماكن التطابقات.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb02/mimo-heavy-629/","c":"tools","i":"🧪","t":["برمجة","أنماط","نصوص"],"l":"معاينة PATTERN LAB 🔗"},{"n":"Mimo Unit Bridge","d":"حوّل وحدات الطول أو الحرارة واعرض الوحدات المستخدمة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb02/mimo-heavy-630/","c":"tools","i":"🔄","t":["تحويل","وحدات","قياس"],"l":"معاينة UNIT BRIDGE 🔗"},{"n":"Mimo Chance Engine","d":"حاكي تجارب عشوائية وقارن النتيجة بالاحتمال النظري.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb02/mimo-heavy-631/","c":"experiments","i":"🎲","t":["احتمالات","محاكاة","رياضيات"],"l":"معاينة CHANCE ENGINE 🔗"},{"n":"Mimo Prime Observatory","d":"اختبر عددًا صحيحًا وشوف عوامله وتمثيله بأنظمة العد.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb02/mimo-heavy-632/","c":"experiments","i":"🔢","t":["أعداد","رياضيات","عوامل"],"l":"معاينة PRIME OBSERVATORY 🔗"},{"n":"Mimo Branch Fractal","d":"ارسم فروعًا متكررة وغيّر عمقها وزاويتها وحجمها.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb02/mimo-heavy-633/","c":"creative","i":"🌿","t":["فراكتال","رسم","أنماط"],"l":"معاينة BRANCH FRACTAL 🔗"},{"n":"Mimo Sort Arena","d":"رتّب الأرقام وقارن عدد المقارنات بين طريقتين.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb02/mimo-heavy-634/","c":"experiments","i":"🧩","t":["خوارزميات","ترتيب","برمجة"],"l":"معاينة SORT ARENA 🔗"},{"n":"Mimo Task Harbor","d":"رتّب مهامك في لوحة محلية حسب المرحلة والأولوية.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb02/mimo-heavy-635/","c":"apps","i":"⚓","t":["مهام","لوحة","تنظيم"],"l":"معاينة TASK HARBOR 🔗"},{"n":"Mimo Offset Clock","d":"حوّل وقتًا بين منطقتين حسب فرق التوقيت عن UTC.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb02/mimo-heavy-636/","c":"tools","i":"🕒","t":["توقيت","ساعات","تحويل"],"l":"معاينة OFFSET CLOCK 🔗"},{"n":"Mimo Fair Share","d":"قسّم الفاتورة على المجموعة بعد إضافة البقشيش.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb02/mimo-heavy-637/","c":"tools","i":"🧾","t":["فاتورة","تقسيم","حساب"],"l":"معاينة FAIR SHARE 🔗"},{"n":"Mimo Type Sprint","d":"قارن كتابتك بجملة هدف واحسب السرعة ودقة الحروف.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb02/mimo-heavy-638/","c":"games","i":"⌨️","t":["كتابة","سرعة","تدريب"],"l":"معاينة TYPE SPRINT 🔗"},{"n":"Mimo Sleep Compass","d":"قدّر مواعيد النوم أو الاستيقاظ باستخدام دورات تقريبية.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb02/mimo-heavy-639/","c":"tools","i":"🌙","t":["نوم","مواعيد","تخطيط"],"l":"معاينة SLEEP COMPASS 🔗"},{"n":"Mimo Interval Forge","d":"خطط جولات تمرين وراحة واعرف إجمالي وقت التدريب.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb02/mimo-heavy-640/","c":"apps","i":"🏋️","t":["تمرين","جولات","وقت"],"l":"معاينة INTERVAL FORGE 🔗"},{"n":"Mimo Readability Lens","d":"قدّر سهولة قراءة النص بعدّ الكلمات والجمل والمقاطع.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb02/mimo-heavy-641/","c":"tools","i":"🔎","t":["قراءة","نصوص","كتابة"],"l":"معاينة READABILITY LENS 🔗"},{"n":"Mimo Query Builder","d":"حلّل رابطًا أو أضف له معاملات بحث وشوف النتيجة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb02/mimo-heavy-642/","c":"tools","i":"🔗","t":["روابط","استعلام","برمجة"],"l":"معاينة QUERY BUILDER 🔗"},{"n":"Mimo Year Mosaic","d":"اعرض نشاطًا يوميًا على خريطة أسابيع واحفظه محليًا.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb02/mimo-heavy-643/","c":"apps","i":"🟩","t":["نشاط","تقويم","متابعة"],"l":"معاينة YEAR MOSAIC 🔗"},{"n":"Mimo Drift Field","d":"شاهد مسار مشي عشوائي ببذرة وعدد خطوات قابل للتغيير.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb02/mimo-heavy-644/","c":"experiments","i":"🌀","t":["محاكاة","مسار","عشوائية"],"l":"معاينة DRIFT FIELD 🔗"},{"n":"Mimo Text Compare","d":"قارن نسختين من النص وشوف السطور اللي اتضافت أو اتحذفت.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb02/mimo-heavy-645/","c":"tools","i":"📝","t":["نصوص","مقارنة","تعديل"],"l":"معاينة TEXT COMPARE 🔗"},{"n":"Mimo JSON Atelier","d":"تحقق من JSON واعرض نوعه ومسارات المفاتيح الأساسية.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb02/mimo-heavy-646/","c":"tools","i":"{ }","t":["JSON","بيانات","برمجة"],"l":"معاينة JSON ATELIER 🔗"},{"n":"Mimo Color Blend Lab","d":"اخلط لونين بنسبة تختارها وشوف قيم اللون الناتج.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb02/mimo-heavy-647/","c":"creative","i":"🧑‍🎨","t":["ألوان","مزج","تصميم"],"l":"معاينة COLOR BLEND LAB 🔗"},{"n":"Mimo Ratio Bench","d":"بسّط نسبة وغيّر قيمتها مع الحفاظ على التناسب.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb02/mimo-heavy-648/","c":"experiments","i":"⚖️","t":["نسب","رياضيات","مقاييس"],"l":"معاينة RATIO BENCH 🔗"},{"n":"Mimo Meal Matrix","d":"قدّر طاقة الماكروز من البروتين والكربوهيدرات والدهون.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb02/mimo-heavy-649/","c":"tools","i":"🥗","t":["غذاء","ماكروز","حساب"],"l":"معاينة MEAL MATRIX 🔗"},{"n":"Mimo Grid Studio","d":"صمّم شبكة أعمدة واحسب عرض كل عمود والمسافات بينها.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb02/mimo-heavy-650/","c":"creative","i":"▦","t":["شبكات","واجهات","تصميم"],"l":"معاينة GRID STUDIO 🔗"},{"n":"Mimo Idea Canopy","d":"كبّر خريطة أفكار من فكرة أساسية واربط الفروع ببعض ونضّف الروابط الضعيفة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc03/mimo-heavy-851/","c":"tools","i":"🌿","t":["أفكار","خريطة ذهنية","تخطيط"],"l":"معاينة IDEA CANOPY 🔗"},{"n":"Mimo Sprint Board","d":"حرّك بطاقات الشغل بين 3 مراحل وراجع إيه الجاهز للتسليم.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc03/mimo-heavy-852/","c":"apps","i":"📋","t":["مهام","فريق","تنظيم"],"l":"معاينة SPRINT BOARD 🔗"},{"n":"Mimo Weekstream","d":"وزّع المواعيد على أيام الأسبوع وشوف إزاي توازن اليوم المزدحم.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc03/mimo-heavy-853/","c":"tools","i":"🗓️","t":["أسبوع","مواعيد","جدول"],"l":"معاينة WEEKSTREAM 🔗"},{"n":"Mimo Focus Dial","d":"حدد وقت للتركيز وشوف العداد بيتحرك لحد نهاية الفترة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc03/mimo-heavy-854/","c":"tools","i":"⏱️","t":["تركيز","وقت","إنتاجية"],"l":"معاينة FOCUS DIAL 🔗"},{"n":"Mimo Study Deck","d":"كوّن بطاقات للمذاكرة واقلبها وتابع المفاهيم اللي محتاجة مراجعة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc03/mimo-heavy-855/","c":"apps","i":"🃏","t":["مذاكرة","بطاقات","تعليم"],"l":"معاينة STUDY DECK 🔗"},{"n":"Mimo Lexicon Garden","d":"اجمع كلمات جديدة واربط معانيها ببعض وكوّن خريطة مفردات.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc03/mimo-heavy-856/","c":"apps","i":"📚","t":["كلمات","لغة","تعليم"],"l":"معاينة LEXICON GARDEN 🔗"},{"n":"Mimo Budget Beacon","d":"سجّل مصروفاتك قدام حد الشهر وشوف المتبقي في الميزانية.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc03/mimo-heavy-857/","c":"tools","i":"💰","t":["ميزانية","مصروفات","فلوس"],"l":"معاينة BUDGET BEACON 🔗"},{"n":"Mimo Fair Share Splitter","d":"وزّع الفاتورة على المجموعة وقارن نصيب كل شخص.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc03/mimo-heavy-858/","c":"tools","i":"🧾","t":["فاتورة","تقسيم","مجموعة"],"l":"معاينة FAIR SHARE SPLITTER 🔗"},{"n":"Mimo Pantry Pilot","d":"تابع مخزون المطبخ وشغّل مراجعة سريعة للحاجات اللي قربت تخلص.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc03/mimo-heavy-859/","c":"apps","i":"🥫","t":["مخزن","مطبخ","قائمة"],"l":"معاينة PANTRY PILOT 🔗"},{"n":"Mimo Seven-Day Meal Planner","d":"رتّب وجبات الأسبوع وراجع توازن خطة الأكل.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc03/mimo-heavy-860/","c":"apps","i":"🍽️","t":["وجبات","أسبوع","تخطيط"],"l":"معاينة SEVEN-DAY MEAL PLANNER 🔗"},{"n":"Mimo Route Ledger","d":"حط محطات الرحلة على المسار ورتبها في خط سير أوضح.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc03/mimo-heavy-861/","c":"apps","i":"🧳","t":["رحلة","محطات","مسار"],"l":"معاينة ROUTE LEDGER 🔗"},{"n":"Mimo Seatweaver","d":"وزّع الضيوف على الطاولات وراجع الأماكن الفاضية في الخريطة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc03/mimo-heavy-862/","c":"apps","i":"🪑","t":["ضيوف","مقاعد","مناسبة"],"l":"معاينة SEATWEAVER 🔗"},{"n":"Mimo Milestone Rail","d":"رتّب مراحل المشروع على خط زمني وقارن تقدم المسارات.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc03/mimo-heavy-863/","c":"apps","i":"🛤️","t":["مشاريع","مراحل","زمن"],"l":"معاينة MILESTONE RAIL 🔗"},{"n":"Mimo Meeting Clock","d":"ابني جدول الاجتماع بالوقت وشوف توزيع الدقايق على البنود.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc03/mimo-heavy-864/","c":"tools","i":"🕒","t":["اجتماع","وقت","جدول أعمال"],"l":"معاينة MEETING CLOCK 🔗"},{"n":"Mimo Decision Compass","d":"قارن اختياراتك على مصفوفة بسيطة وشوف نقاط قوة كل اختيار.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc03/mimo-heavy-865/","c":"tools","i":"🧭","t":["قرار","اختيارات","مقارنة"],"l":"معاينة DECISION COMPASS 🔗"},{"n":"Mimo Goal Staircase","d":"قسّم هدفك لخطوات صغيرة واطلع درجة مع كل خطوة تخلصها.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc03/mimo-heavy-866/","c":"apps","i":"🪜","t":["أهداف","عادات","تقدم"],"l":"معاينة GOAL STAIRCASE 🔗"},{"n":"Mimo Reading Current","d":"سجل جلسات القراءة وتابع تقدمك ناحية الفصل الجاي.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc03/mimo-heavy-867/","c":"apps","i":"📖","t":["قراءة","كتب","تقدم"],"l":"معاينة READING CURRENT 🔗"},{"n":"Mimo Journal Flow","d":"سجل ملاحظات قصيرة وارجع تابع شكل أسبوعك في عرض بصري.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc03/mimo-heavy-868/","c":"tools","i":"📝","t":["يوميات","كتابة","ملاحظات"],"l":"معاينة JOURNAL FLOW 🔗"},{"n":"Mimo Pulse Journal","d":"سجل الحركة والتمرين وشوف خط بسيط لتغير النبض والنشاط.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc03/mimo-heavy-869/","c":"apps","i":"❤️","t":["نشاط","لياقة","نبض"],"l":"معاينة PULSE JOURNAL 🔗"},{"n":"Mimo Sleep Orbit","d":"سجل مواعيد النوم وقارن إيقاعها على مدار أسبوع.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc03/mimo-heavy-870/","c":"apps","i":"🌙","t":["نوم","صحة","أسبوع"],"l":"معاينة SLEEP ORBIT 🔗"},{"n":"Mimo Training Circuit","d":"كوّن دائرة تمارين من محطات وشغّل جولة كاملة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc03/mimo-heavy-871/","c":"apps","i":"🏋️","t":["تمرين","لياقة","جولات"],"l":"معاينة TRAINING CIRCUIT 🔗"},{"n":"Mimo Home Energy Map","d":"اربط الأجهزة بتدفق الطاقة في البيت واكتشف أعلى استهلاك محاكى.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc03/mimo-heavy-872/","c":"apps","i":"🏠","t":["بيت","طاقة","أجهزة"],"l":"معاينة HOME ENERGY MAP 🔗"},{"n":"Mimo Desk Layout","d":"رتّب مساحة الشغل وشوف إذا الأساسيات راكبة بشكل مريح.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc03/mimo-heavy-873/","c":"tools","i":"🖥️","t":["مكتب","ترتيب","تصميم"],"l":"معاينة DESK LAYOUT 🔗"},{"n":"Mimo Lesson Ladder","d":"رتّب الدروس بالترتيب وتابع تقدم كل وحدة تعليمية.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc03/mimo-heavy-874/","c":"apps","i":"🎓","t":["دروس","تعلم","تقدم"],"l":"معاينة LESSON LADDER 🔗"},{"n":"Mimo Subscription Sentinel","d":"رتّب الفواتير المتكررة على التقويم وراجع مواعيد التجديد الجاية.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc03/mimo-heavy-875/","c":"tools","i":"🔔","t":["اشتراكات","تجديد","تقويم"],"l":"معاينة SUBSCRIPTION SENTINEL 🔗"},{"n":"Mimo Calendar Canvas","d":"حوّل مدد المهام لجدول يبدأ من الوقت اللي تختاره.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb03/mimo-heavy-651/","c":"tools","i":"🗓️","t":["مواعيد","مهام","وقت"],"l":"معاينة CALENDAR CANVAS 🔗"},{"n":"Mimo Color Vision Lab","d":"شوف محاكاة تقريبية لتأثيرات شائعة على تمييز الألوان.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb03/mimo-heavy-652/","c":"apps","i":"👁️","t":["ألوان","إتاحة","تصميم"],"l":"معاينة COLOR VISION LAB 🔗"},{"n":"Mimo Slug Smith","d":"حوّل عنوان الصفحة لرابط قصير ومنظم.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb03/mimo-heavy-653/","c":"tools","i":"🔗","t":["روابط","عناوين","برمجة"],"l":"معاينة SLUG SMITH 🔗"},{"n":"Mimo Glass Studio","d":"اضبط ضبابية وشفافية وزوايا لوحة بتأثير الزجاج.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb03/mimo-heavy-654/","c":"creative","i":"🪟","t":["CSS","واجهات","تأثيرات"],"l":"معاينة GLASS STUDIO 🔗"},{"n":"Mimo Grid Lab","d":"احسب عرض الأعمدة والمسافات المناسبة لمساحة تصميمك.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb03/mimo-heavy-655/","c":"creative","i":"▦","t":["شبكات","أعمدة","تخطيط"],"l":"معاينة GRID LAB 🔗"},{"n":"Mimo Polygon Press","d":"كوّن شكلًا متجهيًا بعدد أضلاع وزاوية تختارها.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb03/mimo-heavy-656/","c":"creative","i":"🔷","t":["أشكال","متجهات","رسم"],"l":"معاينة POLYGON PRESS 🔗"},{"n":"Mimo Matrix Forge","d":"اضرب مصفوفتين صغيرتين وشوف ناتج كل خلية.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb03/mimo-heavy-657/","c":"experiments","i":"🧮","t":["مصفوفات","جبر","رياضيات"],"l":"معاينة MATRIX FORGE 🔗"},{"n":"Mimo Base Converter","d":"حوّل عددًا صحيحًا عشريًا لنظام عد تختاره.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb03/mimo-heavy-658/","c":"tools","i":"🔢","t":["أعداد","تحويل","رياضيات"],"l":"معاينة BASE CONVERTER 🔗"},{"n":"Mimo Golden Ratio Desk","d":"احسب البعد المكمل وقارن أبعادك بالنسبة الذهبية.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb03/mimo-heavy-659/","c":"creative","i":"📏","t":["نسب","تصميم","أبعاد"],"l":"معاينة GOLDEN RATIO DESK 🔗"},{"n":"Mimo Beam Notebook","d":"قدّر انحناء عارضة تحت حمل في نموذج تعليمي مبسط.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb03/mimo-heavy-660/","c":"experiments","i":"🏗️","t":["فيزياء","عارضة","محاكاة"],"l":"معاينة BEAM NOTEBOOK 🔗"},{"n":"Mimo Daylight Planner","d":"احسب مدة النهار من وقت الشروق والغروب اللي تدخله.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb03/mimo-heavy-661/","c":"tools","i":"🌅","t":["نهار","مواعيد","تخطيط"],"l":"معاينة DAYLIGHT PLANNER 🔗"},{"n":"Mimo DNA Studio","d":"حوّل تسلسل DNA للمكمل أو المكمل العكسي وشوف نسب القواعد.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb03/mimo-heavy-662/","c":"experiments","i":"🧬","t":["DNA","تسلسل","علوم"],"l":"معاينة DNA STUDIO 🔗"},{"n":"Mimo Morse Operator","d":"حوّل جملة لشفرة مورس أو فك الرموز لنص إنجليزي.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb03/mimo-heavy-663/","c":"tools","i":"📡","t":["مورس","ترجمة","حروف"],"l":"معاينة MORSE OPERATOR 🔗"},{"n":"Mimo Braille Trainer","d":"تعرّف على أنماط برايل الإنجليزية المكوّنة من ست نقاط.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb03/mimo-heavy-664/","c":"apps","i":"⠿","t":["برايل","تعلم","حروف"],"l":"معاينة BRAILLE TRAINER 🔗"},{"n":"Mimo Script Desk","d":"حلل مسودة حوارك واعرف عدد السطور والمتحدثين ووقت القراءة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb03/mimo-heavy-665/","c":"tools","i":"🎭","t":["حوار","كتابة","شخصيات"],"l":"معاينة SCRIPT DESK 🔗"},{"n":"Mimo Slide Storyboard","d":"حوّل فكرتك لتسلسل أولي من شرائح العرض.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb03/mimo-heavy-666/","c":"apps","i":"🖥️","t":["عروض","أفكار","شرائح"],"l":"معاينة SLIDE STORYBOARD 🔗"},{"n":"Mimo Agenda Block Studio","d":"رتب جدول الاجتماع بمدد واضحة ووقت بداية ونهاية.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb03/mimo-heavy-667/","c":"tools","i":"🕙","t":["اجتماع","جدول","وقت"],"l":"معاينة AGENDA BLOCK STUDIO 🔗"},{"n":"Mimo Debate Compass","d":"حضّر أسئلة وحجج مضادة عشان النقاش يبقى متوازن.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb03/mimo-heavy-668/","c":"apps","i":"🧭","t":["نقاش","حجج","أسئلة"],"l":"معاينة DEBATE COMPASS 🔗"},{"n":"Mimo Route Stacker","d":"رتب محطات يومك واحسب وقت الزيارة والتنقل بينها.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb03/mimo-heavy-669/","c":"tools","i":"🗺️","t":["رحلة","محطات","توقيت"],"l":"معاينة ROUTE STACKER 🔗"},{"n":"Mimo Moodboard Mixer","d":"حوّل كلمات المزاج للوحة ألوان واتجاه بصري مبدئي.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb03/mimo-heavy-670/","c":"creative","i":"🎨","t":["ألوان","مزاج","إلهام"],"l":"معاينة MOODBOARD MIXER 🔗"},{"n":"Mimo Bezier Bench","d":"استكشف نقطة على منحنى بيزييه بتغيير نقاط التحكم.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb03/mimo-heavy-671/","c":"experiments","i":"〽️","t":["منحنيات","رياضيات","تصميم"],"l":"معاينة BEZIER BENCH 🔗"},{"n":"Mimo Margin Meter","d":"قارن تكلفة المنتج وسعر البيع والرسوم لكل قطعة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb03/mimo-heavy-672/","c":"tools","i":"📈","t":["ربح","تكلفة","سعر"],"l":"معاينة MARGIN METER 🔗"},{"n":"Mimo Pack Shape","d":"احسب حجم الصندوق ومساحته من أبعاده وسمك خامته.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb03/mimo-heavy-673/","c":"creative","i":"📦","t":["تغليف","عبوات","أبعاد"],"l":"معاينة PACK SHAPE 🔗"},{"n":"Mimo Icon Workshop","d":"ولّد هندسة مضلع بسيطة كبداية لفكرة أيقونة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb03/mimo-heavy-674/","c":"creative","i":"🔶","t":["أيقونات","أشكال","تصميم"],"l":"معاينة ICON WORKSHOP 🔗"},{"n":"Mimo Subtitle Sprint","d":"اختبر طول سطر الترجمة وسرعة قراءته في مدة ظهوره.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb03/mimo-heavy-675/","c":"tools","i":"💬","t":["ترجمة","فيديو","قراءة"],"l":"معاينة SUBTITLE SPRINT 🔗"},{"n":"Mimo Drum Grid","d":"سيكوينسر إيقاع بأربع طبقات و١٦ خطوة وسرعة متغيرة، والصوت بيتولّد في المتصفح.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-ha01/mimo-drum-grid/","c":"creative","i":"🥁","t":["إيقاع","خطوات","صوت"],"l":"معاينة DRUM GRID 🔗"},{"n":"Mimo Maze Gen","d":"توليد متاهات بالحفر العشوائي وحلها ببحث بالعمق مع تحريك المسار خطوة بخطوة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-ha01/mimo-maze-gen/","c":"creative","i":"🌀","t":["متاهة","توليد","حل"],"l":"معاينة MAZE GEN 🔗"},{"n":"Mimo Orbit Lab","d":"محاكي مدارات بجاذبية حقيقية: حدد مكان الإطلاق والسرعة وشوف القمر بيقع ولا بيدور ولا بيفلت.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-ha01/mimo-orbit-lab/","c":"experiments","i":"🛰️","t":["مدار","جاذبية","سرعة"],"l":"معاينة ORBIT LAB 🔗"},{"n":"Mimo Pathfinding","d":"مقارنة بين البحث بالاتساع وA* على شبكة بحواجز، بمسار مرسوم وعدد خانات مزارة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-ha01/mimo-pathfinding/","c":"experiments","i":"🧭","t":["مسار","بحث","حواجز"],"l":"معاينة PATHFINDING 🔗"},{"n":"Mimo Reaction Diffusion","d":"نموذج جراي-سكوت للتفاعل والانتشار: بقع وخطوط بتتكوّن من فرق بسيط في المعدلين.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-ha01/mimo-reaction-diffusion/","c":"experiments","i":"🧪","t":["تفاعل","انتشار","بقع"],"l":"معاينة REACTION DIFFUSION 🔗"},{"n":"Mimo Sort Derby","d":"أربع خوارزميات ترتيب بتشتغل في نفس الوقت على نفس الأرقام، بمقارنات ونقلات وعداد للأسرع.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-ha01/mimo-sort-race/","c":"experiments","i":"📊","t":["ترتيب","مقارنة","سرعة"],"l":"معاينة SORT DERBY 🔗"},{"n":"Mimo Terrain Erosion","d":"توليد تضاريس من ضوضاء، وبعدين مطر بينحت الأخاديد، بعرض مستوي أو ثلاثي.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-ha01/mimo-terrain-erosion/","c":"creative","i":"⛰️","t":["تضاريس","مطر","تعرية"],"l":"معاينة TERRAIN EROSION 🔗"},{"n":"Mimo City Grid","d":"توليد مدينة بإسقاط أيزومتريك بمباني بارتفاعات مختلفة ونوافذ مضيئة بالليل.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-ha01/mimo-city-grid/","c":"creative","i":"🏙️","t":["مدينة","إسقاط","ليل"],"l":"معاينة CITY GRID 🔗"},{"n":"Mimo Weather Map","d":"خريطة ضغط بخطوط متساوية ورياح بتلف حوالين المنخفض، بنظام جديد كل ضغطة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-ha01/mimo-weather-map/","c":"experiments","i":"🌦️","t":["ضغط","رياح","خطوط"],"l":"معاينة WEATHER MAP 🔗"},{"n":"Mimo Badge Forge","d":"صمّم شارة نصية واضبط المسافات واستدارة الحواف.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb04/mimo-heavy-676/","c":"creative","i":"🏷️","t":["شارات","واجهات","تصميم"],"l":"معاينة BADGE FORGE 🔗"},{"n":"Mimo Poster Compose","d":"خطط لتوزيع عنوان الملصق والنص على مساحة التصميم.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb04/mimo-heavy-677/","c":"creative","i":"🖼️","t":["ملصقات","تخطيط","كتابة"],"l":"معاينة POSTER COMPOSE 🔗"},{"n":"Mimo Barcode Studio","d":"حوّل كلمة لنمط خطوط زخرفي قابل لإعادة التوليد.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb04/mimo-heavy-678/","c":"creative","i":"▥","t":["أنماط","خطوط","توليد"],"l":"معاينة BARCODE STUDIO 🔗"},{"n":"Mimo Graph Theory Desk","d":"افحص رؤوس وروابط رسم بياني واحسب درجة كل رأس.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb04/mimo-heavy-679/","c":"experiments","i":"🕸️","t":["رسوم بيانية","روابط","رياضيات"],"l":"معاينة GRAPH THEORY DESK 🔗"},{"n":"Mimo Network Planner","d":"قارن روابط شبكتك الحالية بعدد روابط الشبكة الكاملة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb04/mimo-heavy-680/","c":"experiments","i":"🖧","t":["شبكات","عُقد","اتصال"],"l":"معاينة NETWORK PLANNER 🔗"},{"n":"Mimo Function Plotter","d":"ارسم دالة مدعومة على مدى تختاره وشوف تغير قيمها.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb04/mimo-heavy-681/","c":"experiments","i":"📉","t":["دوال","رياضيات","رسم"],"l":"معاينة FUNCTION PLOTTER 🔗"},{"n":"Mimo Integral Lab","d":"قدّر التكامل المحدد بطريقة شبه المنحرف.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb04/mimo-heavy-682/","c":"experiments","i":"∫","t":["تكامل","رياضيات","تقريب"],"l":"معاينة INTEGRAL LAB 🔗"},{"n":"Mimo Vector Field Bench","d":"افحص اتجاه ومقدار متجه ثنائي الأبعاد.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb04/mimo-heavy-683/","c":"experiments","i":"➡️","t":["متجهات","اتجاه","فيزياء"],"l":"معاينة VECTOR FIELD BENCH 🔗"},{"n":"Mimo Lissajous Lab","d":"غيّر تردد وطور منحنى ليساجو وشوف شكله.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb04/mimo-heavy-684/","c":"creative","i":"〰️","t":["منحنيات","تردد","رسم"],"l":"معاينة LISSAJOUS LAB 🔗"},{"n":"Mimo Pendulum Lab","d":"قدّر زمن دورة بندول بسيط بافتراض الزوايا الصغيرة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb04/mimo-heavy-685/","c":"experiments","i":"🔔","t":["بندول","جاذبية","فيزياء"],"l":"معاينة PENDULUM LAB 🔗"},{"n":"Mimo Projectile Desk","d":"قدّر مدى وارتفاع المقذوف من سرعته وزاويته.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb04/mimo-heavy-686/","c":"experiments","i":"🚀","t":["مقذوفات","حركة","فيزياء"],"l":"معاينة PROJECTILE DESK 🔗"},{"n":"Mimo Gear Ratio Lab","d":"احسب سرعة الخرج ونسبة العزم بين ترسين.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb04/mimo-heavy-687/","c":"experiments","i":"⚙️","t":["تروس","سرعة","ميكانيكا"],"l":"معاينة GEAR RATIO LAB 🔗"},{"n":"Mimo Battery Runtime Desk","d":"قدّر مدة التشغيل من سعة البطارية وحمل ثابت.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb04/mimo-heavy-688/","c":"tools","i":"🔋","t":["بطارية","طاقة","تقدير"],"l":"معاينة BATTERY RUNTIME DESK 🔗"},{"n":"Mimo Lens Bench","d":"استخدم معادلة العدسة الرقيقة لتقدير الصورة والتكبير.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb04/mimo-heavy-689/","c":"experiments","i":"🔭","t":["عدسات","بصريات","فيزياء"],"l":"معاينة LENS BENCH 🔗"},{"n":"Mimo Decibel Mixer","d":"اجمع مستويات الصوت بالطريقة اللوغاريتمية الصحيحة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb04/mimo-heavy-690/","c":"experiments","i":"🔊","t":["صوت","ديسيبل","موجات"],"l":"معاينة DECIBEL MIXER 🔗"},{"n":"Mimo Envelope Designer","d":"اضبط مراحل الهجوم والاضمحلال والاستدامة والتحرير.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb04/mimo-heavy-691/","c":"creative","i":"🎚️","t":["صوت","موجة","تركيب"],"l":"معاينة ENVELOPE DESIGNER 🔗"},{"n":"Mimo Bitrate Desk","d":"قدّر حجم ملف الوسائط من معدل البت والمدة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb04/mimo-heavy-692/","c":"tools","i":"💾","t":["فيديو","حجم ملفات","بت"],"l":"معاينة BITRATE DESK 🔗"},{"n":"Mimo Gradient Token Lab","d":"ولّد كود CSS لتدرج خطي بين لونين وبزاوية تختارها.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb04/mimo-heavy-693/","c":"creative","i":"🌈","t":["تدرج","ألوان","CSS"],"l":"معاينة GRADIENT TOKEN LAB 🔗"},{"n":"Mimo File Size Bench","d":"قدّر حجم صورة خام من أبعادها وعمق اللون.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb04/mimo-heavy-694/","c":"tools","i":"🗃️","t":["صور","حجم ملفات","بيانات"],"l":"معاينة FILE SIZE BENCH 🔗"},{"n":"Mimo Savings Orbit","d":"قدّر نمو مساهمات شهرية بمعدل سنوي تدخله بنفسك.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb04/mimo-heavy-695/","c":"tools","i":"💰","t":["ادخار","نمو","تقدير"],"l":"معاينة SAVINGS ORBIT 🔗"},{"n":"Mimo Loan Planner","d":"قدّر القسط الشهري وإجمالي الفائدة لقرض ثابت.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb04/mimo-heavy-696/","c":"tools","i":"🧮","t":["قرض","أقساط","فائدة"],"l":"معاينة LOAN PLANNER 🔗"},{"n":"Mimo Fuel Desk","d":"قدّر الوقود والتكلفة حسب المسافة وكفاءة العربية.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb04/mimo-heavy-697/","c":"tools","i":"⛽","t":["وقود","مسافة","تكلفة"],"l":"معاينة FUEL DESK 🔗"},{"n":"Mimo Lane Capacity","d":"قدّر تدفق العربيات من الكثافة والسرعة وعدد الحارات.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb04/mimo-heavy-698/","c":"experiments","i":"🚦","t":["مرور","سرعة","محاكاة"],"l":"معاينة LANE CAPACITY 🔗"},{"n":"Mimo Queue Theory Desk","d":"افحص معدل الوصول والخدمة في نموذج طابور مبسط.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb04/mimo-heavy-699/","c":"experiments","i":"⏳","t":["طوابير","انتظار","رياضيات"],"l":"معاينة QUEUE THEORY DESK 🔗"},{"n":"Mimo Exchange Bench","d":"حوّل مبلغًا بمعدل تدخله بنفسك من غير أسعار مباشرة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb04/mimo-heavy-700/","c":"tools","i":"💱","t":["تحويل","معدل","رسوم"],"l":"معاينة EXCHANGE BENCH 🔗"},{"n":"Mimo Fourier Wave Bench","d":"اخلط مكونات موجية بسيطة وشوف تأثيرها على الإشارة الناتجة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc06/mimo-heavy-926/","c":"experiments","i":"〰️","t":["موجات","إشارة","رياضيات"],"l":"معاينة FOURIER WAVE BENCH 🔗"},{"n":"Mimo Regression Studio","d":"حط نقاط قياس وقارن اتجاه خط بسيط بعينة البيانات.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc06/mimo-heavy-927/","c":"experiments","i":"📈","t":["بيانات","اتجاه","إحصاء"],"l":"معاينة REGRESSION STUDIO 🔗"},{"n":"Mimo Probability Garden","d":"كرّر تجارب عشوائية وشوف توزيع النتائج بيتضح مع الوقت.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc06/mimo-heavy-928/","c":"experiments","i":"🎲","t":["احتمالات","تجارب","رياضيات"],"l":"معاينة PROBABILITY GARDEN 🔗"},{"n":"Mimo Algorithm Sorting Race","d":"قارن طرق ترتيب الأرقام وشوف الأعمدة وهي بتتحرك لمكانها.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc06/mimo-heavy-929/","c":"experiments","i":"🏁","t":["برمجة","ترتيب","خوارزميات"],"l":"معاينة ALGORITHM SORTING RACE 🔗"},{"n":"Mimo Graph Theory Playground","d":"ابني شبكة نقط وروابط واستكشف المسارات الممكنة بينها.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc06/mimo-heavy-930/","c":"experiments","i":"🕸️","t":["رسوم بيانية","شبكات","رياضيات"],"l":"معاينة GRAPH THEORY PLAYGROUND 🔗"},{"n":"Mimo Fractal Observatory","d":"قرّب على مجال كسيري ملون وغيّر تفاصيله المتحركة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc06/mimo-heavy-931/","c":"creative","i":"🔬","t":["كسور","ألوان","رسم"],"l":"معاينة FRACTAL OBSERVATORY 🔗"},{"n":"Mimo Vector Field Cartographer","d":"حط نقاط عينة وراقب اتجاهات المجال المتغيرة على المستوى.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc06/mimo-heavy-932/","c":"experiments","i":"🧭","t":["متجهات","رياضيات","مجال"],"l":"معاينة VECTOR FIELD CARTOGRAPHER 🔗"},{"n":"Mimo Queue Theory Lab","d":"غيّر معدل الوصول والخدمة وشوف الطابور بيتحرك في نموذج مبسط.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc06/mimo-heavy-933/","c":"experiments","i":"🧍","t":["طوابير","أنظمة","محاكاة"],"l":"معاينة QUEUE THEORY LAB 🔗"},{"n":"Mimo Logic Gate Academy","d":"وصل بوابات منطقية وتابع الإشارة جوه دائرة رقمية صغيرة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc06/mimo-heavy-934/","c":"experiments","i":"🔣","t":["منطق","دوائر","برمجة"],"l":"معاينة LOGIC GATE ACADEMY 🔗"},{"n":"Mimo Sequence Analyzer","d":"استكشف نمط أرقام متكرر وحاول تكتشف الحد اللي بعده.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc06/mimo-heavy-935/","c":"tools","i":"🔢","t":["أرقام","أنماط","تحليل"],"l":"معاينة SEQUENCE ANALYZER 🔗"},{"n":"Mimo Magnetic Field Explorer","d":"حط أقطاب وشوف خطوط المجال في نموذج تعليمي مبسط.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc06/mimo-heavy-936/","c":"experiments","i":"🧲","t":["مغناطيس","فيزياء","مجال"],"l":"معاينة MAGNETIC FIELD EXPLORER 🔗"},{"n":"Mimo Prism Light Bench","d":"مرر شعاع في منشور وشوف تفرق الألوان في نموذج مبسط.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc06/mimo-heavy-937/","c":"experiments","i":"🌈","t":["ضوء","منشور","ألوان"],"l":"معاينة PRISM LIGHT BENCH 🔗"},{"n":"Mimo Thermal Transfer Lab","d":"حط مصادر حرارة وراقب انتشار درجة الحرارة بشكل مبسط.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc06/mimo-heavy-938/","c":"experiments","i":"🌡️","t":["حرارة","فيزياء","انتقال"],"l":"معاينة THERMAL TRANSFER LAB 🔗"},{"n":"Mimo Titration Bench","d":"ضيف قطرات للعينة وتابع تغيّر اللون على مقياس تعليمي للحموضة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc06/mimo-heavy-939/","c":"experiments","i":"🧪","t":["كيمياء","حموضة","ألوان"],"l":"معاينة TITRATION BENCH 🔗"},{"n":"Mimo Genome Helix Studio","d":"رتّب أزواج القواعد على سلم DNA وافحص طفرة مبسطة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc06/mimo-heavy-940/","c":"experiments","i":"🧬","t":["DNA","جينات","علوم"],"l":"معاينة GENOME HELIX STUDIO 🔗"},{"n":"Mimo Statistics Boxplotter","d":"ضيف قيمة للعينة وشوف ملخص التوزيع يتغير على مخطط الصندوق.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc06/mimo-heavy-941/","c":"tools","i":"📊","t":["إحصاء","بيانات","مخطط"],"l":"معاينة STATISTICS BOXPLOTTER 🔗"},{"n":"Mimo Packet Network Lab","d":"ابعت حزم خلال شبكة نقط وتابع طريقها وحالة وصولها.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc06/mimo-heavy-942/","c":"experiments","i":"📡","t":["شبكات","حزم","برمجة"],"l":"معاينة PACKET NETWORK LAB 🔗"},{"n":"Mimo Calculus Curve Room","d":"ارسم دالة متغيرة وتابع المماس والميل التقريبي عند نقطة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc06/mimo-heavy-943/","c":"experiments","i":"📐","t":["تفاضل","منحنيات","رياضيات"],"l":"معاينة CALCULUS CURVE ROOM 🔗"},{"n":"Mimo Geometry Compass","d":"حط نقاط إنشاء هندسي واكتشف شكل بيتكوّن على المستوى.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc06/mimo-heavy-944/","c":"experiments","i":"📏","t":["هندسة","إنشاء","أشكال"],"l":"معاينة GEOMETRY COMPASS 🔗"},{"n":"Mimo Binary Tree Nursery","d":"ضيف قيم لشجرة متفرعة وراقب شكلها وهو بيتغير.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc06/mimo-heavy-945/","c":"experiments","i":"🌲","t":["شجرة","برمجة","بيانات"],"l":"معاينة BINARY TREE NURSERY 🔗"},{"n":"Mimo Search Algorithm Trail","d":"حط أهداف على خط أرقام وقارن البحث الخطي بالبحث الثنائي.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc06/mimo-heavy-946/","c":"experiments","i":"🔎","t":["بحث","برمجة","خوارزميات"],"l":"معاينة SEARCH ALGORITHM TRAIL 🔗"},{"n":"Mimo Fluid Vortex Desk","d":"حط مصادر دوامة وشوف حركة سائل مبسطة حواليها.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc06/mimo-heavy-947/","c":"experiments","i":"🌀","t":["سوائل","دوامات","محاكاة"],"l":"معاينة FLUID VORTEX DESK 🔗"},{"n":"Mimo Resonance Chamber","d":"غيّر تردد المصدر واستكشف استجابة رنين مبسطة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc06/mimo-heavy-948/","c":"experiments","i":"🎼","t":["رنين","تردد","صوت"],"l":"معاينة RESONANCE CHAMBER 🔗"},{"n":"Mimo Crystal Lattice Bench","d":"ضيف ذرات لشبكة وراقب شكل البلورة المتكرر في نموذج مبسط.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc06/mimo-heavy-949/","c":"experiments","i":"💎","t":["بلورات","ذرات","علوم"],"l":"معاينة CRYSTAL LATTICE BENCH 🔗"},{"n":"Mimo Signal Noise Filter","d":"اخلط إشارة بضوضاء قابلة للتغيير وشوف نتيجة تنعيم بسيطة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc06/mimo-heavy-950/","c":"tools","i":"📉","t":["إشارة","ضوضاء","بيانات"],"l":"معاينة SIGNAL NOISE FILTER 🔗"},{"n":"Mimo EQ Lab","d":"معادل عشر باندات بترددات من ٣١ هرتز لـ ١٦ كيلو، بتعديل بالرسم والصوت بيتغير فعليًا.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-ha03/mimo-eq-lab/","c":"tools","i":"🎚️","t":["صوت","باندات","تردد"],"l":"معاينة EQ LAB 🔗"},{"n":"Mimo Moire","d":"أنماط موريه من شبكتين متداخلتين بزاوية: خطوط أو دايرات أو نقط، والأشرطة بتكبر مع الزاوية.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-ha03/mimo-moire/","c":"creative","i":"〰️","t":["تداخل","شبكة","زاوية"],"l":"معاينة MOIRE 🔗"},{"n":"Mimo Signal Timing","d":"محاكاة تقاطع بإشارة: طوابير الاتجاهين، متوسط الانتظار، وزرار بيحسب أفضل زمن أخضر.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-ha03/mimo-signal-timing/","c":"experiments","i":"🚦","t":["إشارة","طابور","توقيت"],"l":"معاينة SIGNAL TIMING 🔗"},{"n":"Mimo Ease Curve Lab","d":"اضبط منحنى بيزييه للتنعيم وشوف ناتج الحركة عند زمن معين.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb05/mimo-heavy-701/","c":"creative","i":"〰️","t":["حركة","منحنيات","تصميم"],"l":"معاينة EASE CURVE LAB 🔗"},{"n":"Mimo Scatterfit","d":"حلل نقاطًا بخط انحدار واحسب الارتباط بينها.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb05/mimo-heavy-702/","c":"tools","i":"📍","t":["بيانات","انحدار","تحليل"],"l":"معاينة SCATTERFIT 🔗"},{"n":"Mimo Quadratic Forge","d":"حل المعادلة التربيعية وحدد إذا كانت الجذور حقيقية أو مركبة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb05/mimo-heavy-703/","c":"experiments","i":"🧮","t":["معادلات","جذور","رياضيات"],"l":"معاينة QUADRATIC FORGE 🔗"},{"n":"Mimo Triangle Studio","d":"اختبر أطوال الأضلاع واحسب زوايا المثلث ومساحته.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb05/mimo-heavy-704/","c":"experiments","i":"📐","t":["مثلثات","زوايا","مساحة"],"l":"معاينة TRIANGLE STUDIO 🔗"},{"n":"Mimo pH Bench","d":"قدّر قيمة pH من تركيز أيونات الهيدروجين.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb05/mimo-heavy-705/","c":"experiments","i":"🧪","t":["كيمياء","تركيز","قياس"],"l":"معاينة PH BENCH 🔗"},{"n":"Mimo Molecule Mass","d":"قدّر الكتلة المولية من صيغة كيميائية بسيطة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb05/mimo-heavy-706/","c":"experiments","i":"⚛️","t":["جزيئات","كتلة","كيمياء"],"l":"معاينة MOLECULE MASS 🔗"},{"n":"Mimo ASCII Banner","d":"اعرض رموز الحروف بالأرقام الست عشرية في صفوف منظمة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb05/mimo-heavy-707/","c":"creative","i":"🔠","t":["ASCII","حروف","برمجة"],"l":"معاينة ASCII BANNER 🔗"},{"n":"Mimo Maze Blueprint","d":"ولّد متاهة ببذرة قابلة للإعادة وحجم تختاره.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb05/mimo-heavy-708/","c":"games","i":"🧩","t":["متاهة","توليد","ألغاز"],"l":"معاينة MAZE BLUEPRINT 🔗"},{"n":"Mimo Sudoku Desk","d":"افحص شبكة سودوكو لاكتشاف التكرارات والخانات الفارغة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb05/mimo-heavy-709/","c":"games","i":"🔢","t":["سودوكو","ألغاز","منطق"],"l":"معاينة SUDOKU DESK 🔗"},{"n":"Mimo Word Search Forge","d":"كوّن شبكة حروف وحاول تلاقي الكلمات اللي اخترتها.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb05/mimo-heavy-710/","c":"games","i":"🔤","t":["كلمات","شبكة","ألغاز"],"l":"معاينة WORD SEARCH FORGE 🔗"},{"n":"Mimo Seating Planner","d":"قدّر سعة المقاعد حسب أبعاد الغرفة والممرات.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb05/mimo-heavy-711/","c":"tools","i":"🪑","t":["مقاعد","غرفة","تخطيط"],"l":"معاينة SEATING PLANNER 🔗"},{"n":"Mimo Resolution Scaler","d":"غيّر أبعاد الصورة مع الحفاظ على نسبة العرض والارتفاع.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb05/mimo-heavy-712/","c":"tools","i":"🖼️","t":["صور","دقة","مقاس"],"l":"معاينة RESOLUTION SCALER 🔗"},{"n":"Mimo Motion Timeline","d":"افحص نقاط الحركة والمدة وعدد مرات تكرار الأنيميشن.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb05/mimo-heavy-713/","c":"creative","i":"🎞️","t":["حركة","أنيميشن","وقت"],"l":"معاينة MOTION TIMELINE 🔗"},{"n":"Mimo Tone Studio","d":"اختار تردد وشكل موجة واسمع معاينة قصيرة محليًا.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb05/mimo-heavy-714/","c":"creative","i":"🎛️","t":["صوت","تردد","موجات"],"l":"معاينة TONE STUDIO 🔗"},{"n":"Mimo Fuzzy Finder","d":"رتب الكلمات المحلية حسب قربها من كلمة البحث.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb05/mimo-heavy-715/","c":"tools","i":"🔎","t":["بحث","كلمات","برمجة"],"l":"معاينة FUZZY FINDER 🔗"},{"n":"Mimo SVG Motion Kit","d":"ولّد مسودة CSS لحركة دورية قابلة للتعديل.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb05/mimo-heavy-716/","c":"tools","i":"🧰","t":["SVG","حركة","CSS"],"l":"معاينة SVG MOTION KIT 🔗"},{"n":"Mimo Base64 Studio","d":"شفّر أو فك نص UTF-8 باستخدام Base64 داخل المتصفح.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb05/mimo-heavy-717/","c":"tools","i":"🔐","t":["Base64","نصوص","ترميز"],"l":"معاينة BASE64 STUDIO 🔗"},{"n":"Mimo Unit Circle Explorer","d":"استكشف الجيب وجيب التمام والظل عند زاوية تختارها.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb05/mimo-heavy-718/","c":"experiments","i":"⭕","t":["زوايا","مثلثات","رياضيات"],"l":"معاينة UNIT CIRCLE EXPLORER 🔗"},{"n":"Mimo Token Architect","d":"جهّز مجموعة متغيرات CSS من ألوانك ونصف قطر الحواف.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb05/mimo-heavy-719/","c":"creative","i":"🧱","t":["CSS","ألوان","متغيرات"],"l":"معاينة TOKEN ARCHITECT 🔗"},{"n":"Mimo Event Queue","d":"حاكي وصول العملاء والخدمة بنظام الأول فالأول.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb05/mimo-heavy-720/","c":"experiments","i":"⏳","t":["طابور","محاكاة","خدمة"],"l":"معاينة EVENT QUEUE 🔗"},{"n":"Mimo Gantt Builder","d":"رتّب مدد المهام والهوامش في خطة مشروع متسلسلة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb05/mimo-heavy-721/","c":"tools","i":"📊","t":["مهام","مشاريع","جدول"],"l":"معاينة GANTT BUILDER 🔗"},{"n":"Mimo Spectrum Lab","d":"استكشف لون الضوء المرئي وطاقة الفوتون حسب طول الموجة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb05/mimo-heavy-722/","c":"experiments","i":"🌈","t":["ضوء","طيف","فيزياء"],"l":"معاينة SPECTRUM LAB 🔗"},{"n":"Mimo Tic Tac Toe Coach","d":"افحص لوحة إكس-أو واعرف لو فيه حركة فوز فورية.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb05/mimo-heavy-723/","c":"games","i":"❎","t":["إكس-أو","ألغاز","لعب"],"l":"معاينة TIC TAC TOE COACH 🔗"},{"n":"Mimo Chessboard Atelier","d":"حلل توزيع قطع الشطرنج في صيغة FEN وافحص خانة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb05/mimo-heavy-724/","c":"games","i":"♟️","t":["شطرنج","رقعة","تحليل"],"l":"معاينة CHESSBOARD ATELIER 🔗"},{"n":"Mimo Word Lens","d":"افحص تكرار الكلمات وطول الجمل في النص اللي تدخله.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb05/mimo-heavy-725/","c":"tools","i":"🔍","t":["كلمات","نصوص","تحليل"],"l":"معاينة WORD LENS 🔗"},{"n":"Mimo Recall Spacing","d":"خطط مواعيد مراجعة للموضوعات حسب درجة تذكرك.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb06/mimo-heavy-726/","c":"apps","i":"🧠","t":["مراجعة","تعلم","توقيت"],"l":"معاينة RECALL SPACING 🔗"},{"n":"Mimo Gradebook Forge","d":"احسب الدرجة الموزونة من نتائجك وأوزان كل مادة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb06/mimo-heavy-727/","c":"tools","i":"📊","t":["درجات","أوزان","حساب"],"l":"معاينة GRADEBOOK FORGE 🔗"},{"n":"Mimo Attendance Route","d":"قدّر عدد الحصص اللازمة للوصول لهدف الحضور.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb06/mimo-heavy-728/","c":"tools","i":"🗓️","t":["حضور","حصص","تخطيط"],"l":"معاينة ATTENDANCE ROUTE 🔗"},{"n":"Mimo Class Planner","d":"افحص جدولك الأسبوعي واكتشف أوقات التعارض.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb06/mimo-heavy-729/","c":"apps","i":"📚","t":["دراسة","مواعيد","تنظيم"],"l":"معاينة CLASS PLANNER 🔗"},{"n":"Mimo Study Allocation","d":"وزّع وقت المذاكرة على الموضوعات حسب أهميتها.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb06/mimo-heavy-730/","c":"apps","i":"⏱️","t":["مذاكرة","وقت","أولويات"],"l":"معاينة STUDY ALLOCATION 🔗"},{"n":"Mimo Quiz Deck","d":"كوّن جولة أسئلة عشوائية من أسئلة وإجاباتك.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb06/mimo-heavy-731/","c":"games","i":"🃏","t":["أسئلة","اختبار","تعلم"],"l":"معاينة QUIZ DECK 🔗"},{"n":"Mimo Punctuation Bench","d":"افحص طول الجمل وتوزيع علامات الترقيم في المسودة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb06/mimo-heavy-732/","c":"tools","i":"✍️","t":["كتابة","جمل","ترقيم"],"l":"معاينة PUNCTUATION BENCH 🔗"},{"n":"Mimo Syllable Scout","d":"قدّر عدد المقاطع الصوتية وإيقاع عبارة إنجليزية.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb06/mimo-heavy-733/","c":"tools","i":"🔤","t":["لغة","نطق","إيقاع"],"l":"معاينة SYLLABLE SCOUT 🔗"},{"n":"Mimo Phrasebook Binder","d":"نظم ترجماتك اللي تدخلها وابحث بينها محليًا.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb06/mimo-heavy-734/","c":"apps","i":"📒","t":["عبارات","ترجمة","دفتر"],"l":"معاينة PHRASEBOOK BINDER 🔗"},{"n":"Mimo Journal Compass","d":"احفظ ملاحظة خاصة على جهازك وشوف مؤشرات كلمات بسيطة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb06/mimo-heavy-735/","c":"apps","i":"🧭","t":["يوميات","ملاحظات","خصوصية"],"l":"معاينة JOURNAL COMPASS 🔗"},{"n":"Mimo Mood Spectrum","d":"سجّل درجتي المزاج والطاقة كتمرين تأمل شخصي.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb06/mimo-heavy-736/","c":"apps","i":"🌈","t":["مزاج","طاقة","تأمل"],"l":"معاينة MOOD SPECTRUM 🔗"},{"n":"Mimo Sleep Diary","d":"لخّص ساعات نوم أسبوع واحسب متوسطها وتغيّرها.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb06/mimo-heavy-737/","c":"apps","i":"🌙","t":["نوم","سجل","متوسط"],"l":"معاينة SLEEP DIARY 🔗"},{"n":"Mimo Hydration Track","d":"سجّل كميات المية وقارنها بهدف يومي على جهازك.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb06/mimo-heavy-738/","c":"apps","i":"💧","t":["مياه","عادة","يومي"],"l":"معاينة HYDRATION TRACK 🔗"},{"n":"Mimo Step Counter Studio","d":"حوّل عدد الخطوات لمسافة ووقت مشي تقريبيين.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb06/mimo-heavy-739/","c":"apps","i":"👟","t":["خطوات","مشي","نشاط"],"l":"معاينة STEP COUNTER STUDIO 🔗"},{"n":"Mimo Training Split","d":"وزع أيام تمرينك على مناطق التركيز اللي تختارها.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb06/mimo-heavy-740/","c":"apps","i":"🏋️","t":["تمرين","أسبوع","تخطيط"],"l":"معاينة TRAINING SPLIT 🔗"},{"n":"Mimo Book Journey","d":"قدّر الأيام المتبقية لإنهاء الكتاب حسب سرعتك.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb06/mimo-heavy-741/","c":"apps","i":"📖","t":["كتب","قراءة","متابعة"],"l":"معاينة BOOK JOURNEY 🔗"},{"n":"Mimo Unit Price Duel","d":"قارن سعر العبوة حسب كمية المنتج بدل السعر الكلي.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb06/mimo-heavy-742/","c":"tools","i":"🛒","t":["سعر","عبوات","مقارنة"],"l":"معاينة UNIT PRICE DUEL 🔗"},{"n":"Mimo Attendance Register","d":"احسب الحضور والغياب من سجل علامات بسيط.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb06/mimo-heavy-743/","c":"apps","i":"📋","t":["حضور","غياب","سجل"],"l":"معاينة ATTENDANCE REGISTER 🔗"},{"n":"Mimo Team Rotation","d":"كوّن جولات أزواج تخلي المشاركين يقابلوا بعض.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb06/mimo-heavy-744/","c":"games","i":"🔄","t":["فرق","أزواج","جولات"],"l":"معاينة TEAM ROTATION 🔗"},{"n":"Mimo Bracket Forge","d":"جهّز دور خروج مغلوب واحسب الجولات والإعفاءات.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb06/mimo-heavy-745/","c":"games","i":"🏆","t":["بطولة","فرق","منافسة"],"l":"معاينة BRACKET FORGE 🔗"},{"n":"Mimo Volunteer Shift","d":"وزّع المتطوعين على المناوبات وشوف إجمالي ساعات التغطية.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb06/mimo-heavy-746/","c":"apps","i":"🤝","t":["تطوع","مناوبات","توزيع"],"l":"معاينة VOLUNTEER SHIFT 🔗"},{"n":"Mimo Classroom Groups","d":"قسّم قائمة الفصل لمجموعات متوازنة ببذرة قابلة للإعادة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb06/mimo-heavy-747/","c":"apps","i":"👥","t":["فصل","مجموعات","تعلم"],"l":"معاينة CLASSROOM GROUPS 🔗"},{"n":"Mimo Peer Review Roulette","d":"وزع مراجعات بين المتعلمين من غير ما حد يراجع نفسه.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb06/mimo-heavy-748/","c":"apps","i":"🔁","t":["مراجعة","تعلم","تعاون"],"l":"معاينة PEER REVIEW ROULETTE 🔗"},{"n":"Mimo Career Skill Map","d":"لخّص ثقتك بالمهارات وحدد مهارة للتطوير.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb06/mimo-heavy-749/","c":"apps","i":"🧭","t":["مهارات","مهنة","تطوير"],"l":"معاينة CAREER SKILL MAP 🔗"},{"n":"Mimo Milestone Ring","d":"قِس تقدم مشروعك من المراحل المكتملة واللي لسه جاية.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb06/mimo-heavy-750/","c":"apps","i":"⭕","t":["مشروع","مراحل","تقدم"],"l":"معاينة MILESTONE RING 🔗"},{"n":"Mimo Viewport Theater","d":"جرّب شكل واجهة داخل 3 مقاسات شاشة وشوف نقطة التحول بين الأحجام.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc08/mimo-heavy-976/","c":"experiments","i":"📱","t":["شاشات","متجاوب","واجهات"],"l":"معاينة VIEWPORT THEATER 🔗"},{"n":"Mimo Contrast Ledger","d":"ظبط لون النص والخلفية وقارن درجة التباين بينهم بشكل مبسط.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc08/mimo-heavy-977/","c":"tools","i":"◐","t":["تباين","ألوان","إتاحة"],"l":"معاينة CONTRAST LEDGER 🔗"},{"n":"Mimo Flexbox Dojo","d":"رتّب كتل الواجهة في صف مرن وشوف التفافها لما المساحة تتغير.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc08/mimo-heavy-978/","c":"experiments","i":"🧘","t":["CSS","فليكس","واجهات"],"l":"معاينة FLEXBOX DOJO 🔗"},{"n":"Mimo Grid Blueprint","d":"صمّم شبكة متجاوبة وشوف البطاقات وهي بتتوزع على المسارات.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc08/mimo-heavy-979/","c":"tools","i":"▦","t":["CSS","شبكة","تصميم"],"l":"معاينة GRID BLUEPRINT 🔗"},{"n":"Mimo Motion Curve Composer","d":"حط نقاط حركة على خط زمني وشغّل معاينة للمنحنى.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc08/mimo-heavy-980/","c":"creative","i":"🎞️","t":["حركة","إطارات","أنيميشن"],"l":"معاينة MOTION CURVE COMPOSER 🔗"},{"n":"Mimo Bezier Easing Studio","d":"عدّل منحنى توقيت الحركة وشوف النقطة وهي بتسرّع خلال الانتقال.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc08/mimo-heavy-981/","c":"experiments","i":"〽️","t":["منحنيات","حركة","تصميم"],"l":"معاينة BEZIER EASING STUDIO 🔗"},{"n":"Mimo SVG Path Atelier","d":"حط نقاط متجهة واقفل المسار عشان تكوّن رسمة قابلة للتكبير.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc08/mimo-heavy-982/","c":"tools","i":"✒️","t":["SVG","متجهات","رسم"],"l":"معاينة SVG PATH ATELIER 🔗"},{"n":"Mimo Icon Sprite Forge","d":"رتّب علامات صغيرة في صفحة أيقونات وشوف معاينة كل مربع.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc08/mimo-heavy-983/","c":"tools","i":"🔣","t":["أيقونات","شبكة","أصول"],"l":"معاينة ICON SPRITE FORGE 🔗"},{"n":"Mimo Token Registry","d":"نظّم ألوان ومسافات النظام في لوحة رموز قابلة للمعاينة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc08/mimo-heavy-984/","c":"apps","i":"🎨","t":["نظام تصميم","ألوان","مسافات"],"l":"معاينة TOKEN REGISTRY 🔗"},{"n":"Mimo Component State Atlas","d":"ارسم حالات الواجهة ووصل انتقالاتها في آلة حالات صغيرة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc08/mimo-heavy-985/","c":"experiments","i":"🗺️","t":["مكوّنات","حالات","برمجة"],"l":"معاينة COMPONENT STATE ATLAS 🔗"},{"n":"Mimo Form State Lab","d":"عاين حالة الحقل الفاضي والصحيح والخطأ في نموذج تفاعلي صغير.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc08/mimo-heavy-986/","c":"experiments","i":"🧾","t":["نماذج","تحقق","واجهات"],"l":"معاينة FORM STATE LAB 🔗"},{"n":"Mimo A11y Review Board","d":"تابع اختبارات لوحة المفاتيح والتسميات والتركيز والتباين للواجهة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc08/mimo-heavy-987/","c":"tools","i":"♿","t":["إتاحة","لوحة مفاتيح","مراجعة"],"l":"معاينة A11Y REVIEW BOARD 🔗"},{"n":"Mimo Table Sort Navigator","d":"عاين صفوف جدول وبدّل بين ترتيب تصاعدي وتنازلي.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc08/mimo-heavy-988/","c":"tools","i":"↕️","t":["جداول","بيانات","ترتيب"],"l":"معاينة TABLE SORT NAVIGATOR 🔗"},{"n":"Mimo Chart Foundry","d":"كوّن مخطط من قيم تجريبية وقارن طرق عرض البيانات.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc08/mimo-heavy-989/","c":"tools","i":"📊","t":["مخططات","بيانات","تصميم"],"l":"معاينة CHART FOUNDRY 🔗"},{"n":"Mimo Data Story Rail","d":"حوّل الملاحظات لقطات مرئية مرتبة على مسار سردي.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc08/mimo-heavy-990/","c":"creative","i":"📚","t":["بيانات","قصة","عرض"],"l":"معاينة DATA STORY RAIL 🔗"},{"n":"Mimo Query String Inspector","d":"رتّب مفاتيح وقيم الاستعلام وشوف تركيب رابط البحث.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc08/mimo-heavy-991/","c":"tools","i":"🔗","t":["روابط","استعلام","برمجة"],"l":"معاينة QUERY STRING INSPECTOR 🔗"},{"n":"Mimo Request Sequencer","d":"ارسم طلبات محاكاة وشوف ترتيبها والتوقيت بينها.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc08/mimo-heavy-992/","c":"experiments","i":"📨","t":["طلبات","تسلسل","برمجة"],"l":"معاينة REQUEST SEQUENCER 🔗"},{"n":"Mimo JSON Shape Mapper","d":"كوّن بيانات متداخلة واتبع الفروع في خريطة JSON مرئية.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc08/mimo-heavy-993/","c":"tools","i":"🧬","t":["JSON","بيانات","برمجة"],"l":"معاينة JSON SHAPE MAPPER 🔗"},{"n":"Mimo Regex Lens","d":"علّم رموز النمط وشوف المقاطع المطابقة في سطر تجريبي.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc08/mimo-heavy-994/","c":"tools","i":"🔍","t":["نصوص","أنماط","برمجة"],"l":"معاينة REGEX LENS 🔗"},{"n":"Mimo Text Encoding Bench","d":"قارن الحروف ونقاط الترميز ومجموعات البايتات في عارض بسيط.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc08/mimo-heavy-995/","c":"experiments","i":"🔡","t":["ترميز","نصوص","بايت"],"l":"معاينة TEXT ENCODING BENCH 🔗"},{"n":"Mimo Image Crop Stage","d":"حدد نقاط القص وقارن تأطير الصورة الطولي والعرضي.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc08/mimo-heavy-996/","c":"creative","i":"🖼️","t":["صور","قص","تأطير"],"l":"معاينة IMAGE CROP STAGE 🔗"},{"n":"Mimo Asset Weight Observatory","d":"قارن أحجام الأصول واكتشف أي مجموعة واخدة أكبر جزء من الميزانية.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc08/mimo-heavy-997/","c":"tools","i":"⚖️","t":["أصول","حجم","تحسين"],"l":"معاينة ASSET WEIGHT OBSERVATORY 🔗"},{"n":"Mimo Storage Cartographer","d":"رتّب المفاتيح في مجموعات تخزين المتصفح وراجع توزيع القيم.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc08/mimo-heavy-998/","c":"tools","i":"🗄️","t":["تخزين","متصفح","بيانات"],"l":"معاينة STORAGE CARTOGRAPHER 🔗"},{"n":"Mimo PWA Manifest Garden","d":"رتّب اسم التطبيق وطريقة عرضه وألوانه في معاينة بيان PWA.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc08/mimo-heavy-999/","c":"experiments","i":"📲","t":["PWA","تطبيق","بيان"],"l":"معاينة PWA MANIFEST GARDEN 🔗"},{"n":"Mimo Clip Path Designer","d":"حط نقاط مضلع وشوف شكل قص مخصص على بطاقة متجاوبة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc08/mimo-heavy-1000/","c":"creative","i":"✂️","t":["CSS","قص","مضلعات"],"l":"معاينة CLIP PATH DESIGNER 🔗"},{"n":"Mimo Cell Loop","d":"شغّل لعبة الحياة على شبكة ببذرة وكثافة تختارها.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb07/mimo-heavy-751/","c":"experiments","i":"🧫","t":["خلايا","محاكاة","شبكة"],"l":"معاينة CELL LOOP 🔗"},{"n":"Mimo Particle Bloom","d":"ولّد حقل جسيمات عشوائي بانتشار وعدد تختارهم.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb07/mimo-heavy-752/","c":"creative","i":"✨","t":["جسيمات","حركة","توليد"],"l":"معاينة PARTICLE BLOOM 🔗"},{"n":"Mimo Mandelbrot Window","d":"استكشف مجموعة ماندلبروت بتكبير ومركز وعمق تختارهم.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb07/mimo-heavy-753/","c":"experiments","i":"🌀","t":["فراكتال","رياضيات","استكشاف"],"l":"معاينة MANDELBROT WINDOW 🔗"},{"n":"Mimo SIR Sandbox","d":"استكشف نموذجًا تعليميًا للمصابين والمتعافين والحساسين.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb07/mimo-heavy-754/","c":"experiments","i":"🧪","t":["محاكاة","نموذج","تعليم"],"l":"معاينة SIR SANDBOX 🔗"},{"n":"Mimo Predator Prey Studio","d":"حاكي تغير مجموعات المفترسات والفرائس بمعادلات بسيطة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb07/mimo-heavy-755/","c":"experiments","i":"🦊","t":["بيئة","مجموعات","محاكاة"],"l":"معاينة PREDATOR PREY STUDIO 🔗"},{"n":"Mimo Interference Atlas","d":"شوف مجموع موجتين وغيّر فرق الطور بينهما.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb07/mimo-heavy-756/","c":"experiments","i":"〰️","t":["موجات","طور","فيزياء"],"l":"معاينة INTERFERENCE ATLAS 🔗"},{"n":"Mimo Tessellation Studio","d":"كرّر نمطًا هندسيًا على شبكة من الصفوف والأعمدة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb07/mimo-heavy-757/","c":"creative","i":"🔷","t":["أنماط","تبليط","هندسة"],"l":"معاينة TESSELLATION STUDIO 🔗"},{"n":"Mimo Flexbox Playground","d":"عاين ترتيب عناصر Flexbox وولّد قاعدة CSS مناسبة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb07/mimo-heavy-758/","c":"tools","i":"🧩","t":["CSS","Flexbox","واجهات"],"l":"معاينة FLEXBOX PLAYGROUND 🔗"},{"n":"Mimo Type Scale Lab","d":"ولّد درجات أحجام كتابة من حجم ونسبة تختارهم.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb07/mimo-heavy-759/","c":"creative","i":"🔤","t":["خطوط","نسب","تصميم"],"l":"معاينة TYPE SCALE LAB 🔗"},{"n":"Mimo Shadow Studio","d":"اضبط إزاحة الظل وضبابيته وانتشاره وشوف CSS.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb07/mimo-heavy-760/","c":"creative","i":"🌘","t":["ظلال","CSS","واجهات"],"l":"معاينة SHADOW STUDIO 🔗"},{"n":"Mimo Transform Matrix Lab","d":"حوّل الإزاحة والدوران والتكبير لمصفوفة CSS.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb07/mimo-heavy-761/","c":"tools","i":"🔄","t":["تحويل","مصفوفة","CSS"],"l":"معاينة TRANSFORM MATRIX LAB 🔗"},{"n":"Mimo Clamp Type Generator","d":"ولّد قاعدة CSS لحجم خط يتغير بين حدين مع الشاشة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb07/mimo-heavy-762/","c":"tools","i":"↔️","t":["خطوط","استجابة","CSS"],"l":"معاينة CLAMP TYPE GENERATOR 🔗"},{"n":"Mimo CSS Unit Bridge","d":"حوّل الأطوال بين px وrem وem وvw حسب إعداداتك.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb07/mimo-heavy-763/","c":"tools","i":"📏","t":["CSS","وحدات","تحويل"],"l":"معاينة CSS UNIT BRIDGE 🔗"},{"n":"Mimo Entity Forge","d":"حوّل الرموز لكيانات HTML أو فك الكيانات لنص.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb07/mimo-heavy-764/","c":"tools","i":"📜","t":["HTML","ترميز","نصوص"],"l":"معاينة ENTITY FORGE 🔗"},{"n":"Mimo Unicode Observatory","d":"افحص نقاط Unicode وعدد وحدات UTF-16 في نص قصير.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb07/mimo-heavy-765/","c":"tools","i":"🔣","t":["Unicode","حروف","برمجة"],"l":"معاينة UNICODE OBSERVATORY 🔗"},{"n":"Mimo IPv4 Subnet Desk","d":"احسب عنوان الشبكة والبث والمدى من CIDR.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb07/mimo-heavy-766/","c":"tools","i":"🌐","t":["IPv4","شبكات","CIDR"],"l":"معاينة IPV4 SUBNET DESK 🔗"},{"n":"Mimo Date Span Calculator","d":"احسب الأيام بين تاريخين بصيغة واضحة من غير ساعات.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb07/mimo-heavy-767/","c":"tools","i":"📆","t":["تواريخ","أيام","حساب"],"l":"معاينة DATE SPAN CALCULATOR 🔗"},{"n":"Mimo Overlap Checker","d":"اختبر تداخل فترتين أو كفاية الوقت الفاصل بينهما.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb07/mimo-heavy-768/","c":"tools","i":"🕒","t":["مواعيد","تعارض","فاصل"],"l":"معاينة OVERLAP CHECKER 🔗"},{"n":"Mimo Color Temperature Bench","d":"قدّر لون RGB تقريبيًا من درجة حرارة كلفن.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb07/mimo-heavy-769/","c":"creative","i":"💡","t":["ألوان","كلفن","إضاءة"],"l":"معاينة COLOR TEMPERATURE BENCH 🔗"},{"n":"Mimo Harmonic Series Studio","d":"استكشف ترددات التوافقيات وسعاتها من التردد الأساسي.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb07/mimo-heavy-770/","c":"creative","i":"🎼","t":["صوت","توافقيات","تردد"],"l":"معاينة HARMONIC SERIES STUDIO 🔗"},{"n":"Mimo Chord Atlas","d":"اعرف نغمات الكورد من الدرجة والجذر اللي تختارهم.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb07/mimo-heavy-771/","c":"tools","i":"🎹","t":["موسيقى","كوردات","نغمات"],"l":"معاينة CHORD ATLAS 🔗"},{"n":"Mimo Metronome Studio","d":"احسب توقيت النقرات وطول المازورة حسب السرعة والميزان.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb07/mimo-heavy-772/","c":"tools","i":"🥁","t":["إيقاع","سرعة","موسيقى"],"l":"معاينة METRONOME STUDIO 🔗"},{"n":"Mimo Fibonacci Explorer","d":"ولّد متتالية فيبوناتشي وتابع اقتراب نسبة حدين.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb07/mimo-heavy-773/","c":"experiments","i":"➰","t":["متتاليات","رياضيات","نسب"],"l":"معاينة FIBONACCI EXPLORER 🔗"},{"n":"Mimo Permutation Deck","d":"ولّد ترتيبات مختلفة لقائمة قصيرة مع حد للنتائج.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb07/mimo-heavy-774/","c":"experiments","i":"🔀","t":["ترتيبات","رياضيات","توليد"],"l":"معاينة PERMUTATION DECK 🔗"},{"n":"Mimo Interpolation Bench","d":"احسب قيمة بين نقطتين بمنحنى خطي أو سلس أو تربيعي.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb07/mimo-heavy-775/","c":"experiments","i":"📈","t":["استيفاء","منحنيات","رياضيات"],"l":"معاينة INTERPOLATION BENCH 🔗"},{"n":"Mimo Cube Rotation Studio","d":"لف مكعبًا سلكيًا وشوف إسقاطه الهندسي على الشاشة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb08/mimo-heavy-776/","c":"creative","i":"🧊","t":["مكعب","هندسة","دوران"],"l":"معاينة CUBE ROTATION STUDIO 🔗"},{"n":"Mimo Langton Ant","d":"حاكي خطوات نملة لانغتون على شبكة وشوف مسارها.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb08/mimo-heavy-777/","c":"experiments","i":"🐜","t":["نملة","شبكة","محاكاة"],"l":"معاينة LANGTON ANT 🔗"},{"n":"Mimo Snowflake Lab","d":"ولّد منحنى كوش بدرجات تكرار وتفاصيل مختلفة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb08/mimo-heavy-778/","c":"creative","i":"❄️","t":["فراكتال","ثلج","هندسة"],"l":"معاينة SNOWFLAKE LAB 🔗"},{"n":"Mimo L-System Grove","d":"ولّد شكلًا شجريًا من قواعد إعادة كتابة بسيطة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb08/mimo-heavy-779/","c":"creative","i":"🌿","t":["نباتات","أنظمة L","توليد"],"l":"معاينة L-SYSTEM GROVE 🔗"},{"n":"Mimo City Block Planner","d":"ارسم شبكة أحياء وحدد الطرق والمساحات المفتوحة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb08/mimo-heavy-780/","c":"experiments","i":"🏙️","t":["مدينة","شبكة","تخطيط"],"l":"معاينة CITY BLOCK PLANNER 🔗"},{"n":"Mimo Solar Balance Toy","d":"استكشف نموذج طاقة مبسطًا من الانعكاس والاحتفاظ بالحرارة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb08/mimo-heavy-781/","c":"experiments","i":"☀️","t":["طاقة","انعكاس","محاكاة"],"l":"معاينة SOLAR BALANCE TOY 🔗"},{"n":"Mimo Chord Progression Builder","d":"كوّن تتابعًا موسيقيًا من درجات السلم اللي تختارها.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb08/mimo-heavy-782/","c":"creative","i":"🎹","t":["كوردات","تتابع","موسيقى"],"l":"معاينة CHORD PROGRESSION BUILDER 🔗"},{"n":"Mimo Interval Ear Lab","d":"استكشف نسبة وتردد نغمتين من تردد بداية.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb08/mimo-heavy-783/","c":"creative","i":"🎵","t":["نغمات","مسافات","تردد"],"l":"معاينة INTERVAL EAR LAB 🔗"},{"n":"Mimo Scale Explorer","d":"اعرض نغمات سلم موسيقي من الجذر والنوع اللي تختارهم.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb08/mimo-heavy-784/","c":"tools","i":"🎼","t":["سلالم","نغمات","موسيقى"],"l":"معاينة SCALE EXPLORER 🔗"},{"n":"Mimo Tuning Fork Desk","d":"قارن ترددًا مستهدفًا بمقاس واحسب معدل الخفقان.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb08/mimo-heavy-785/","c":"tools","i":"🔔","t":["ضبط","تردد","صوت"],"l":"معاينة TUNING FORK DESK 🔗"},{"n":"Mimo Transpose Bench","d":"انقل أسماء النغمات بعدد أنصاف درجات تختاره.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb08/mimo-heavy-786/","c":"tools","i":"↕️","t":["نغمات","تحويل","موسيقى"],"l":"معاينة TRANSPOSE BENCH 🔗"},{"n":"Mimo Data Sampler","d":"اسحب عينة قابلة لإعادة التوليد واحسب متوسطها.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb08/mimo-heavy-787/","c":"experiments","i":"🎲","t":["بيانات","عينات","تحليل"],"l":"معاينة DATA SAMPLER 🔗"},{"n":"Mimo Decision Matrix","d":"قارن خياراتك بمعايير وأوزان ودرجات تدخلها بنفسك.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb08/mimo-heavy-788/","c":"tools","i":"⚖️","t":["قرارات","أوزان","مقارنة"],"l":"معاينة DECISION MATRIX 🔗"},{"n":"Mimo Argument Map Studio","d":"نظم الادعاء والأدلة والاعتراض والرد في خريطة واحدة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb08/mimo-heavy-789/","c":"apps","i":"🗣️","t":["حجج","أدلة","نقاش"],"l":"معاينة ARGUMENT MAP STUDIO 🔗"},{"n":"Mimo Eisenhower Desk","d":"رتب المهام حسب الإلحاح والأهمية في أربع خانات.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb08/mimo-heavy-790/","c":"tools","i":"🗂️","t":["أولويات","مهام","تنظيم"],"l":"معاينة EISENHOWER DESK 🔗"},{"n":"Mimo Content Calendar","d":"وزع أفكار المحتوى على أيام وقنوات الأسبوع.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb08/mimo-heavy-791/","c":"apps","i":"🗓️","t":["محتوى","تقويم","أفكار"],"l":"معاينة CONTENT CALENDAR 🔗"},{"n":"Mimo Brand Name Mixer","d":"كوّن اقتراحات أسماء من الكلمات والمقاطع اللي تدخلها.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb08/mimo-heavy-792/","c":"creative","i":"✨","t":["أسماء","علامات","إلهام"],"l":"معاينة BRAND NAME MIXER 🔗"},{"n":"Mimo Initial Mark Studio","d":"حوّل الأحرف الأولى لتكوين بصري بإطار وأسلوب تختاره.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb08/mimo-heavy-793/","c":"creative","i":"🔠","t":["أحرف","شعار","تكوين"],"l":"معاينة INITIAL MARK STUDIO 🔗"},{"n":"Mimo Crop Ratio Planner","d":"احسب قصًا مركزيًا يناسب نسبة الصورة المطلوبة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb08/mimo-heavy-794/","c":"tools","i":"✂️","t":["صور","قص","نسب"],"l":"معاينة CROP RATIO PLANNER 🔗"},{"n":"Mimo Markdown Table Forge","d":"حوّل عناوين وصفوف لقالب جدول ماركداون منظم.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb08/mimo-heavy-795/","c":"tools","i":"📋","t":["جداول","ماركداون","كتابة"],"l":"معاينة MARKDOWN TABLE FORGE 🔗"},{"n":"Mimo SQL Starter Bench","d":"ولّد مسودة SELECT بمعامل آمن بدل قيمة ثابتة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb08/mimo-heavy-796/","c":"tools","i":"🗃️","t":["SQL","استعلام","برمجة"],"l":"معاينة SQL STARTER BENCH 🔗"},{"n":"Mimo Accessibility Checklist","d":"سجل فحوصًا يدوية للكيبورد والتسميات والتباين والتركيز.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb08/mimo-heavy-797/","c":"apps","i":"♿","t":["إتاحة","كيبورد","مراجعة"],"l":"معاينة ACCESSIBILITY CHECKLIST 🔗"},{"n":"Mimo User Flow Mapper","d":"ارسم خطوات الرحلة ونقاط التفرع والانتقالات.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb08/mimo-heavy-798/","c":"apps","i":"🧭","t":["تجربة","خطوات","تفرع"],"l":"معاينة USER FLOW MAPPER 🔗"},{"n":"Mimo Survey Analyzer","d":"لخّص تقييمات من واحد لخمسة بالمتوسط والوسيط.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb08/mimo-heavy-799/","c":"tools","i":"📊","t":["استبيان","تقييمات","تحليل"],"l":"معاينة SURVEY ANALYZER 🔗"},{"n":"Mimo Taxonomy Garden","d":"نظم العناوين لمسارات متفرعة وشوف عمق الهيكل.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb08/mimo-heavy-800/","c":"tools","i":"🌳","t":["تصنيف","هيكل","معرفة"],"l":"معاينة TAXONOMY GARDEN 🔗"},{"n":"Mimo Journeyline Experience Mapper","d":"ارسم رحلة العميل بين المراحل ونقاط التفاعل وخط شعوره المتغير.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc09/mimo-heavy-1101/","c":"apps","i":"🛤️","t":["رحلة عميل","تجربة","مراحل"],"l":"معاينة JOURNEYLINE EXPERIENCE MAPPER 🔗"},{"n":"Mimo Service Blueprint Theatre","d":"قارن خطوات الخدمة قدام العميل وخلف الكواليس وقت التسليم.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc09/mimo-heavy-1102/","c":"apps","i":"🎭","t":["خدمة","تسليم","تنظيم"],"l":"معاينة SERVICE BLUEPRINT THEATRE 🔗"},{"n":"Mimo Insight Constellation Board","d":"جمّع ملاحظات البحث حسب الموضوع واكتشف أقوى مجموعات الأفكار.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc09/mimo-heavy-1103/","c":"tools","i":"✨","t":["بحث","ملاحظات","رؤى"],"l":"معاينة INSIGHT CONSTELLATION BOARD 🔗"},{"n":"Mimo Persona Signal Profile","d":"كوّن ملف مبسط للجمهور من أهدافه واحتياجاته ونقاط تعثره.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc09/mimo-heavy-1104/","c":"apps","i":"👤","t":["جمهور","احتياجات","بحث"],"l":"معاينة PERSONA SIGNAL PROFILE 🔗"},{"n":"Mimo Heuristic Path Auditor","d":"راجع واجهة تجريبية خطوة بخطوة وسجل فحوص سهولة الاستخدام.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc09/mimo-heavy-1105/","c":"tools","i":"🧭","t":["واجهة","مراجعة","استخدام"],"l":"معاينة HEURISTIC PATH AUDITOR 🔗"},{"n":"Mimo Roadmap Flight Plan","d":"رتّب مراحل المنتج على خريطة طريق وقارن مسارات التسليم.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc09/mimo-heavy-1106/","c":"apps","i":"🗓️","t":["منتج","مراحل","خطة"],"l":"معاينة ROADMAP FLIGHT PLAN 🔗"},{"n":"Mimo Influence Matrix Studio","d":"وزّع أصحاب المصلحة حسب الاهتمام والتأثير وحدد مجموعات التواصل.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc09/mimo-heavy-1107/","c":"tools","i":"⚖️","t":["تأثير","مصفوفة","فريق"],"l":"معاينة INFLUENCE MATRIX STUDIO 🔗"},{"n":"Mimo Feature Value Matrix","d":"رتّب أفكار الخصائص حسب قيمة المستخدم ومجهود التنفيذ.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc09/mimo-heavy-1108/","c":"apps","i":"🧩","t":["خصائص","قيمة","أولوية"],"l":"معاينة FEATURE VALUE MATRIX 🔗"},{"n":"Mimo Risk Radar Room","d":"ارسم مخاطر المشروع حسب احتمالها وتأثيرها على مجال الرادار.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc09/mimo-heavy-1109/","c":"tools","i":"📡","t":["مخاطر","احتمال","تأثير"],"l":"معاينة RISK RADAR ROOM 🔗"},{"n":"Mimo Experiment Hypothesis Canvas","d":"وصل فرضية المنتج بالتجربة ومقياس النتيجة والقرار.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc09/mimo-heavy-1110/","c":"experiments","i":"🧪","t":["فرضية","تجربة","قياس"],"l":"معاينة EXPERIMENT HYPOTHESIS CANVAS 🔗"},{"n":"Mimo Variant Signal Simulator","d":"قارن نسختين من الواجهة بمنحنى استجابة تجريبي بسيط.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc09/mimo-heavy-1111/","c":"experiments","i":"📊","t":["نسخ","مقارنة","استجابة"],"l":"معاينة VARIANT SIGNAL SIMULATOR 🔗"},{"n":"Mimo Conversion Funnel Observatory","d":"تابع زوار المسار خطوة بخطوة وقارن التحويل في كل مرحلة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc09/mimo-heavy-1112/","c":"apps","i":"🔻","t":["تحويل","زيارات","مراحل"],"l":"معاينة CONVERSION FUNNEL OBSERVATORY 🔗"},{"n":"Mimo Retention Cohort Heatmap","d":"شوف رجوع مجموعات المستخدمين عبر الوقت على خريطة حرارية.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc09/mimo-heavy-1113/","c":"tools","i":"🟧","t":["مستخدمون","عودة","تحليل"],"l":"معاينة RETENTION COHORT HEATMAP 🔗"},{"n":"Mimo Feedback Triage Observatory","d":"رتّب آراء المستخدمين حسب الاستعجال والموضوع على لوحة الفرز.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc09/mimo-heavy-1114/","c":"apps","i":"📥","t":["ملاحظات","فرز","دعم"],"l":"معاينة FEEDBACK TRIAGE OBSERVATORY 🔗"},{"n":"Mimo Release Notes Chronicle","d":"رتّب تحديثات الإصدار في سجل واضح واعرض تسلسلها.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc09/mimo-heavy-1115/","c":"apps","i":"📜","t":["إصدارات","تحديثات","سجل"],"l":"معاينة RELEASE NOTES CHRONICLE 🔗"},{"n":"Mimo Incident Timeline Switchboard","d":"كوّن خط زمني للحادث من التنبيهات والإجراءات ونقاط التعافي.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc09/mimo-heavy-1116/","c":"apps","i":"🚨","t":["حوادث","تنبيهات","تعافي"],"l":"معاينة INCIDENT TIMELINE SWITCHBOARD 🔗"},{"n":"Mimo Deploy Pipeline Monitor","d":"تابع بناء محاكى من الاختبارات والمراجعة للنشر وفحص الحالة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc09/mimo-heavy-1117/","c":"experiments","i":"🚀","t":["نشر","اختبار","مراقبة"],"l":"معاينة DEPLOY PIPELINE MONITOR 🔗"},{"n":"Mimo Keyboard Journey Mapper","d":"تابع انتقال التركيز بين عناصر الواجهة واكشف مسار تنقل مقطوع.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc09/mimo-heavy-1118/","c":"tools","i":"⌨️","t":["إتاحة","تركيز","لوحة مفاتيح"],"l":"معاينة KEYBOARD JOURNEY MAPPER 🔗"},{"n":"Mimo Interaction Cost Ledger","d":"قارن مسارات المهمة بعدد النقرات والمسافة والجهد التقديري.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc09/mimo-heavy-1119/","c":"tools","i":"🧮","t":["تفاعل","نقرات","تحليل"],"l":"معاينة INTERACTION COST LEDGER 🔗"},{"n":"Mimo Product Metrics Cockpit","d":"رتّب مؤشرات المنتج في لوحة مباشرة وقارن اتجاهاتها.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc09/mimo-heavy-1120/","c":"apps","i":"📟","t":["مؤشرات","منتج","لوحة"],"l":"معاينة PRODUCT METRICS COCKPIT 🔗"},{"n":"Mimo Supply Chain Atlas","d":"ارسم الموردين ومخازن البضاعة وروابط التوصيل في شبكة صغيرة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc10/mimo-heavy-1121/","c":"apps","i":"🚚","t":["إمداد","مخزون","توصيل"],"l":"معاينة SUPPLY CHAIN ATLAS 🔗"},{"n":"Mimo Volunteer Shift Mosaic","d":"وزّع ورديات المتطوعين على الأسبوع واكتشف الأوقات اللي ملهاش تغطية.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc10/mimo-heavy-1122/","c":"apps","i":"🤝","t":["متطوعون","ورديات","جدول"],"l":"معاينة VOLUNTEER SHIFT MOSAIC 🔗"},{"n":"Mimo Run-of-Show Director","d":"رتّب فقرات الحدث بالدقيقة ونسّق الإشارات بين الفقرات.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc10/mimo-heavy-1123/","c":"apps","i":"🎤","t":["فعالية","فقرات","توقيت"],"l":"معاينة RUN-OF-SHOW DIRECTOR 🔗"},{"n":"Mimo Museum Visitor Path","d":"رتّب قاعات العرض وارسم خط سير للزائر بين المعروضات.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc10/mimo-heavy-1124/","c":"apps","i":"🏛️","t":["متحف","زوار","قاعات"],"l":"معاينة MUSEUM VISITOR PATH 🔗"},{"n":"Mimo Field Survey Compass","d":"حدد مواقع المسح ونظّم الملاحظات على امتداد خط ميداني.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc10/mimo-heavy-1125/","c":"tools","i":"🧭","t":["مسح","ميدان","ملاحظات"],"l":"معاينة FIELD SURVEY COMPASS 🔗"},{"n":"Mimo Neighborhood Compost Cycle","d":"تابع مخلفات التسميد بين المراحل وخطط دورة جمع للحي.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc10/mimo-heavy-1126/","c":"apps","i":"♻️","t":["سماد","جمع","مجتمع"],"l":"معاينة NEIGHBORHOOD COMPOST CYCLE 🔗"},{"n":"Mimo Stage Blocking Director","d":"وزّع الممثلين على الخشبة وخطط حركتهم بين علامات المشهد.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc10/mimo-heavy-1127/","c":"creative","i":"🎭","t":["مسرح","حركة","خشبة"],"l":"معاينة STAGE BLOCKING DIRECTOR 🔗"},{"n":"Mimo Classroom Lab Layout","d":"رتّب محطات المعمل وخطط حركة آمنة بين أماكن العمل.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc10/mimo-heavy-1128/","c":"apps","i":"🧑‍🏫","t":["فصل","معمل","ترتيب"],"l":"معاينة CLASSROOM LAB LAYOUT 🔗"},{"n":"Mimo Client Review Circle","d":"اجمع جولات المراجعة وصنّف الملاحظات وتابع الموافقة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc10/mimo-heavy-1129/","c":"apps","i":"🔄","t":["عميل","مراجعة","ملاحظات"],"l":"معاينة CLIENT REVIEW CIRCLE 🔗"},{"n":"Mimo Support Ticket Dispatcher","d":"وجّه طلبات الدعم حسب الموضوع والاستعجال للطابور المناسب.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc10/mimo-heavy-1130/","c":"apps","i":"🎫","t":["دعم","تذاكر","فرز"],"l":"معاينة SUPPORT TICKET DISPATCHER 🔗"},{"n":"Mimo Research Link Graph","d":"وصل الأوراق والأسئلة والنتائج في شبكة بحث قابلة للاستكشاف.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc10/mimo-heavy-1131/","c":"tools","i":"🔗","t":["بحث","روابط","نتائج"],"l":"معاينة RESEARCH LINK GRAPH 🔗"},{"n":"Mimo Small Shop Stock Flow","d":"تابع دخول وخروج البضاعة من مخزون متجر صغير.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc10/mimo-heavy-1132/","c":"apps","i":"🛍️","t":["متجر","مخزون","حركة"],"l":"معاينة SMALL SHOP STOCK FLOW 🔗"},{"n":"Mimo Bike Elevation Planner","d":"قارن ارتفاعات طريق الدراجة وصعوده ونقاط الاستراحة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc10/mimo-heavy-1133/","c":"apps","i":"🚲","t":["دراجة","مسار","ارتفاع"],"l":"معاينة BIKE ELEVATION PLANNER 🔗"},{"n":"Mimo Community Resource Mesh","d":"اربط الموارد المحلية بالخدمات وسهّل مسار الإحالة بينها.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc10/mimo-heavy-1134/","c":"apps","i":"🏘️","t":["مجتمع","موارد","خدمات"],"l":"معاينة COMMUNITY RESOURCE MESH 🔗"},{"n":"Mimo Workshop Slot Planner","d":"وزّع جلسات الورشة وراجع سعة الغرف خلال الجدول.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc10/mimo-heavy-1135/","c":"apps","i":"🧰","t":["ورش","مواعيد","غرف"],"l":"معاينة WORKSHOP SLOT PLANNER 🔗"},{"n":"Mimo Archive Box Navigator","d":"فهرس صناديق الأرشيف حسب المجموعة واعرف مكان كل عنصر.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc10/mimo-heavy-1136/","c":"tools","i":"🗃️","t":["أرشيف","فهرسة","مجموعات"],"l":"معاينة ARCHIVE BOX NAVIGATOR 🔗"},{"n":"Mimo Citizen Science Transect","d":"وزّع عينات على خط ميداني وقارن الملاحظات بين أجزائه.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc10/mimo-heavy-1137/","c":"experiments","i":"🔬","t":["عينات","علم","ميدان"],"l":"معاينة CITIZEN SCIENCE TRANSECT 🔗"},{"n":"Mimo Park Trail Signage Planner","d":"حط لافتات إرشاد على مسار الحديقة وراجع وضوح الطريق للزوار.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc10/mimo-heavy-1138/","c":"apps","i":"🌳","t":["حديقة","لافتات","مسارات"],"l":"معاينة PARK TRAIL SIGNAGE PLANNER 🔗"},{"n":"Mimo Equipment Checkout Desk","d":"تابع استعارة المعدات المشتركة ورجوعها خلال يوم الورشة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc10/mimo-heavy-1139/","c":"apps","i":"🧰","t":["معدات","إعارة","ورشة"],"l":"معاينة EQUIPMENT CHECKOUT DESK 🔗"},{"n":"Mimo Co-op Harvest Board","d":"نسّق دفعات الحصاد ومواعيد الاستلام لتعاونية غذائية صغيرة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc10/mimo-heavy-1140/","c":"apps","i":"🥕","t":["حصاد","تعاونية","استلام"],"l":"معاينة CO-OP HARVEST BOARD 🔗"},{"n":"Mimo Globe Grid Cartographer","d":"حوّل إحداثيات خطوط الطول والعرض لشبكة مسطحة بسيطة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb09/mimo-heavy-1001/","c":"experiments","i":"🌍","t":["خرائط","إحداثيات","إسقاط"],"l":"معاينة GLOBE GRID CARTOGRAPHER 🔗"},{"n":"Mimo Cosmic Distance Composer","d":"حوّل مسافات فلكية لنموذج مصغر بمقياس تختاره.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb09/mimo-heavy-1002/","c":"experiments","i":"🪐","t":["فضاء","مسافات","مقياس"],"l":"معاينة COSMIC DISTANCE COMPOSER 🔗"},{"n":"Mimo Polarity Playground","d":"قارن فروق السالبية بين أزواج القيم اللي تدخلها.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb09/mimo-heavy-1003/","c":"experiments","i":"⚛️","t":["روابط","كيمياء","قيم"],"l":"معاينة POLARITY PLAYGROUND 🔗"},{"n":"Mimo Shape Morph Studio","d":"امزج بين شكلين نقطة بنقطة وشوف المضلع الناتج.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb09/mimo-heavy-1004/","c":"creative","i":"🔺","t":["أشكال","مزج","رسم"],"l":"معاينة SHAPE MORPH STUDIO 🔗"},{"n":"Mimo Leaf Vein Lab","d":"ولّد رسمة عروق متفرعة بإعدادات طول وزاوية.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb09/mimo-heavy-1005/","c":"creative","i":"🍃","t":["نباتات","فروع","توليد"],"l":"معاينة LEAF VEIN LAB 🔗"},{"n":"Mimo Ink Flow Studio","d":"صمم مسار حبر ناعم واضبط الانحناء والسُمك.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb09/mimo-heavy-1006/","c":"creative","i":"🖋️","t":["حبر","مسارات","رسم"],"l":"معاينة INK FLOW STUDIO 🔗"},{"n":"Mimo Kinetic Type Lab","d":"خطط توقيت حركة الكلمات وولّد تأخيرات CSS.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb09/mimo-heavy-1007/","c":"creative","i":"💫","t":["كتابة","حركة","CSS"],"l":"معاينة KINETIC TYPE LAB 🔗"},{"n":"Mimo Playlist Energy Arc","d":"رتب أغانيك حسب مدتها وطاقة كل واحدة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb09/mimo-heavy-1008/","c":"tools","i":"🎧","t":["أغاني","ترتيب","طاقة"],"l":"معاينة PLAYLIST ENERGY ARC 🔗"},{"n":"Mimo Beat Frequency Mixer","d":"قارن ترددين قريبين وقدّر غلاف الخفقان بينهما.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb09/mimo-heavy-1009/","c":"experiments","i":"〰️","t":["تردد","نبضات","صوت"],"l":"معاينة BEAT FREQUENCY MIXER 🔗"},{"n":"Mimo Voice Leading Desk","d":"قارن جذور الكوردات وقدّر أقصر حركة نصفية بينها.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb09/mimo-heavy-1010/","c":"tools","i":"🎼","t":["كوردات","نغمات","انتقال"],"l":"معاينة VOICE LEADING DESK 🔗"},{"n":"Mimo Solar Dial Lab","d":"قدّر زاوية الشمس واتجاه الظل من الموقع والوقت المدخل.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb09/mimo-heavy-1011/","c":"experiments","i":"🌞","t":["شمس","ظل","زاوية"],"l":"معاينة SOLAR DIAL LAB 🔗"},{"n":"Mimo Tide Toy Studio","d":"استكشف منحنى مد وجزر تجريبي من موجتين توافقيتين.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb09/mimo-heavy-1012/","c":"experiments","i":"🌊","t":["مد","جزر","موجات"],"l":"معاينة TIDE TOY STUDIO 🔗"},{"n":"Mimo Truss Sketcher","d":"ارسم هيكل جمالون مثلثي واحسب الأعضاء واللوحات.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb09/mimo-heavy-1013/","c":"experiments","i":"🏗️","t":["هياكل","مثلثات","هندسة"],"l":"معاينة TRUSS SKETCHER 🔗"},{"n":"Mimo Elevator Flow Planner","d":"قدّر حركة المصعد في الساعة حسب سعته وزمنه.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb09/mimo-heavy-1014/","c":"tools","i":"🛗","t":["مصعد","تدفق","تقدير"],"l":"معاينة ELEVATOR FLOW PLANNER 🔗"},{"n":"Mimo Hydraulic Head Lab","d":"قدّر الضغط والطاقة من ارتفاع عمود سائل.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb09/mimo-heavy-1015/","c":"experiments","i":"💦","t":["ضغط","مياه","فيزياء"],"l":"معاينة HYDRAULIC HEAD LAB 🔗"},{"n":"Mimo Lever Torque Desk","d":"قارن قوة الحمل وأذرع الرافعة لتقدير الجهد المثالي.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb09/mimo-heavy-1016/","c":"experiments","i":"🛠️","t":["رافعة","عزم","قوة"],"l":"معاينة LEVER TORQUE DESK 🔗"},{"n":"Mimo Text Complexity Map","d":"حلل تنوع المفردات وطول الكلمات والجمل.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb09/mimo-heavy-1017/","c":"tools","i":"📝","t":["نصوص","مفردات","تحليل"],"l":"معاينة TEXT COMPLEXITY MAP 🔗"},{"n":"Mimo Story Branch Studio","d":"اربط مشاهد الحكاية باختيارات وتفرعات تدخلها.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb09/mimo-heavy-1018/","c":"creative","i":"🌳","t":["حكاية","مشاهد","اختيارات"],"l":"معاينة STORY BRANCH STUDIO 🔗"},{"n":"Mimo Tree Ring Composer","d":"ولّد حلقات نمو زخرفية حسب عدد السنين والتغير.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb09/mimo-heavy-1019/","c":"creative","i":"🪵","t":["حلقات","شجرة","نمط"],"l":"معاينة TREE RING COMPOSER 🔗"},{"n":"Mimo Spiral Plot Studio","d":"ارسم حلزونًا لوغاريتميًا واضبط دوراته ومعدل نموه.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb09/mimo-heavy-1020/","c":"creative","i":"🌀","t":["حلزون","منحنيات","رسم"],"l":"معاينة SPIRAL PLOT STUDIO 🔗"},{"n":"Mimo Raymarch","d":"رسم ثلاثي الأبعاد بحساب مسافة الشكل لكل شعاع، بثلاث أشكال وإضاءة محسوبة بالكامل في المتصفح.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-ha05/mimo-heavy-1144/","c":"creative","i":"🧊","t":["ثلاثي","شعاع","إضاءة"],"l":"معاينة RAYMARCH 🔗"},{"n":"Mimo Pixel Sort","d":"فرز بيكسل حسب السطوع على صفوف أو أعمدة، بعتبة بتحدد الصفوف اللي بتتفزر.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-ha05/mimo-heavy-1146/","c":"creative","i":"🖼️","t":["فرز","بيكسل","سطوع"],"l":"معاينة PIXEL SORT 🔗"},{"n":"Mimo Type Rain","d":"مطر حروف عربية بسرعات مختلفة وريح بتدفعهم، بحروف بتعيد نفسها من فوق.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-ha05/mimo-heavy-1147/","c":"creative","i":"🔡","t":["حروف","مطر","ريح"],"l":"معاينة TYPE RAIN 🔗"},{"n":"Mimo Voronoi Field Studio","d":"قسّم الشبكة لمناطق حسب أقرب نقطة من نقاط البذور.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb10/mimo-heavy-1021/","c":"creative","i":"🔷","t":["فورونوي","أنماط","نقاط"],"l":"معاينة VORONOI FIELD STUDIO 🔗"},{"n":"Mimo Turing Pattern Lab","d":"استكشف نمط تفاعل وانتشار بمعدلات تغذية وإيقاف تختارها.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb10/mimo-heavy-1022/","c":"experiments","i":"🧪","t":["أنماط","تفاعل","محاكاة"],"l":"معاينة TURING PATTERN LAB 🔗"},{"n":"Mimo Boids Swarm Studio","d":"حاكي حركة سرب صغير وغيّر الانجذاب والتباعد.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb10/mimo-heavy-1023/","c":"experiments","i":"🐦","t":["سرب","حركة","محاكاة"],"l":"معاينة BOIDS SWARM STUDIO 🔗"},{"n":"Mimo NBody Orbit Toy","d":"حاكي ثلاث كتل جاذبة وشوف مساراتها التقريبية.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb10/mimo-heavy-1024/","c":"experiments","i":"🌌","t":["جاذبية","مدارات","محاكاة"],"l":"معاينة NBODY ORBIT TOY 🔗"},{"n":"Mimo Hohmann Transfer Desk","d":"قدّر زمن ودفعات انتقال هوهمان بين مدارين دائريين.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb10/mimo-heavy-1025/","c":"experiments","i":"🚀","t":["مدارات","انتقال","فضاء"],"l":"معاينة HOHMANN TRANSFER DESK 🔗"},{"n":"Mimo Induction Coil Lab","d":"قدّر الجهد المستحث من عدد اللفات وتغير الفيض والزمن.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb10/mimo-heavy-1026/","c":"experiments","i":"🧲","t":["حث","ملف","كهرباء"],"l":"معاينة INDUCTION COIL LAB 🔗"},{"n":"Mimo Logic Network Studio","d":"قيّم سلسلة بوابات منطقية من مدخلات ثنائية.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb10/mimo-heavy-1027/","c":"tools","i":"🔌","t":["منطق","بوابات","برمجة"],"l":"معاينة LOGIC NETWORK STUDIO 🔗"},{"n":"Mimo Stream Graph Planner","d":"قارن مجموع فئات متعددة عبر نقاط زمنية.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb10/mimo-heavy-1028/","c":"tools","i":"📊","t":["تدفق","بيانات","مخططات"],"l":"معاينة STREAM GRAPH PLANNER 🔗"},{"n":"Mimo Supply Path Planner","d":"اعثر على أقصر مسار بين عقد شبكة الإمداد.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb10/mimo-heavy-1029/","c":"tools","i":"🚚","t":["مسارات","إمداد","شبكات"],"l":"معاينة SUPPLY PATH PLANNER 🔗"},{"n":"Mimo Risk Matrix Builder","d":"رتب المخاطر حسب احتمالية الحدوث وتأثيرها.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb10/mimo-heavy-1030/","c":"tools","i":"⚠️","t":["مخاطر","تأثير","ترتيب"],"l":"معاينة RISK MATRIX BUILDER 🔗"},{"n":"Mimo Survey Flow Editor","d":"اربط أسئلة الاستبيان بتفرعاتها واعرض تسلسلها.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb10/mimo-heavy-1031/","c":"apps","i":"📝","t":["استبيان","أسئلة","تفرع"],"l":"معاينة SURVEY FLOW EDITOR 🔗"},{"n":"Mimo Data Quality Lens","d":"افحص القيم الفارغة والتكرار واختلاف النوع في قائمة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb10/mimo-heavy-1032/","c":"tools","i":"🔎","t":["بيانات","جودة","فحص"],"l":"معاينة DATA QUALITY LENS 🔗"},{"n":"Mimo Pivot Table Workshop","d":"لخص السجلات حسب الفئة بعملية جمع أو عد أو متوسط.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb10/mimo-heavy-1033/","c":"tools","i":"🧮","t":["بيانات","جداول","تلخيص"],"l":"معاينة PIVOT TABLE WORKSHOP 🔗"},{"n":"Mimo Formula Stack Lab","d":"احسب تعبيرًا بصيغة postfix وشوف خطوات المكدس.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb10/mimo-heavy-1034/","c":"experiments","i":"➗","t":["معادلات","مكدس","حساب"],"l":"معاينة FORMULA STACK LAB 🔗"},{"n":"Mimo Map Projection Bench","d":"قارن إسقاط ميركاتور والمستطيل المتساوي للإحداثيات.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb10/mimo-heavy-1035/","c":"experiments","i":"🗺️","t":["خرائط","إسقاط","إحداثيات"],"l":"معاينة MAP PROJECTION BENCH 🔗"},{"n":"Mimo Inventory Rhythm Planner","d":"قدّر نقطة إعادة الطلب من المخزون والطلب اليومي.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb10/mimo-heavy-1036/","c":"tools","i":"📦","t":["مخزون","طلب","إعادة طلب"],"l":"معاينة INVENTORY RHYTHM PLANNER 🔗"},{"n":"Mimo Cash Flow Horizon","d":"قدّر الرصيد الجاري من التدفقات الشهرية اللي تدخلها.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb10/mimo-heavy-1037/","c":"tools","i":"💸","t":["تدفق نقدي","رصيد","أشهر"],"l":"معاينة CASH FLOW HORIZON 🔗"},{"n":"Mimo Queue Network Studio","d":"قارن استغلال محطات خدمة متتابعة من معدلات تدخلها.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb10/mimo-heavy-1038/","c":"experiments","i":"⏳","t":["طوابير","محطات","انتظار"],"l":"معاينة QUEUE NETWORK STUDIO 🔗"},{"n":"Mimo Contrast Matrix Studio","d":"اختبر عدة ألوان نص على خلفية مقابل هدف تباين.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb10/mimo-heavy-1039/","c":"apps","i":"🎨","t":["ألوان","تباين","إتاحة"],"l":"معاينة CONTRAST MATRIX STUDIO 🔗"},{"n":"Mimo Font Pairing Bench","d":"قارن حجم العنوان والنص ونسبة المقياس والوزن.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hb10/mimo-heavy-1040/","c":"creative","i":"🔠","t":["خطوط","نسب","تصميم"],"l":"معاينة FONT PAIRING BENCH 🔗"},{"n":"Mimo Lens Optics","d":"عدسة مجمعة أو مفرقة: بعد الصورة والتكبير ونوعها محسوبين من معادلة العدسة، مع الأشعة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-ha06/mimo-heavy-1151/","c":"experiments","i":"🔬","t":["عدسة","بؤري","تكبير"],"l":"معاينة LENS OPTICS 🔗"},{"n":"Mimo Projectile","d":"حركة مقذوف بمقاومة هوا: المدى وأعلى نقطة، وزرار بيجرب الزوايا ويطلع الأبعد.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-ha06/mimo-heavy-1152/","c":"experiments","i":"🎯","t":["رمية","مدى","زاوية"],"l":"معاينة PROJECTILE 🔗"},{"n":"Mimo Graph Search","d":"رسم بياني بأوزان: قارن البحث بالاتساع مع دايكسترا، والمسار والتكلفة بيتحسبوا.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-ha06/mimo-heavy-1154/","c":"experiments","i":"🕸️","t":["رسم","مسار","تكلفة"],"l":"معاينة GRAPH SEARCH 🔗"},{"n":"Mimo Activity Heatmap","d":"خريطة حرارية لسنة كاملة: كل مربع يوم وشدته حجم النشاط، مع الانقطاعات.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-ha06/mimo-heavy-1169/","c":"tools","i":"🗓️","t":["سنة","نشاط","انقطاع"],"l":"معاينة ACTIVITY HEATMAP 🔗"},{"n":"Mimo World Atlas Quest","d":"استكشف خريطة مبسطة وحدد المناطق ووصل الأدلة بتحدي جغرافي.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc07/mimo-heavy-951/","c":"apps","i":"🌍","t":["جغرافيا","خريطة","تعليم"],"l":"معاينة WORLD ATLAS QUEST 🔗"},{"n":"Mimo History Waveform","d":"رتّب أحداث مهمة على خط زمني وشوف كل فترة بتوصل للي بعدها إزاي.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc07/mimo-heavy-952/","c":"apps","i":"🏺","t":["تاريخ","أحداث","خط زمني"],"l":"معاينة HISTORY WAVEFORM 🔗"},{"n":"Mimo Sentence Builder","d":"رتّب كلمات في جملة وشوف تركيبها بيتغير إزاي.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc07/mimo-heavy-953/","c":"apps","i":"🧱","t":["لغة","جمل","تعلم"],"l":"معاينة SENTENCE BUILDER 🔗"},{"n":"Mimo Phrase Bridge","d":"وصل عبارات مفيدة في مسار حوار وكون كتيب عبارات صغير.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc07/mimo-heavy-954/","c":"apps","i":"🌉","t":["عبارات","حوار","لغة"],"l":"معاينة PHRASE BRIDGE 🔗"},{"n":"Mimo Morse Lantern","d":"حوّل رسالة قصيرة لنقط وشرط مورس وشوف فكها قدامك.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc07/mimo-heavy-955/","c":"experiments","i":"🔦","t":["مورس","إشارات","تشفير"],"l":"معاينة MORSE LANTERN 🔗"},{"n":"Mimo Binary Workshop","d":"كوّن بايت من الخانات وشوف نمط الثنائي بيتحول لقيمة مقروءة إزاي.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc07/mimo-heavy-956/","c":"experiments","i":"💾","t":["ثنائي","برمجة","بتات"],"l":"معاينة BINARY WORKSHOP 🔗"},{"n":"Mimo Logic Escape Room","d":"حل تسلسل من إشارات وبوابات عشان تلاقي مخرج الغرفة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc07/mimo-heavy-957/","c":"games","i":"🚪","t":["منطق","ألغاز","إشارات"],"l":"معاينة LOGIC ESCAPE ROOM 🔗"},{"n":"Mimo Fraction Kitchen","d":"قسّم وصفة لأجزاء وقارن حصص كل واحد في طبق مشترك.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc07/mimo-heavy-958/","c":"apps","i":"🥧","t":["كسور","وصفات","رياضيات"],"l":"معاينة FRACTION KITCHEN 🔗"},{"n":"Mimo Coordinate Trek","d":"ارسم طريق على مستوى الإحداثيات واتبع النقاط بالترتيب.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc07/mimo-heavy-959/","c":"experiments","i":"📍","t":["إحداثيات","مسارات","رياضيات"],"l":"معاينة COORDINATE TREK 🔗"},{"n":"Mimo Times Table Tower","d":"رصّ نواتج الضرب في برج واكتشف الناتج اللي بعده.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc07/mimo-heavy-960/","c":"games","i":"🗼","t":["ضرب","رياضيات","تعلم"],"l":"معاينة TIMES TABLE TOWER 🔗"},{"n":"Mimo Equation Launch","d":"وازن المعادلة كأنها حمولة صاروخ وحل قيمة المجهول.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc07/mimo-heavy-961/","c":"experiments","i":"🚀","t":["معادلات","رياضيات","توازن"],"l":"معاينة EQUATION LAUNCH 🔗"},{"n":"Mimo Periodic Explorer","d":"تصفح شبكة عناصر مبسطة واكتشف عائلاتها من ترتيبها.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc07/mimo-heavy-962/","c":"experiments","i":"⚛️","t":["عناصر","كيمياء","علوم"],"l":"معاينة PERIODIC EXPLORER 🔗"},{"n":"Mimo Reaction Balancer","d":"حط أعداد الذرات على الجانبين ووازن معادلة كيميائية مبسطة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc07/mimo-heavy-963/","c":"experiments","i":"🧪","t":["تفاعلات","ذرات","كيمياء"],"l":"معاينة REACTION BALANCER 🔗"},{"n":"Mimo Food Web Studio","d":"وصل الكائنات في شبكة غذائية وتابع اتجاه انتقال الطاقة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc07/mimo-heavy-964/","c":"experiments","i":"🕸️","t":["غذاء","كائنات","بيئة"],"l":"معاينة FOOD WEB STUDIO 🔗"},{"n":"Mimo Anatomy Explorer","d":"استكشف خريطة جسم مبسطة واختار منطقة عشان تتبع أجهزة مرتبطة بيها.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc07/mimo-heavy-965/","c":"experiments","i":"🫀","t":["جسم","أجهزة","علوم"],"l":"معاينة ANATOMY EXPLORER 🔗"},{"n":"Mimo Moon Phase Lab","d":"قدّم دورة القمر وقارن شكل الجزء المضيء في كل طور.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc07/mimo-heavy-966/","c":"experiments","i":"🌙","t":["قمر","فضاء","أطوار"],"l":"معاينة MOON PHASE LAB 🔗"},{"n":"Mimo Strata Story","d":"كوّن طبقات أرضية وحط حفريات على خط الزمن الجيولوجي.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc07/mimo-heavy-967/","c":"experiments","i":"🪨","t":["صخور","حفريات","جيولوجيا"],"l":"معاينة STRATA STORY 🔗"},{"n":"Mimo Cloud Classifier","d":"رتّب أشكال السحب حسب شكلها وارتفاعها في ساحة تعليمية صغيرة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc07/mimo-heavy-968/","c":"experiments","i":"☁️","t":["سحب","طقس","تعلم"],"l":"معاينة CLOUD CLASSIFIER 🔗"},{"n":"Mimo Map Projection Lab","d":"قارن تمدد شبكة الكرة الأرضية لما تفردها على خريطة مسطحة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc07/mimo-heavy-969/","c":"experiments","i":"🗺️","t":["خرائط","إسقاط","جغرافيا"],"l":"معاينة MAP PROJECTION LAB 🔗"},{"n":"Mimo Interval Ear Trainer","d":"قارن نغمتين وحدد المسافة بينهما في تمرين استماع مرئي.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc07/mimo-heavy-970/","c":"apps","i":"🎼","t":["موسيقى","نغمات","أذن"],"l":"معاينة INTERVAL EAR TRAINER 🔗"},{"n":"Mimo Tuning Fork Bench","d":"اضبط وتر على نغمة مرجعية وراقب فرق الطبقة على المؤشر.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc07/mimo-heavy-971/","c":"apps","i":"🎵","t":["نغمات","ضبط","موسيقى"],"l":"معاينة TUNING FORK BENCH 🔗"},{"n":"Mimo Rhythm Ear Trainer","d":"اسمع نبضات قصيرة وردد النبرات على شبكة الإيقاع.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc07/mimo-heavy-972/","c":"games","i":"🥁","t":["إيقاع","استماع","موسيقى"],"l":"معاينة RHYTHM EAR TRAINER 🔗"},{"n":"Mimo Typing Skyline","d":"اكتب فقرة قصيرة وشوف كلماتك وهي بتبني أفق متصاعد.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc07/mimo-heavy-973/","c":"games","i":"⌨️","t":["طباعة","سرعة","كلمات"],"l":"معاينة TYPING SKYLINE 🔗"},{"n":"Mimo Memory Tiles","d":"اكشف أزواج الرموز المتطابقة وسجل كل تطابق على اللوحة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc07/mimo-heavy-974/","c":"games","i":"🃏","t":["ذاكرة","مطابقة","ألغاز"],"l":"معاينة MEMORY TILES 🔗"},{"n":"Mimo Code Flow Academy","d":"وصل لبنات كود صغيرة وتابع ترتيب تنفيذها في التدفق.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-hc07/mimo-heavy-975/","c":"experiments","i":"🧑‍💻","t":["برمجة","تدفق","تعليم"],"l":"معاينة CODE FLOW ACADEMY 🔗"}];
const FALLBACK_AT = '2026-12-11';


/* ===== assets/js/projects.js ===== */
/* ============================================================
   projects — reads the live portfolio, caches it, indexes it
   ============================================================ */

const CACHE_KEY = 'projects';
const TTL = 6 * 60 * 60 * 1000;

const state = {
  list: [],
  source: 'loading',
  fetchedAt: 0,
  counts: {},
  indexBuilt: false,
};

/* ---------- parsing ---------- */
function parsePortfolio(html) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const cards = Array.from(doc.querySelectorAll('.project-card'));
  const out = [];
  const seen = new Set();
  for (const card of cards) {
    const link = card.querySelector('a[href]');
    const head = card.querySelector('h2');
    if (!link || !head) continue;
    const url = link.getAttribute('href');
    if (!url || seen.has(url)) continue;
    seen.add(url);
    const ico = (card.querySelector('.ico')?.textContent || '').trim();
    const desc = (card.querySelector('p')?.textContent || '').trim();
    const tags = Array.from(card.querySelectorAll('.tags span'))
      .map((s) => s.textContent.trim())
      .filter(Boolean)
      .slice(0, 4);
    out.push({
      n: head.textContent.trim(),
      d: desc,
      u: url,
      c: card.getAttribute('data-cat') || 'apps',
      i: ico,
      t: tags,
      l: (link.textContent || '').trim(),
    });
  }
  return out;
}

/* ---------- indexing ---------- */
function buildIndex(list) {
  const counts = {};
  for (const p of list) {
    p._n = norm(p.n);
    p._d = norm(p.d);
    p._t = norm((p.t || []).join(' '));
    p._c = norm(catOf(p.c).label + ' ' + p.c);
    p._s = p._n + ' ' + p._d + ' ' + p._t + ' ' + p._c;
    counts[p.c] = (counts[p.c] || 0) + 1;
  }
  state.counts = counts;
  state.indexBuilt = true;
}

/* ---------- loading ---------- */
async function loadProjects({ force = false } = {}) {
  const cached = store.get(CACHE_KEY);
  const fresh = cached && Date.now() - (cached.at || 0) < TTL;

  if (cached?.list?.length && fresh && !force) {
    apply(cached.list, 'cache', cached.at);
    refreshInBackground();
    return state;
  }

  if (cached?.list?.length && !force) {
    apply(cached.list, 'cache', cached.at);
  }

  try {
    await fetchLive();
  } catch (err) {
    console.warn('[projects] live fetch failed, using snapshot:', err?.message || err);
    if (!state.list.length) apply((window.MIMO_PROJECTS && window.MIMO_PROJECTS.length) ? window.MIMO_PROJECTS : FALLBACK_PROJECTS, 'snapshot', 0);
  }
  return state;
}

async function fetchLive() {
  const res = await fetch(PORTFOLIO_URL, { cache: 'no-store', credentials: 'omit' });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const html = await res.text();
  const list = parsePortfolio(html);
  if (list.length < 10) throw new Error('portfolio parse returned ' + list.length);
  apply(list, 'live', Date.now());
  store.set(CACHE_KEY, { at: Date.now(), list });
  return list;
}

let refreshing = false;
async function refreshInBackground() {
  if (refreshing) return;
  refreshing = true;
  try { await fetchLive(); } catch { /* keep cache */ }
  refreshing = false;
}

function apply(list, source, at) {
  state.list = list;
  state.source = source;
  state.fetchedAt = at || Date.now();
  buildIndex(list);
  bus.emit('projects:ready', state);
}

/* ---------- api ---------- */
const getProjects = () => state.list;
const getState = () => state;
const counts = () => state.counts;
const total = () => state.list.length;
const sourceLabel = () =>
  state.source === 'live' ? 'المعرض المباشر' : state.source === 'cache' ? 'نسخة محفوظة' : 'نسخة داخلية';

function byCategory(cat) {
  if (!cat || cat === 'all') return state.list;
  return state.list.filter((p) => p.c === cat);
}

function search(query, limit = 0) {
  const tokens = norm(query).split(' ').filter(Boolean);
  if (!tokens.length) {
    return limit ? state.list.slice(0, limit) : state.list.slice();
  }
  const hits = [];
  for (const p of state.list) {
    let score = 0;
    let ok = true;
    for (const t of tokens) {
      if (p._n.includes(t)) score += p._n.startsWith(t) ? 14 : 9;
      else if (p._t.includes(t)) score += 6;
      else if (p._d.includes(t)) score += 4;
      else if (p._c.includes(t)) score += 2;
      else { ok = false; break; }
    }
    if (ok) hits.push({ p, score });
  }
  hits.sort((a, b) => b.score - a.score);
  const out = hits.map((h) => h.p);
  return limit ? out.slice(0, limit) : out;
}

function findProject(query) {
  const q = norm(query);
  if (!q) return null;
  const exact = state.list.find((p) => p._n === q);
  if (exact) return exact;
  const starts = state.list.find((p) => p._n.startsWith(q));
  if (starts) return starts;
  return search(query, 1)[0] || null;
}

const summary = () => `${fmt(total())} مشروع · ${sourceLabel()}`;


/* ===== assets/js/sigil.js ===== */
/* ============================================================
   sigil — deterministic generated art for every project
   same project always draws the same constellation
   ============================================================ */

const cache = new Map();
const LIMIT = 320;

function hexToRgb(hex) {
  const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex.trim());
  if (!m) return [255, 71, 87];
  return [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)];
}
const rgba = (rgb, a) => `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${a})`;

function render(project, w, h, dpr) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(w * dpr));
  canvas.height = Math.max(1, Math.round(h * dpr));
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  ctx.scale(dpr, dpr);

  const seed = hash(project.u || project.n || 'mimo');
  const rand = rng(seed);
  const cat = catOf(project.c);
  const rgb = hexToRgb(cat.color);

  /* base */
  const bg = ctx.createLinearGradient(0, 0, w * 0.4, h);
  bg.addColorStop(0, '#0c0c10');
  bg.addColorStop(0.55, '#0a0a0d');
  bg.addColorStop(1, rgba(rgb, 0.16));
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  /* glow */
  const gx = w * (0.25 + rand() * 0.55);
  const gy = h * (0.3 + rand() * 0.5);
  const glow = ctx.createRadialGradient(gx, gy, 0, gx, gy, Math.max(w, h) * 0.6);
  glow.addColorStop(0, rgba(rgb, 0.34));
  glow.addColorStop(0.5, rgba(rgb, 0.08));
  glow.addColorStop(1, rgba(rgb, 0));
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);

  /* fine grid */
  ctx.strokeStyle = 'rgba(255,255,255,.035)';
  ctx.lineWidth = 1;
  const step = 14;
  ctx.beginPath();
  for (let x = 0; x < w; x += step) { ctx.moveTo(x + 0.5, 0); ctx.lineTo(x + 0.5, h); }
  for (let y = 0; y < h; y += step) { ctx.moveTo(0, y + 0.5); ctx.lineTo(w, y + 0.5); }
  ctx.stroke();

  /* orbit arcs */
  const cx = w * (0.5 + (rand() - 0.5) * 0.3);
  const cy = h * (0.72 + rand() * 0.2);
  const rings = 2 + Math.floor(rand() * 2);
  for (let i = 0; i < rings; i++) {
    const r = (h * 0.45) * (1 + i * 0.42);
    ctx.beginPath();
    ctx.arc(cx, cy, r, Math.PI * (1.02 + rand() * 0.12), Math.PI * (1.86 + rand() * 0.1));
    ctx.strokeStyle = rgba(rgb, 0.34 - i * 0.08);
    ctx.lineWidth = 1.1;
    ctx.stroke();
  }

  /* constellation */
  const nodes = 4 + Math.floor(rand() * 4);
  const pts = [];
  for (let i = 0; i < nodes; i++) {
    pts.push([w * (0.08 + rand() * 0.84), h * (0.12 + rand() * 0.76)]);
  }
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.strokeStyle = 'rgba(255,255,255,.18)';
  ctx.lineWidth = 1;
  ctx.stroke();
  pts.forEach(([x, y], i) => {
    const r = i === 0 ? 2.6 : 1.3 + rand() * 1.2;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = i === 0 ? '#fff' : rgba(rgb, 0.85);
    ctx.fill();
    if (i === 0) {
      ctx.beginPath();
      ctx.arc(x, y, 6.5, 0, Math.PI * 2);
      ctx.strokeStyle = rgba(rgb, 0.45);
      ctx.stroke();
    }
  });

  /* dust */
  for (let i = 0; i < 26; i++) {
    const x = rand() * w;
    const y = rand() * h;
    ctx.fillStyle = `rgba(255,255,255,${0.05 + rand() * 0.22})`;
    ctx.fillRect(x, y, 1, 1);
  }

  /* signature glyph */
  const letter = (project.n || 'M').trim().charAt(0);
  if (letter) {
    ctx.save();
    ctx.font = `900 ${Math.round(h * 0.72)}px Cairo, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(255,255,255,.055)';
    ctx.fillText(letter, w * 0.5, h * 0.52);
    ctx.restore();
  }

  /* horizon line */
  const line = ctx.createLinearGradient(0, 0, w, 0);
  line.addColorStop(0, rgba(rgb, 0));
  line.addColorStop(0.5, rgba(rgb, 0.8));
  line.addColorStop(1, rgba(rgb, 0));
  ctx.fillStyle = line;
  ctx.fillRect(0, h - 1.5, w, 1.5);

  return canvas;
}

function artFor(project, w, h, dpr) {
  const key = `${project.u || project.n}|${Math.round(w)}x${Math.round(h)}@${dpr}`;
  let art = cache.get(key);
  if (!art) {
    art = render(project, w, h, dpr);
    if (cache.size > LIMIT) {
      const first = cache.keys().next().value;
      cache.delete(first);
    }
    cache.set(key, art);
  }
  return art;
}

/** paint generated art into a canvas element at its CSS size */
function paint(canvas, project, cssW, cssH) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const art = artFor(project, cssW, cssH, dpr);
  if (canvas.width !== art.width || canvas.height !== art.height) {
    canvas.width = art.width;
    canvas.height = art.height;
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(art, 0, 0);
}

function clearSigilCache() { cache.clear(); }


/* ===== assets/js/windows.js ===== */
/* ============================================================
   windows — the window manager
   ============================================================ */

const ICO = {
  min: '<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M2.5 6h7"/></svg>',
  max: '<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="2.4" y="2.4" width="7.2" height="7.2" rx="1.4"/></svg>',
  close: '<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="m3 3 6 6M9 3l-6 6"/></svg>',
};

class WindowManager {
  constructor(layer, stage) {
    this.layer = layer;
    this.stage = stage;
    this.wins = new Map();
    this.z = 20;
    this.activeId = null;
    this.onChange = () => {};
    this._bound = false;
    window.addEventListener('resize', () => this.relayout());
    window.addEventListener('orientationchange', () => setTimeout(() => this.relayout(), 250));
  }

  get count() { return this.wins.size; }
  isOpen(id) { return this.wins.has(id); }

  open(app, opts = {}) {
    if (this.wins.has(app.id)) {
      const rec = this.wins.get(app.id);
      if (rec.minimized) this.unminimize(app.id);
      this.focus(app.id);
      if (opts.rerender && rec.handle.rerender) rec.handle.rerender(opts);
      return rec.handle;
    }

    const mobile = isMobile();
    const rect = this.stage.getBoundingClientRect();
    const maxW = Math.max(300, rect.width - 16);
    const maxH = Math.max(260, rect.height - 16);
    const w = Math.min(app.w || 820, maxW);
    const h = Math.min(app.h || 580, maxH);
    const n = this.wins.size;
    const left = mobile ? 0 : clamp((rect.width - w) / 2 + ((n % 5) - 2) * 42, 8, rect.width - w - 8);
    const top = mobile ? 0 : clamp((rect.height - h) / 2 + ((n % 5) - 2) * 26, 8, rect.height - h - 8);

    const win = el('section', { class: 'win', 'data-app': app.id, role: 'dialog', 'aria-label': app.title });
    if (!mobile) {
      win.style.left = left + 'px';
      win.style.top = top + 'px';
      win.style.width = w + 'px';
      win.style.height = h + 'px';
    }

    const bar = el('header', { class: 'win-bar' },
      el('span', { class: 'win-glyph', html: app.icon || '' }),
      el('b', { class: 'win-title', text: app.title }),
      el('span', { class: 'win-sub', text: app.sub || '' }),
      el('div', { class: 'win-ctl' },
        el('button', { type: 'button', 'data-a': 'min', 'aria-label': 'تصغير', html: ICO.min }),
        el('button', { type: 'button', 'data-a': 'max', 'aria-label': 'تكبير', html: ICO.max }),
        el('button', { type: 'button', 'data-a': 'close', 'aria-label': 'قفل', html: ICO.close }),
      ),
    );
    const body = el('div', { class: 'win-body' });
    const grip = el('div', { class: 'win-resize', title: 'اسحب لتغيير الحجم' });
    win.append(bar, body, grip);
    this.layer.appendChild(win);

    const rec = {
      id: app.id,
      app,
      node: win,
      body,
      bar,
      minimized: false,
      maxed: false,
      prev: { left, top, w, h },
      handle: null,
    };

    const handle = {
      id: app.id,
      body,
      close: () => this.close(app.id),
      setTitle: (t) => { const n2 = win.querySelector('.win-title'); if (n2) n2.textContent = t; },
      setSub: (t) => { const n2 = win.querySelector('.win-sub'); if (n2) n2.textContent = t; },
      focus: () => this.focus(app.id),
      rerender: () => {
        body.innerHTML = '';
        try { app.render(body, { wm: this, handle, ...opts }); }
        catch (err) { console.error('[app]', app.id, err); body.appendChild(el('div', { class: 'app-pad', text: 'حصل خطأ في تحميل التطبيق.' })); }
      },
    };
    rec.handle = handle;

    bar.addEventListener('pointerdown', (e) => this.startDrag(e, rec));
    bar.addEventListener('dblclick', (e) => { if (!e.target.closest('button') && !isMobile()) this.toggleMax(app.id); });
    bar.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-a]');
      if (!btn) return;
      const a = btn.dataset.a;
      if (a === 'min') this.minimize(app.id);
      if (a === 'max') this.toggleMax(app.id);
      if (a === 'close') this.close(app.id);
    });
    grip.addEventListener('pointerdown', (e) => this.startResize(e, rec));
    win.addEventListener('pointerdown', () => this.focus(app.id), true);

    this.wins.set(app.id, rec);
    handle.rerender();
    this.focus(app.id);
    sound.play('open');
    this.onChange();
    return handle;
  }

  close(id) {
    const rec = this.wins.get(id);
    if (!rec) return;
    try { rec.body.dispatchEvent(new CustomEvent('mimo:destroy')); } catch { /* noop */ }
    rec.node.style.animation = 'none';
    rec.node.style.transition = 'opacity .16s, transform .16s';
    rec.node.style.opacity = '0';
    rec.node.style.transform = 'scale(.97)';
    setTimeout(() => rec.node.remove(), 150);
    this.wins.delete(id);
    if (this.activeId === id) {
      this.activeId = null;
      const next = Array.from(this.wins.values()).filter((r) => !r.minimized).pop();
      if (next) this.focus(next.id);
    }
    sound.play('close');
    bus.emit('window:close', id);
    this.onChange();
  }

  minimize(id) {
    const rec = this.wins.get(id);
    if (!rec) return;
    rec.minimized = true;
    rec.node.classList.add('min');
    if (this.activeId === id) {
      this.activeId = null;
      const next = Array.from(this.wins.values()).filter((r) => !r.minimized && r.id !== id).pop();
      if (next) this.focus(next.id);
    }
    sound.play('snap');
    this.onChange();
  }

  unminimize(id) {
    const rec = this.wins.get(id);
    if (!rec) return;
    rec.minimized = false;
    rec.node.classList.remove('min');
    this.onChange();
  }

  toggleMax(id) {
    const rec = this.wins.get(id);
    if (!rec || isMobile()) return;
    const rect = this.stage.getBoundingClientRect();
    if (rec.maxed) {
      rec.maxed = false;
      rec.node.classList.remove('max');
      Object.assign(rec.node.style, {
        left: rec.prev.left + 'px',
        top: rec.prev.top + 'px',
        width: rec.prev.w + 'px',
        height: rec.prev.h + 'px',
      });
    } else {
      rec.prev = {
        left: parseFloat(rec.node.style.left) || 0,
        top: parseFloat(rec.node.style.top) || 0,
        w: rec.node.offsetWidth,
        h: rec.node.offsetHeight,
      };
      rec.maxed = true;
      rec.node.classList.add('max');
      Object.assign(rec.node.style, { left: '4px', top: '4px', width: rect.width - 8 + 'px', height: rect.height - 8 + 'px' });
    }
    sound.play('snap');
    bus.emit('window:resize', id);
  }

  focus(id) {
    const rec = this.wins.get(id);
    if (!rec) return;
    if (this.activeId === id) return;
    this.activeId = id;
    this.z += 1;
    rec.node.style.zIndex = String(this.z);
    for (const [wid, other] of this.wins) other.node.classList.toggle('active', wid === id);
    bus.emit('window:focus', id);
    this.onChange();
  }

  snap(id, side) {
    const rec = this.wins.get(id);
    if (!rec) return;
    const rect = this.stage.getBoundingClientRect();
    const halfW = Math.round(rect.width / 2) - 6;
    const pos = side === 'left'
      ? { left: 4, top: 4, w: halfW, h: rect.height - 8 }
      : { left: halfW + 8, top: 4, w: rect.width - halfW - 12, h: rect.height - 8 };
    rec.maxed = false;
    rec.node.classList.remove('max');
    Object.assign(rec.node.style, { left: pos.left + 'px', top: pos.top + 'px', width: pos.w + 'px', height: pos.h + 'px' });
    sound.play('snap');
    bus.emit('window:resize', id);
  }

  startDrag(e, rec) {
    if (isMobile() || e.button > 0) return;
    if (e.target.closest('button')) return;
    const rect = this.stage.getBoundingClientRect();
    const start = {
      x: e.clientX,
      y: e.clientY,
      left: parseFloat(rec.node.style.left) || rec.node.offsetLeft,
      top: parseFloat(rec.node.style.top) || rec.node.offsetTop,
    };
    if (rec.maxed) return;
    rec.node.classList.add('dragging');
    const bar = rec.bar;
    bar.setPointerCapture?.(e.pointerId);

    const move = (ev) => {
      const nx = clamp(start.left + (ev.clientX - start.x), -rec.node.offsetWidth + 90, rect.width - 90);
      const ny = clamp(start.top + (ev.clientY - start.y), 0, rect.height - 40);
      rec.node.style.left = nx + 'px';
      rec.node.style.top = ny + 'px';
    };
    const up = (ev) => {
      bar.removeEventListener('pointermove', move);
      bar.removeEventListener('pointerup', up);
      bar.removeEventListener('pointercancel', up);
      rec.node.classList.remove('dragging');
      if (ev.clientY < 14) this.toggleMax(rec.id);
      else if (ev.clientX < 18) this.snap(rec.id, 'left');
      else if (ev.clientX > rect.width - 18) this.snap(rec.id, 'right');
    };
    bar.addEventListener('pointermove', move);
    bar.addEventListener('pointerup', up);
    bar.addEventListener('pointercancel', up);
  }

  startResize(e, rec) {
    if (isMobile() || rec.maxed) return;
    e.preventDefault();
    const rect = this.stage.getBoundingClientRect();
    const start = {
      x: e.clientX,
      y: e.clientY,
      w: rec.node.offsetWidth,
      h: rec.node.offsetHeight,
      left: parseFloat(rec.node.style.left) || 0,
      top: parseFloat(rec.node.style.top) || 0,
    };
    const grip = rec.node.querySelector('.win-resize');
    grip.setPointerCapture?.(e.pointerId);
    rec.node.classList.add('dragging');
    const move = (ev) => {
      const w = clamp(start.w + (start.x - ev.clientX), 320, rect.width - start.left - 8);
      const h = clamp(start.h + (ev.clientY - start.y), 240, rect.height - start.top - 8);
      rec.node.style.width = w + 'px';
      rec.node.style.height = h + 'px';
    };
    const up = () => {
      grip.removeEventListener('pointermove', move);
      grip.removeEventListener('pointerup', up);
      rec.node.classList.remove('dragging');
      bus.emit('window:resize', rec.id);
    };
    grip.addEventListener('pointermove', move);
    grip.addEventListener('pointerup', up);
  }

  relayout() {
    const rect = this.stage.getBoundingClientRect();
    if (isMobile()) return;
    for (const rec of this.wins.values()) {
      if (rec.maxed) {
        Object.assign(rec.node.style, { left: '4px', top: '4px', width: rect.width - 8 + 'px', height: rect.height - 8 + 'px' });
        continue;
      }
      const w = Math.min(rec.node.offsetWidth, rect.width - 16);
      const h = Math.min(rec.node.offsetHeight, rect.height - 16);
      const left = clamp(parseFloat(rec.node.style.left) || 0, 4, Math.max(4, rect.width - w - 4));
      const top = clamp(parseFloat(rec.node.style.top) || 0, 4, Math.max(4, rect.height - h - 4));
      Object.assign(rec.node.style, { left: left + 'px', top: top + 'px', width: w + 'px', height: h + 'px' });
      bus.emit('window:resize', rec.id);
    }
  }

  closeAll() {
    for (const id of Array.from(this.wins.keys())) this.close(id);
  }
}


/* ===== assets/js/apps/archive.js ===== */
/* ============================================================
   archive app — virtualised grid over every project
   ============================================================ */

const SORTS = [
  { id: 'portfolio', label: 'ترتيب المعرض' },
  { id: 'name', label: 'الاسم أ → ي' },
  { id: 'cat', label: 'بالتصنيف' },
];

function renderArchive(body, ctx) {
  const state = { q: '', cat: 'all', sort: 'portfolio', mode: 'grid' };
  let items = [];
  let cols = 1;
  let rowH = 186;
  let cardW = 240;
  const GAP = 12;
  const PAD = 12;
  const rendered = new Map();

  const root = el('div', { class: 'app archive' });
  const input = el('input', { type: 'search', placeholder: 'ابحث باسم المشروع أو الوصف أو التصنيف…', 'aria-label': 'بحث في المشاريع', autocomplete: 'off' });
  const countEl = el('span', { class: 'ar-n', text: '—' });
  const chips = el('div', { class: 'ar-chips' });
  const sortBtn = el('button', { class: 'chip', type: 'button', title: 'ترتيب' }, '⇅ ', el('span', { text: SORTS[0].label }));
  const viewBtn = el('button', { class: 'chip', type: 'button', title: 'شكل العرض' }, '▦ شبكة');
  const tools = el('div', { class: 'ar-tools' },
    el('label', { class: 'ar-search' },
      el('span', { html: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>' }),
      input, countEl),
    chips,
    el('div', { class: 'ar-right' }, sortBtn, viewBtn),
  );
  const scroller = el('div', { class: 'ar-scroll' });
  const inner = el('div', { class: 'ar-inner' });
  const empty = el('div', { class: 'ar-empty' }, el('div', {}, 'مفيش نتائج للبحث ده.', el('br'), el('span', { class: 'mini', text: 'جرّب كلمة تانية أو اختار تصنيف مختلف.' })));
  scroller.appendChild(inner);
  root.append(tools, scroller, empty);
  body.appendChild(root);

  /* ---------- chips ---------- */
  function buildChips() {
    const c = counts();
    chips.innerHTML = '';
    for (const [key, meta] of Object.entries(CATS)) {
      const n = key === 'all' ? total() : (c[key] || 0);
      if (key !== 'all' && !n) continue;
      const chip = el('button', { class: 'chip' + (state.cat === key ? ' on' : ''), type: 'button', 'data-cat': key },
        `${meta.emoji} ${meta.label} `, el('b', { text: fmt(n) }));
      chip.addEventListener('click', () => {
        state.cat = key;
        sound.play('tap');
        buildChips();
        refresh(true);
      });
      chips.appendChild(chip);
    }
  }

  /* ---------- data ---------- */
  function computeItems() {
    let list = state.q ? search(state.q) : getProjects().slice();
    if (state.cat !== 'all') list = list.filter((p) => p.c === state.cat);
    if (state.sort === 'name') list.sort((a, b) => a.n.localeCompare(b.n, 'ar'));
    else if (state.sort === 'cat') {
      list.sort((a, b) => (a.c === b.c ? a.n.localeCompare(b.n, 'ar') : a.c.localeCompare(b.c)));
    }
    return list;
  }

  function measure() {
    const w = scroller.clientWidth || root.clientWidth || 360;
    if (state.mode === 'list') {
      cols = 1;
      rowH = 88;
      cardW = w - PAD * 2;
    } else {
      const minW = w < 480 ? 148 : w < 720 ? 176 : 236;
      cols = Math.max(1, Math.floor((w - PAD * 2 + GAP) / (minW + GAP)));
      cardW = Math.floor((w - PAD * 2 - GAP * (cols - 1)) / cols);
      rowH = w < 480 ? 178 : 190;
    }
  }

  function layout() {
    measure();
    const rows = Math.ceil(items.length / cols);
    inner.style.height = Math.max(rows * rowH, 10) + 'px';
    for (const [idx, node] of rendered) place(node, idx);
    paintWindow(true);
  }

  function place(node, idx) {
    const row = Math.floor(idx / cols);
    const col = idx % cols;
    node.style.width = cardW + 'px';
    node.style.height = (rowH - GAP) + 'px';
    node.style.top = row * rowH + 'px';
    node.style.left = PAD + (cols - 1 - col) * (cardW + GAP) + 'px';
  }

  function cardFor(project, idx) {
    const cat = catOf(project.c);
    const node = el('article', { class: 'acard', role: 'button', tabindex: '0', 'aria-label': project.n });
    node.innerHTML = `
      <div class="sig"><canvas aria-hidden="true"></canvas>
        <span class="ico-emoji">${escapeHtml(project.i || cat.emoji)}</span>
        <span class="cat">MIMO</span>
      </div>
      <div class="body">
        <h3>${state.q ? highlight(project.n, state.q) : escapeHtml(project.n)}</h3>
        <p>${escapeHtml(project.d || '')}</p>
        <div class="tags"><span class="cattag">${escapeHtml(cat.label)}</span>${(project.t || []).slice(0, 2).map((t) => `<span>${escapeHtml(t)}</span>`).join('')}</div>
      </div>`;
    const canvas = node.querySelector('canvas');
    const sig = node.querySelector('.sig');
    const drawIt = () => {
      const w = sig.clientWidth || cardW;
      const h = sig.clientHeight || 88;
      if (w > 0 && h > 0) paint(canvas, project, w, h);
    };
    requestAnimationFrame(drawIt);
    node.addEventListener('click', () => {
      sound.play('tap');
      openProject(ctx.wm, project);
    });
    node.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openProject(ctx.wm, project); }
    });
    node.addEventListener('pointerenter', () => sound.play('hover'));
    place(node, idx);
    return node;
  }

  function paintWindow(force) {
    const st = scroller.scrollTop;
    const h = scroller.clientHeight || 400;
    const firstRow = Math.max(0, Math.floor(st / rowH) - 1);
    const lastRow = Math.min(Math.ceil(items.length / cols) - 1, Math.ceil((st + h) / rowH) + 1);
    const from = firstRow * cols;
    const to = Math.min(items.length - 1, (lastRow + 1) * cols - 1);
    const keep = new Set();

    for (let i = from; i <= to; i++) {
      const project = items[i];
      if (!project) continue;
      keep.add(i);
      let node = rendered.get(i);
      if (!node || node.dataset.key !== project.u || force) {
        if (node) node.remove();
        node = cardFor(project, i);
        node.dataset.key = project.u;
        rendered.set(i, node);
        inner.appendChild(node);
      }
    }
    for (const [i, node] of Array.from(rendered)) {
      if (!keep.has(i)) { node.remove(); rendered.delete(i); }
    }
    empty.classList.toggle('on', items.length === 0);
  }

  const onScroll = () => {
    if (onScroll._raf) return;
    onScroll._raf = requestAnimationFrame(() => { onScroll._raf = 0; paintWindow(); });
  };
  scroller.addEventListener('scroll', onScroll, { passive: true });

  /* ---------- refresh ---------- */
  function refresh(resetScroll) {
    items = computeItems();
    if (resetScroll) scroller.scrollTop = 0;
    for (const node of rendered.values()) node.remove();
    rendered.clear();
    countEl.textContent = fmt(items.length) + (state.q ? ' نتيجة' : '');
    layout();
  }

  /* ---------- wiring ---------- */
  const onInput = debounce(() => {
    state.q = input.value.trim();
    sound.play('blip');
    refresh(true);
  }, 60);
  input.addEventListener('input', onInput);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { input.value = ''; state.q = ''; refresh(true); }
    if (e.key === 'Enter' && items.length) { openProject(ctx.wm, items[0]); }
  });

  sortBtn.addEventListener('click', () => {
    const i = SORTS.findIndex((s) => s.id === state.sort);
    state.sort = SORTS[(i + 1) % SORTS.length].id;
    sortBtn.querySelector('span').textContent = SORTS.find((s) => s.id === state.sort).label;
    sound.play('tap');
    refresh(true);
  });

  viewBtn.addEventListener('click', () => {
    state.mode = state.mode === 'grid' ? 'list' : 'grid';
    viewBtn.textContent = state.mode === 'grid' ? '▦ شبكة' : '☰ قائمة';
    root.classList.toggle('ar-list', state.mode === 'list');
    sound.play('tap');
    for (const node of rendered.values()) node.remove();
    rendered.clear();
    layout();
  });

  const ro = new ResizeObserver(debounce(() => {
    for (const node of rendered.values()) node.remove();
    rendered.clear();
    layout();
  }, 120));
  ro.observe(scroller);
  body.addEventListener('mimo:destroy', () => ro.disconnect());

  buildChips();
  refresh(true);
  ctx.handle.setSub(`${fmt(total())} مشروع · ${sourceLabel()}`);
  if (!isMobile()) setTimeout(() => input.focus({ preventScroll: true }), 260);
  return { refresh, state };
}


/* ===== assets/js/apps/project.js ===== */
/* ============================================================
   project window — one project, opened as its own window
   ============================================================ */

const ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="14" rx="2.5"/><path d="M3 9h18M8 18v2M16 18v2"/></svg>';

function openProject(wm, project) {
  const cat = catOf(project.c);
  const app = {
    id: 'project:' + project.u,
    title: project.n,
    sub: cat.label,
    icon: ICON,
    w: 560,
    h: 560,
    render(body, ctx) {
      const wrap = el('div', { class: 'pv' });
      const art = el('div', { class: 'pv-art' },
        el('canvas', { 'aria-hidden': 'true' }),
        el('span', { class: 'pv-emoji', text: project.i || cat.emoji }),
        el('span', { class: 'pv-cat', text: cat.label }),
      );
      const actions = el('div', { class: 'pv-acts' },
        el('a', { class: 'btn btn-red btn-sm', href: project.u, target: '_blank', rel: 'noopener' }, 'افتح المشروع ↗'),
        el('button', { class: 'btn btn-sm', type: 'button', onclick: () => {
          copyText(project.u).then((ok) => {
            sound.play(ok ? 'confirm' : 'error');
            toast(ok ? 'اتنسخ لينك المشروع.' : 'المتصفح منع النسخ.');
          });
        } }, 'انسخ اللينك'),
        el('a', { class: 'btn btn-sm', href: PORTFOLIO_URL, target: '_blank', rel: 'noopener' }, 'المعرض'),
      );
      const info = el('div', { class: 'pv-body' },
        el('h2', { text: project.n }),
        el('p', { text: project.d || 'مشروع من أرشيف Mimo.' }),
        el('div', { class: 'pv-tags' },
          ...(project.t || []).map((t) => el('span', { class: 'chip', text: t })),
          el('span', { class: 'chip', text: cat.emoji + ' ' + cat.label }),
        ),
        actions,
        relatedStrip(project, ctx.wm),
        el('div', { class: 'pv-url', text: shortUrl(project.u) }),
      );
      wrap.append(art, info);
      body.appendChild(wrap);
      const canvas = art.querySelector('canvas');
      requestAnimationFrame(() => {
        const r = art.getBoundingClientRect();
        if (r.width && r.height) paint(canvas, project, r.width, r.height);
      });
    },
  };
  return wm.open(app);
}

function shortUrl(u) {
  try {
    const url = new URL(u);
    const parts = url.pathname.split('/').filter(Boolean);
    return url.host + '/…/' + (parts[parts.length - 2] || parts[parts.length - 1] || '') + '/';
  } catch { return u; }
}

function relatedStrip(project, wm) {
  const peers = getProjects().filter((p) => p.c === project.c && p.u !== project.u).slice(0, 5);
  if (!peers.length) return el('span');
  return el('div', { class: 'pv-related' },
    el('b', { text: 'من نفس التصنيف' }),
    ...peers.map((p) => el('button', {
      class: 'chip', type: 'button', title: p.n,
      onclick: () => openProject(wm, p),
    }, p.n)),
  );
}


/* ===== assets/js/apps/starmap.js ===== */
/* ============================================================
   star map — every project as a star in its category cluster
   ============================================================ */

const BASE_SCALE = 0.5;

function renderStarmap(body, ctx) {
  const narrow = window.innerWidth < 760;
  const WORLD = narrow ? { w: 1300, h: 1800 } : { w: 2600, h: 1700 };
  const root = el('div', { class: 'sm' });
  const canvas = el('canvas', { 'aria-label': 'خريطة المشاريع' });
  const tip = el('div', { class: 'sm-tip' });
  const hint = el('div', { class: 'sm-hint', text: 'اسحب للتحريك · عجلة للتقريب · دوس على نجمة' });
  const legend = el('div', { class: 'sm-legend' }, el('b', { text: 'المجموعات النجمية' }));
  root.append(canvas, tip, hint, legend);
  body.appendChild(root);

  const projects = getProjects();
  const cats = Object.keys(CATS).filter((k) => k !== 'all');
  const counts = {};
  for (const p of projects) counts[p.c] = (counts[p.c] || 0) + 1;
  const active = cats.filter((c) => counts[c]);
  for (const key of active) {
    const meta = catOf(key);
    legend.appendChild(el('span', {},
      el('i', { style: { background: meta.color, boxShadow: `0 0 8px ${meta.color}` } }),
      `${meta.label} · ${fmt(counts[key])}`));
  }

  /* ---------- layout ---------- */
  const centers = {};
  if (narrow) {
    const cols = 2;
    const rows = Math.max(1, Math.ceil(active.length / cols));
    active.forEach((key, i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      centers[key] = {
        x: WORLD.w * (col === 0 ? 0.28 : 0.72),
        y: WORLD.h * ((row + 0.5) / rows),
      };
    });
  } else {
    active.forEach((key, i) => {
      const ang = (i / active.length) * Math.PI * 2 - Math.PI / 2;
      centers[key] = {
        x: WORLD.w / 2 + Math.cos(ang) * WORLD.w * 0.29,
        y: WORLD.h / 2 + Math.sin(ang) * WORLD.h * 0.29,
      };
    });
  }

  const nodes = [];
  const groups = new Map();
  for (const key of active) {
    const list = projects.filter((p) => p.c === key);
    const center = centers[key];
    const radius = 60 + Math.sqrt(list.length) * 20;
    const rand = rng(hash(key + list.length));
    list.forEach((p, i) => {
      const t = i + 0.5;
      const ang = t * 2.399963 + rand() * 0.4;
      const r = radius * Math.sqrt(t / list.length) * (0.72 + rand() * 0.34);
      const node = {
        p,
        x: center.x + Math.cos(ang) * r,
        y: center.y + Math.sin(ang) * r * 0.82,
        c: catOf(p.c),
        big: rand() > 0.9,
      };
      nodes.push(node);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(node);
    });
  }

  /* cluster geometry: radius + label anchor */
  const clusters = active.map((key) => {
    const list = groups.get(key) || [];
    let maxR = 60;
    let minY = Infinity;
    for (const n of list) {
      maxR = Math.max(maxR, Math.hypot(n.x - centers[key].x, n.y - centers[key].y));
      minY = Math.min(minY, n.y);
    }
    return { key, center: centers[key], radius: maxR + 16, labelY: Math.min(minY, centers[key].y - maxR) - 20 };
  });

  /* view bounds so labels are always visible */
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const n of nodes) {
    minX = Math.min(minX, n.x); maxX = Math.max(maxX, n.x);
    minY = Math.min(minY, n.y); maxY = Math.max(maxY, n.y);
  }
  for (const c of clusters) {
    minX = Math.min(minX, c.center.x - c.radius); maxX = Math.max(maxX, c.center.x + c.radius);
    minY = Math.min(minY, c.labelY - 26); maxY = Math.max(maxY, c.center.y + c.radius);
  }
  minX = Math.min(minX, WORLD.w / 2 - 90); maxX = Math.max(maxX, WORLD.w / 2 + 90);
  minY = Math.min(minY, WORLD.h / 2 - 40); maxY = Math.max(maxY, WORLD.h / 2 + 70);
  const PAD = 46;
  const bounds = { x: minX - PAD, y: minY - PAD, w: (maxX - minX) + PAD * 2, h: (maxY - minY) + PAD * 2 };

  /* ---------- static base layer (dust, halos, webs) ---------- */
  const base = document.createElement('canvas');
  base.width = Math.round(WORLD.w * BASE_SCALE);
  base.height = Math.round(WORLD.h * BASE_SCALE);
  const bctx = base.getContext('2d');
  if (bctx) {
    bctx.scale(BASE_SCALE, BASE_SCALE);
    const dustRand = rng(918273);
    for (let i = 0; i < 300; i++) {
      bctx.fillStyle = `rgba(255,255,255,${0.04 + dustRand() * 0.22})`;
      bctx.fillRect(dustRand() * WORLD.w, dustRand() * WORLD.h, 1.6, 1.6);
    }
    for (const c of clusters) {
      const meta = catOf(c.key);
      const halo = bctx.createRadialGradient(c.center.x, c.center.y, 0, c.center.x, c.center.y, c.radius);
      halo.addColorStop(0, hexA(meta.color, 0.22));
      halo.addColorStop(0.55, hexA(meta.color, 0.06));
      halo.addColorStop(1, hexA(meta.color, 0));
      bctx.fillStyle = halo;
      bctx.beginPath();
      bctx.arc(c.center.x, c.center.y, c.radius, 0, Math.PI * 2);
      bctx.fill();

      bctx.strokeStyle = hexA(meta.color, 0.2);
      bctx.lineWidth = 1.6;
      bctx.beginPath();
      bctx.arc(c.center.x, c.center.y, c.radius, 0, Math.PI * 2);
      bctx.stroke();

      const list = groups.get(c.key) || [];
      bctx.beginPath();
      list.forEach((n, i) => (i ? bctx.lineTo(n.x, n.y) : bctx.moveTo(n.x, n.y)));
      bctx.strokeStyle = hexA(meta.color, 0.16);
      bctx.lineWidth = 1.5;
      bctx.stroke();
    }
    /* home rings */
    const home = { x: WORLD.w / 2, y: WORLD.h / 2 };
    bctx.strokeStyle = 'rgba(255,255,255,.5)';
    bctx.lineWidth = 2;
    [14, 24, 36].forEach((r) => {
      bctx.beginPath();
      bctx.arc(home.x, home.y, r, 0, Math.PI * 2);
      bctx.stroke();
    });
  }

  /* ---------- star sprites ---------- */
  const sprites = new Map();
  function sprite(color) {
    if (sprites.has(color)) return sprites.get(color);
    const size = 64;
    const cv = document.createElement('canvas');
    cv.width = cv.height = size;
    const c2 = cv.getContext('2d');
    if (c2) {
      const g = c2.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
      g.addColorStop(0, hexA(color, 0.95));
      g.addColorStop(0.25, hexA(color, 0.45));
      g.addColorStop(1, hexA(color, 0));
      c2.fillStyle = g;
      c2.fillRect(0, 0, size, size);
    }
    sprites.set(color, cv);
    return cv;
  }

  const view = { scale: 1, x: 0, y: 0, min: 0.3, max: 3.2 };
  let dpr = 1;
  let W = 0;
  let H = 0;
  let fitted = false;

  function fit() {
    const s = Math.min(W / bounds.w, H / bounds.h) * 0.97;
    view.scale = clamp(s, 0.1, 1.8);
    view.x = (W - bounds.w * view.scale) / 2 - bounds.x * view.scale;
    view.y = (H - bounds.h * view.scale) / 2 - bounds.y * view.scale;
    fitted = true;
  }

  function resize() {
    const r = root.getBoundingClientRect();
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = Math.max(1, r.width);
    H = Math.max(1, r.height);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    canvas.style.width = W + 'px';
    canvas.style.height = H + 'px';
    fit();
  }

  /* ---------- draw ---------- */
  let last = 0;
  function frame(now) {
    if (!canvas.isConnected) return;
    requestAnimationFrame(frame);
    if (!fitted) fit();
    const win = canvas.closest('.win');
    const idle = win && !win.classList.contains('active');
    const budget = idle ? 400 : 60;
    if (now - last < budget) return;
    last = now;

    const g = canvas.getContext('2d');
    if (!g) return;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);

    const bg = g.createRadialGradient(W * 0.5, H * 0.45, 0, W * 0.5, H * 0.45, Math.max(W, H) * 0.8);
    bg.addColorStop(0, '#160a11');
    bg.addColorStop(0.55, '#0b0b0e');
    bg.addColorStop(1, '#07070a');
    g.fillStyle = bg;
    g.fillRect(0, 0, W, H);

    g.save();
    g.translate(view.x, view.y);
    g.scale(view.scale, view.scale);

    g.globalAlpha = 0.9;
    g.drawImage(base, 0, 0, WORLD.w, WORLD.h);
    g.globalAlpha = 1;

    const pulse = 0.78 + 0.22 * Math.sin(now / 1100);
    for (const n of nodes) {
      const r = (n.big ? 8 : 4.6) / view.scale;
      g.globalAlpha = n.big ? 0.95 : 0.55 + 0.35 * pulse;
      g.drawImage(sprite(n.c.color), n.x - r, n.y - r, r * 2, r * 2);
    }
    g.globalAlpha = 1;

    /* home marker */
    const home = { x: WORLD.w / 2, y: WORLD.h / 2 };
    g.fillStyle = '#fff';
    g.beginPath();
    g.arc(home.x, home.y, 2.6 / view.scale, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = 'rgba(255,255,255,.9)';
    g.font = `700 ${13 / view.scale}px Cairo, sans-serif`;
    g.textAlign = 'center';
    g.fillText('MIMO SPACE', home.x, home.y + 34 / view.scale);

    /* cluster labels, always crisp */
    g.font = `700 ${15 / view.scale}px Cairo, sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (const c of clusters) {
      const meta = catOf(c.key);
      g.fillStyle = hexA(meta.color, 0.95);
      g.fillText(meta.label, c.center.x, c.labelY);
    }

    g.restore();
  }

  /* ---------- interaction ---------- */
  let drag = null;
  let moved = false;

  canvas.addEventListener('pointerdown', (e) => {
    drag = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y };
    moved = false;
    canvas.setPointerCapture?.(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (drag) {
      const dx = e.clientX - drag.x;
      const dy = e.clientY - drag.y;
      if (Math.abs(dx) + Math.abs(dy) > 3) moved = true;
      view.x = drag.vx + dx;
      view.y = drag.vy + dy;
      tip.classList.remove('on');
      return;
    }
    const hit = hitTest(e);
    if (hit) {
      const r = root.getBoundingClientRect();
      tip.textContent = hit.p.n;
      tip.style.left = e.clientX - r.left + 'px';
      tip.style.top = e.clientY - r.top + 'px';
      tip.classList.add('on');
    } else tip.classList.remove('on');
  });
  canvas.addEventListener('pointerup', (e) => {
    const wasDrag = moved;
    drag = null;
    if (wasDrag) return;
    const hit = hitTest(e);
    if (hit) { sound.play('tap'); openProject(ctx.wm, hit.p); }
  });
  canvas.addEventListener('pointerleave', () => { drag = null; tip.classList.remove('on'); });
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    const r = root.getBoundingClientRect();
    const mx = e.clientX - r.left;
    const my = e.clientY - r.top;
    const factor = Math.exp(-e.deltaY * 0.0016);
    const next = clamp(view.scale * factor, view.min, view.max);
    const k = next / view.scale;
    view.x = mx - (mx - view.x) * k;
    view.y = my - (my - view.y) * k;
    view.scale = next;
  }, { passive: false });

  function hitTest(e) {
    const r = root.getBoundingClientRect();
    const px = e.clientX - r.left;
    const py = e.clientY - r.top;
    let best = null;
    let bestD = 20 * 20;
    for (const n of nodes) {
      const sx = n.x * view.scale + view.x;
      const sy = n.y * view.scale + view.y;
      const d = (sx - px) ** 2 + (sy - py) ** 2;
      if (d < bestD) { bestD = d; best = n; }
    }
    return best;
  }

  const ro = new ResizeObserver(() => resize());
  ro.observe(root);
  body.addEventListener('mimo:destroy', () => ro.disconnect());

  requestAnimationFrame(() => { resize(); requestAnimationFrame(frame); });
  return { nodes };
}

function hexA(hex, a) {
  const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex || '#ff4757');
  if (!m) return `rgba(255,71,87,${a})`;
  return `rgba(${parseInt(m[1], 16)},${parseInt(m[2], 16)},${parseInt(m[3], 16)},${a})`;
}


/* ===== assets/js/apps/dossier.js ===== */
/* ============================================================
   dossier app — the CV, readable inside the station
   ============================================================ */

function renderDossier(body) {
  const root = el('div', { class: 'ds' });
  const c = counts();
  const activeCats = Object.keys(c).filter((k) => c[k] > 0);

  const stats = el('div', { class: 'ds-stats' },
    statTile(fmt(total()), 'مشروع'),
    statTile(fmt(activeCats.length), 'تصنيفات'),
    statTile('2', 'قنوات'),
    statTile('302699', 'سنة'),
  );

  root.appendChild(el('div', { class: 'ds-hero' },
    el('div', { class: 'ds-avatar', text: DOSSIER.initial }),
    el('div', {},
      el('h2', { text: `${DOSSIER.name} · ${DOSSIER.latin}` }),
      el('p', { text: DOSSIER.role }),
    ),
  ));
  root.appendChild(stats);

  root.appendChild(section('أنا', el('p', { text: DOSSIER.about })));

  const skills = el('div', {});
  for (const group of DOSSIER.skills) {
    skills.appendChild(el('div', { style: { marginBottom: '9px' } },
      el('div', { class: 'mini', style: { marginBottom: '5px' }, text: group.group }),
      el('div', { class: 'ds-skills' }, ...group.items.map((item) => el('span', { text: item }))),
    ));
  }
  root.appendChild(section('المهارات', skills));

  const workList = el('ul', { class: 'ds-list' });
  for (const w of DOSSIER.work) {
    workList.appendChild(el('li', { class: 'ds-item' },
      el('b', { text: w.title + (w.live ? ' · ' + fmt(total()) + ' مشروع' : '') }),
      el('span', { text: `${w.year} — ${w.text}` }),
    ));
  }
  root.appendChild(section('الخبرة العملية', workList));

  const eduList = el('ul', { class: 'ds-list' });
  for (const w of DOSSIER.education) {
    eduList.appendChild(el('li', { class: 'ds-item' },
      el('b', { text: w.title }),
      el('span', { text: (w.year ? w.year + ' — ' : '') + w.text }),
    ));
  }
  root.appendChild(section('التعليم', eduList));

  const courseList = el('ul', { class: 'ds-list' });
  for (const w of DOSSIER.courses) {
    courseList.appendChild(el('li', { class: 'ds-item' },
      el('b', { text: w.title }),
      el('span', { text: w.text }),
    ));
  }
  root.appendChild(section('الدورات', courseList));

  root.appendChild(section('اهتمامات', el('div', { class: 'ds-grid' },
    ...DOSSIER.interests.map((i) => el('div', { class: 'ds-tile' },
      el('b', { text: i.title }),
      el('span', { text: i.text }),
    )),
  )));

  const breakdown = activeCats.map((k) => `${CATS[k]?.label || k}: ${c[k]}`).join(' · ');
  root.appendChild(section('المعرض',
    el('p', { class: 'mini', text: `الأرقام فوق محسوبة من ${sourceLabel()} — ${breakdown}` })));

  body.appendChild(root);
  return root;
}

function statTile(value, label) {
  return el('div', { class: 'ds-stat' },
    el('b', { text: value }),
    el('span', { text: label }),
  );
}

function section(title, content) {
  return el('div', { class: 'ds-sec' },
    el('h3', { text: title }),
    content,
  );
}


/* ===== assets/js/apps/signals.js ===== */
/* ============================================================
   signals app — the content channels
   ============================================================ */

function renderSignals(body) {
  const root = el('div', { class: 'sg' },
    el('p', { class: 'mini', style: { margin: '0 0 2px' }, text: 'قنوات المحتوى اللي بتبنيها جانب البرمجة.' }),
    ...DOSSIER.channels.map((ch) => el('a', {
      class: 'sg-card', href: ch.href, target: '_blank', rel: 'noopener',
    },
    el('div', { class: 'sg-ico', text: ch.ico }),
    el('div', { style: { minWidth: '0' } },
      el('b', { text: ch.name }),
      el('span', { text: ch.text }),
      el('em', { text: ch.meta }),
    ))),
  );
  body.appendChild(root);
  return root;
}


/* ===== assets/js/apps/uplink.js ===== */
/* ============================================================
   uplink app — contact rows with copy shortcuts
   ============================================================ */

function renderUplink(body) {
  const rows = DOSSIER.contact.map((c) => {
    const row = el('a', { class: 'up-row', href: c.href, target: c.href.startsWith('mailto:') ? null : '_blank', rel: 'noopener' },
      el('span', { class: 'up-ico', text: c.ico }),
      el('div', { style: { minWidth: '0', flex: '1' } },
        el('b', { text: c.label }),
        el('span', { text: c.value }),
      ),
      el('button', {
        class: 'chip', type: 'button', title: 'انسخ',
        onclick: (e) => {
          e.preventDefault();
          e.stopPropagation();
          copyText(c.value).then((ok) => {
            sound.play(ok ? 'confirm' : 'error');
            toast(ok ? `اتنسخ: ${c.value}` : 'المتصفح منع النسخ.');
          });
        },
      }, 'نسخ'),
    );
    return row;
  });

  const root = el('div', { class: 'up' },
    el('p', { class: 'mini', style: { margin: '0 0 2px' }, text: 'كل الطرق اللي تقدر توصل بيها لأحمد.' }),
    ...rows,
    el('p', { class: 'up-note', text: 'لو عايز تشوف الشغل كله الأول، افتح المعرض من الأرشيف أو من الشريط فوق.' }),
  );
  body.appendChild(root);
  return root;
}


/* ===== assets/js/apps/terminal.js ===== */
/* ============================================================
   terminal app — drive the archive with commands
   ============================================================ */

function renderTerminal(body, ctx) {
  const out = el('div', { class: 'tm-out' });
  const input = el('input', { type: 'text', spellcheck: 'false', autocomplete: 'off', 'aria-label': 'أمر', placeholder: 'اكتب help' });
  const row = el('div', { class: 'tm-in' }, el('span', { text: 'mimo@space:~$' }), input);
  const root = el('div', { class: 'tm' }, out, row);
  body.appendChild(root);

  const print = (html, cls = '') => {
    const line = el('div', { class: 'l ' + cls, html });
    out.appendChild(line);
    out.scrollTop = out.scrollHeight;
    return line;
  };
  const esc = escapeHtml;

  const HELP = [
    ['help', 'كل الأوامر'],
    ['ls [تصنيف]', 'يعدد المشاريع'],
    ['search <كلمة>', 'بحث فوري'],
    ['open <اسم>', 'يفتح نافذة المشروع'],
    ['count', 'أرقام الأرشيف'],
    ['map', 'خريطة المشاريع'],
    ['gallery', 'يفتح المعرض الأصلي'],
    ['sound on|off', 'الصوت'],
    ['boot', 'يعيد الإقلاع'],
    ['date', 'الوقت الحالي'],
    ['whoami', 'مين صاحب المحطة'],
    ['clear', 'ينضف الشاشة'],
  ];

  print('<span class="dim">MIMO SPACE · طرفية 302699</span>');
  print('<span class="dim">اكتب <b>help</b> تشوف كل الأوامر.</span>');

  function run(raw) {
    const line = raw.trim();
    if (!line) return;
    print(`<span class="cmd">${esc(line)}</span>`);
    const [cmdRaw, ...rest] = line.split(/\s+/);
    const cmd = cmdRaw.toLowerCase();
    const arg = rest.join(' ').trim();

    switch (cmd) {
      case 'help':
      case '?':
        HELP.forEach(([c, d]) => print(`  <b>${esc(c)}</b><span class="dim"> — ${esc(d)}</span>`));
        break;

      case 'ls': {
        const key = arg ? Object.keys(CATS).find((k) => k === arg || CATS[k].label.includes(arg)) : 'all';
        const list = key ? byCategory(key) : getProjects();
        if (!list.length) { print('<span class="err">مفيش نتائج.</span>'); break; }
        print(`<span class="dim">${esc(key ? CATS[key].label : 'الكل')} · ${fmt(list.length)}</span>`);
        list.slice(0, 40).forEach((p) => print(`  ${esc(p.n)} <span class="dim">— ${esc(catOf(p.c).label)}</span>`));
        if (list.length > 40) print(`<span class="dim">… و ${fmt(list.length - 40)} غيرهم</span>`);
        break;
      }

      case 'search':
      case 'find': {
        if (!arg) { print('<span class="err">اكتب كلمة بعد search.</span>'); break; }
        const hits = search(arg, 12);
        if (!hits.length) { print('<span class="err">مفيش نتائج للبحث ده.</span>'); break; }
        print(`<span class="dim">${fmt(search(arg).length)} نتيجة</span>`);
        hits.forEach((p) => print(`  ${esc(p.n)} <span class="dim">— ${esc(catOf(p.c).label)}</span>`));
        break;
      }

      case 'open': {
        if (!arg) { print('<span class="err">اكتب اسم مشروع بعد open.</span>'); break; }
        const p = findProject(arg);
        if (!p) { print('<span class="err">مفيش مشروع بالاسم ده.</span>'); break; }
        print(`<span class="ok">فتحت: ${esc(p.n)}</span>`);
        openProject(ctx.wm, p);
        break;
      }

      case 'count':
      case 'stats': {
        const st = getState();
        print(`المشاريع: <b>${fmt(total())}</b>`);
        Object.entries(st.counts).forEach(([k, v]) => print(`  ${esc(CATS[k]?.label || k)}: ${fmt(v)}`));
        print(`<span class="dim">المصدر: ${esc(sourceLabel())}</span>`);
        break;
      }

      case 'map': bus.emit('app:open', 'starmap'); print('<span class="ok">فتحت الخريطة.</span>'); break;
      case 'archive': bus.emit('app:open', 'archive'); print('<span class="ok">فتحت الأرشيف.</span>'); break;
      case 'gallery':
        window.open(PORTFOLIO_URL, '_blank', 'noopener');
        print('<span class="ok">المعرض اتفتح في تاب جديد.</span>');
        break;

      case 'sound': {
        if (arg === 'off') { bus.emit('sound:set', false); print('<span class="dim">الصوت اتقفل.</span>'); }
        else if (arg === 'on') { bus.emit('sound:set', true); print('<span class="dim">الصوت اتفتح.</span>'); }
        else print('<span class="dim">sound on / sound off</span>');
        break;
      }

      case 'boot': bus.emit('boot:replay'); print('<span class="dim">بعيد الإقلاع…</span>'); break;
      case 'date': print(new Date().toLocaleString('ar-EG', { dateStyle: 'full', timeStyle: 'short' })); break;
      case 'whoami': print('أحمد قنانة · Mimo · مبرمج واجهات ويب'); break;

      case 'clear': out.innerHTML = ''; break;
      default:
        print(`<span class="err">أمر غير معروف: ${esc(cmd)}</span> <span class="dim">— اكتب help</span>`);
        sound.play('error');
    }
  }

  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { run(input.value); input.value = ''; sound.play('blip'); }
    if (e.key === 'ArrowUp') { /* history could go here */ }
  });

  setTimeout(() => input.focus({ preventScroll: true }), 200);
  return { run };
}


/* ===== assets/js/apps/settings.js ===== */
/* ============================================================
   settings app — calibrate the station
   ============================================================ */

function renderSettings(body, ctx) {
  const root = el('div', { class: 'st' });

  const switchRow = (label, desc, initial, onChange) => {
    const sw = el('button', { class: 'st-sw' + (initial ? ' on' : ''), type: 'button', role: 'switch', 'aria-checked': String(initial) });
    sw.addEventListener('click', () => {
      const on = !sw.classList.contains('on');
      sw.classList.toggle('on', on);
      sw.setAttribute('aria-checked', String(on));
      sound.play('toggle');
      onChange(on);
    });
    return el('div', { class: 'st-row' },
      el('div', { class: 'lbl' }, el('b', { text: label }), el('span', { text: desc })), sw);
  };

  const volume = el('input', {
    type: 'range', min: '0', max: '100', value: String(Math.round(sound.volume * 100)),
    'aria-label': 'مستوى الصوت',
  });
  volume.addEventListener('input', () => {
    sound.setVolume(Number(volume.value) / 100);
    sound.play('blip');
  });

  const density = el('input', { type: 'range', min: '0', max: '100', value: String(store.get('density', 55)), 'aria-label': 'كثافة النجوم' });
  density.addEventListener('input', () => {
    store.set('density', Number(density.value));
    bus.emit('sky:density', Number(density.value));
  });

  const st = getState();
  const kv = el('div', { class: 'st-kv' },
    el('span', { text: 'عدد المشاريع' }), el('b', { text: fmt(total()) }),
    el('span', { text: 'المصدر' }), el('b', { text: sourceLabel() }),
    el('span', { text: 'آخر تحديث' }), el('b', { text: st.fetchedAt ? new Date(st.fetchedAt).toLocaleString('ar-EG') : '—' }),
    el('span', { text: 'نوافذ مفتوحة' }), el('b', { text: fmt(ctx.wm.count) }),
    el('span', { text: 'العرض' }), el('b', { text: `${window.innerWidth}×${window.innerHeight}` }),
  );

  root.append(
    el('p', { class: 'mini', style: { margin: '0 0 2px' }, text: 'كل الإعدادات بتتحفظ في المتصفح بتاعك.' }),

    switchRow('أصوات المحطة', 'كل الأصوات مولّدة من المتصفح نفسه، مفيش أي ملف صوتي.', sound.enabled,
      (on) => sound.setEnabled(on)),

    el('div', { class: 'st-row' },
      el('div', { class: 'lbl' }, el('b', { text: 'مستوى الصوت' }), el('span', { text: 'خفّضه لو الأصوات عالية.' })),
      volume),

    switchRow('تقليل الحركة', 'بيوقف الأنيميشن والحركات المستمرة.', document.body.classList.contains('no-motion'),
      (on) => {
        document.body.classList.toggle('no-motion', on);
        store.set('motion', on ? 'reduced' : 'full');
        bus.emit('motion:change', on);
      }),

    el('div', { class: 'st-row' },
      el('div', { class: 'lbl' }, el('b', { text: 'كثافة النجوم' }), el('span', { text: 'عدد النجوم اللي بتتحرك في الخلفية.' })),
      density),

    el('div', { class: 'st-row' },
      el('div', { class: 'lbl' }, el('b', { text: 'إعادة الإقلاع' }), el('span', { text: 'شوف تسلسل بدء المحطة تاني.' })),
      el('button', { class: 'btn btn-sm', type: 'button', onclick: () => bus.emit('boot:replay') }, 'شغّل')),

    el('div', { class: 'st-row' },
      el('div', { class: 'lbl' }, el('b', { text: 'حدّث قايمة المشاريع' }), el('span', { text: 'بيسحب آخر قايمة من المعرض المباشر.' })),
      el('button', { class: 'btn btn-sm', type: 'button', onclick: async () => {
        toast('بجيب آخر قايمة…');
        await loadProjects({ force: true });
        toast(`تمام: ${fmt(total())} مشروع.`);
        ctx.handle.setSub(`${fmt(total())} مشروع`);
      } }, 'حدّث')),

    el('div', { class: 'st-row' },
      el('div', { class: 'lbl' }, el('b', { text: 'امسح الكاش' }), el('span', { text: 'بيمسح نسخة المشاريع والإعدادات المحفوظة.' })),
      el('button', { class: 'btn btn-sm', type: 'button', onclick: () => {
        store.del('projects');
        store.del('sigils');
        toast('الكاش اتمسح. حدّث الصفحة عشان يتحمّل من جديد.');
      } }, 'امسح')),

    el('div', { class: 'st-sec' }),
    kv,
    el('p', { class: 'st-note', text: 'Mimo Space · سنة 302699 · مبني بـ HTML و CSS و JavaScript بس، من غير أي مكتبة خارجية.' }),
  );
  body.appendChild(root);
  return root;
}


/* ===== assets/js/palette.js ===== */
/* ============================================================
   command palette — one box for apps, projects and commands
   ============================================================ */

let palWm = null;
let sel = 0;
let rows = [];
let open = false;

const COMMANDS = [
  { id: 'sound', label: 'تشغيل / قفل الصوت', sub: 'أمر', ico: '🔊', run: () => sound.toggle() },
  { id: 'boot', label: 'إعادة الإقلاع', sub: 'أمر', ico: '⏻', run: () => window.dispatchEvent(new CustomEvent('mimo:boot')) },
  { id: 'shuffle', label: 'مشروع عشوائي', sub: 'أمر', ico: '🎲', run: () => {
    const list = getProjects();
    if (list.length) openProject(palWm, list[Math.floor(Math.random() * list.length)]);
  } },
  { id: 'gallery', label: 'افتح المعرض الأصلي', sub: 'أمر', ico: '🗂️', run: () => window.open('https://ahmedemad0311.github.io/Ahmed-Qunana-Portfolio/', '_blank', 'noopener') },
];

function initPalette(windowManager) {
  palWm = windowManager;
  const box = $('#palette');
  const input = $('#pal-input');
  const list = $('#pal-list');

  input.addEventListener('input', () => build(input.value));
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); move(1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); move(-1); }
    else if (e.key === 'Enter') { e.preventDefault(); activate(sel); }
    else if (e.key === 'Escape') { e.preventDefault(); closePalette(); }
  });
  box.addEventListener('click', (e) => {
    if (e.target.closest('[data-pal-close]')) closePalette();
    const row = e.target.closest('.pal-row');
    if (row) activate(Number(row.dataset.i));
  });
  box.addEventListener('pointerdown', (e) => e.stopPropagation());
  return { build: (q) => build(q) };
}

function isPaletteOpen() { return open; }

function openPalette(prefill = '') {
  const box = $('#palette');
  const input = $('#pal-input');
  if (!box) return;
  open = true;
  box.hidden = false;
  input.value = prefill;
  build(prefill);
  setTimeout(() => input.focus({ preventScroll: true }), 30);
  sound.play('open');
}

function closePalette() {
  const box = $('#palette');
  if (!box || !open) return;
  open = false;
  box.hidden = true;
  sound.play('close');
}

function build(query) {
  const list = $('#pal-list');
  const meta = $('#pal-meta');
  const q = norm(query);
  rows = [];

  const appRows = APPS
    .filter((a) => !q || norm(a.title + ' ' + a.sub).includes(q))
    .map((a) => ({ kind: 'app', label: a.title, sub: a.sub, ico: '▣', run: () => palWm.open(appById(a.id)) }));

  const projectRows = (q ? search(query, 7) : [])
    .map((p) => ({ kind: 'project', label: p.n, sub: catOf(p.c).label, ico: p.i || '✦', run: () => openProject(palWm, p) }));

  const cmdRows = COMMANDS
    .filter((c) => !q || norm(c.label).includes(q))
    .map((c) => ({ kind: 'cmd', label: c.label, sub: c.sub, ico: c.ico, run: c.run }));

  const groups = [];
  if (appRows.length) groups.push(['التطبيقات', appRows]);
  if (projectRows.length) groups.push([`مشاريع (${total()} في الأرشيف)`, projectRows]);
  if (cmdRows.length) groups.push(['أوامر', cmdRows]);

  list.innerHTML = '';
  let i = 0;
  for (const [title, group] of groups) {
    list.appendChild(el('div', { class: 'pal-group', text: title }));
    for (const row of group) {
      rows.push(row);
      const node = el('div', { class: 'pal-row' + (i === 0 ? ' sel' : ''), 'data-i': String(i), role: 'button', tabindex: '-1' },
        el('span', { class: 'pi', text: row.ico }),
        el('span', { class: 'pt' }, el('b', { text: row.label }), el('span', { text: row.sub })),
        el('span', { class: 'pk', text: row.kind === 'app' ? 'تطبيق' : row.kind === 'project' ? 'مشروع' : 'أمر' }),
      );
      list.appendChild(node);
      i++;
    }
  }

  if (!rows.length) {
    list.appendChild(el('div', { class: 'pal-empty', text: 'مفيش حاجة بالاسم ده. جرّب كلمة تانية.' }));
  }
  sel = 0;
  meta.textContent = rows.length ? `${rows.length} نتيجة` : '';
}

function move(dir) {
  if (!rows.length) return;
  sel = (sel + dir + rows.length) % rows.length;
  const list = $('#pal-list');
  list.querySelectorAll('.pal-row').forEach((n, i) => n.classList.toggle('sel', i === sel));
  const active = list.querySelector('.pal-row.sel');
  active?.scrollIntoView({ block: 'nearest' });
  sound.play('hover');
}

function activate(index) {
  const row = rows[index];
  if (!row) return;
  sound.play('tap');
  closePalette();
  try { row.run(); } catch (err) { console.warn(err); }
}

/* the palette opens apps by id through a late-bound lookup */
let appLookup = (id) => APPS.find((a) => a.id === id);
function setAppLookup(fn) { appLookup = fn; }
function appById(id) { return appLookup(id); }


/* ===== assets/js/boot.js ===== */
/* ============================================================
   boot sequence — the station wakes up
   ============================================================ */

function runBoot({ projectCount = 0 } = {}) {
  const boot = $('#boot');
  const log = $('#boot-log');
  const bar = $('#boot-bar');
  const skip = $('#boot-skip');
  const sky = $('#bootsky');
  if (!boot) return Promise.resolve();

  boot.classList.remove('done');
  log.innerHTML = '';
  bar.style.width = '0%';

  const fast = reducedMotion();
  const step = fast ? 70 : 190;
  let finished = false;
  let raf = 0;

  /* drifting star field behind the boot card */
  const ctx = sky.getContext('2d');
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  let stars = [];
  const size = () => {
    sky.width = Math.round(window.innerWidth * dpr);
    sky.height = Math.round(window.innerHeight * dpr);
    const n = fast ? 40 : 130;
    stars = Array.from({ length: n }, () => ({
      x: Math.random() * sky.width,
      y: Math.random() * sky.height,
      z: 0.2 + Math.random() * 0.8,
      s: Math.random() * 1.4 + 0.4,
    }));
  };
  const paint = () => {
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    for (const st of stars) {
      st.y += st.z * (fast ? 0.2 : 0.55);
      if (st.y > window.innerHeight) { st.y = -4; st.x = Math.random() * window.innerWidth; }
      ctx.fillStyle = `rgba(255,${100 + st.z * 90},${110 + st.z * 80},${0.15 + st.z * 0.55})`;
      ctx.fillRect(st.x, st.y, st.s, st.s);
    }
    raf = requestAnimationFrame(paint);
  };
  size();
  if (!fast) paint();
  window.addEventListener('resize', size, { passive: true });

  const lines = [
    ['link · orbital relay 302699', 'OK'],
    ['loading archive index', projectCount ? fmt(projectCount) + ' entries' : 'streaming'],
    ['calibrating hud glyphs', 'OK'],
    ['syncing project gravity wells', 'OK'],
    ['mimo character online', 'OK'],
    ['station ready', 'GO'],
  ];

  const addLine = (i) => {
    const [text, status] = lines[i];
    const li = el('li', { class: i === lines.length - 1 ? 'ok' : '' },
      el('span', { text: text }),
      el('b', { text: status }),
    );
    log.appendChild(li);
    if (log.children.length > 5) log.firstElementChild?.remove();
    bar.style.width = Math.round(((i + 1) / lines.length) * 100) + '%';
    if (i > 0) sound.play(i === lines.length - 1 ? 'confirm' : 'blip');
  };

  return new Promise((resolve) => {
    const finish = () => {
      if (finished) return;
      finished = true;
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', size);
      boot.classList.add('done');
      sound.play('boot');
      setTimeout(resolve, 520);
    };

    let i = 0;
    addLine(0);
    const timer = setInterval(() => {
      i++;
      if (i < lines.length) addLine(i);
      else { clearInterval(timer); setTimeout(finish, step * 2); }
    }, step);

    const onSkip = (e) => {
      if (e.type === 'keydown' && e.key !== 'Escape' && e.key !== 'Enter' && e.key !== ' ') return;
      clearInterval(timer);
      finish();
    };
    skip.addEventListener('click', onSkip, { once: true });
    boot.addEventListener('click', onSkip, { once: true });
    window.addEventListener('keydown', onSkip, { once: true });
  });
}


/* ===== assets/js/main.js ===== */
/* ============================================================
   main — wires the station together
   ============================================================ */

const RENDERERS = {
  archive: renderArchive,
  starmap: renderStarmap,
  dossier: renderDossier,
  signals: renderSignals,
  uplink: renderUplink,
  terminal: renderTerminal,
  settings: renderSettings,
};

const APPS_FULL = APPS.map((a) => ({
  ...a,
  render(body, ctx) {
    const fn = RENDERERS[a.id];
    if (!fn) { body.appendChild(el('div', { class: 'app-pad', text: 'التطبيق مش متاح.' })); return; }
    return fn(body, ctx);
  },
}));

const body = document.body;
const wm = new WindowManager($('#wins'), $('#stage'));

/* ---------------- preferences ---------------- */
if (store.get('motion') === 'reduced' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
  body.classList.add('no-motion');
}
if (!sound.enabled) body.classList.add('muted');

/* ---------------- sky ---------------- */
const sky = $('#sky');
let skyCtx = null;
let stars = [];
let density = Number(store.get('density', 55));
let pointer = { x: 0, y: 0, tx: 0, ty: 0 };
let skyRaf = 0;

function buildSky() {
  if (!sky) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  sky.width = Math.round(window.innerWidth * dpr);
  sky.height = Math.round(window.innerHeight * dpr);
  skyCtx = sky.getContext('2d');
  const n = Math.round(30 + (density / 100) * 150);
  stars = Array.from({ length: n }, () => ({
    x: Math.random() * window.innerWidth,
    y: Math.random() * window.innerHeight,
    z: 0.15 + Math.random() * 0.85,
    s: Math.random() * 1.5 + 0.3,
    tw: Math.random() * Math.PI * 2,
  }));
  if (skyCtx) skyCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

let lastSky = 0;
function paintSky(t) {
  skyRaf = requestAnimationFrame(paintSky);
  if (!skyCtx || document.hidden || body.classList.contains('no-motion')) return;
  if (t - lastSky < 38) return;
  lastSky = t;
  skyCtx.clearRect(0, 0, window.innerWidth, window.innerHeight);
  pointer.x += (pointer.tx - pointer.x) * 0.05;
  pointer.y += (pointer.ty - pointer.y) * 0.05;
  for (const st of stars) {
    const tw = 0.45 + 0.55 * Math.abs(Math.sin(t / 2400 + st.tw));
    skyCtx.fillStyle = `rgba(255,${120 + st.z * 80},${130 + st.z * 70},${(0.1 + st.z * 0.5) * tw})`;
    const px = st.x + pointer.x * st.z * 14;
    const py = st.y + pointer.y * st.z * 14;
    skyCtx.fillRect(px, py, st.s, st.s);
  }
  /* a couple of slow streaks for depth */
  const t2 = t / 1000;
  for (let i = 0; i < 3; i++) {
    const y = (Math.sin(t2 * 0.12 + i * 2.1) * 0.5 + 0.5) * window.innerHeight;
    const g = skyCtx.createLinearGradient(0, y, window.innerWidth, y);
    g.addColorStop(0, 'rgba(255,71,87,0)');
    g.addColorStop(0.5, `rgba(255,71,87,${0.035 + i * 0.012})`);
    g.addColorStop(1, 'rgba(255,71,87,0)');
    skyCtx.fillStyle = g;
    skyCtx.fillRect(0, y, window.innerWidth, 1);
  }
}

buildSky();
window.addEventListener('resize', () => { buildSky(); }, { passive: true });
window.addEventListener('pointermove', (e) => {
  pointer.tx = (e.clientX / window.innerWidth - 0.5) * 2;
  pointer.ty = (e.clientY / window.innerHeight - 0.5) * 2;
}, { passive: true });
bus.on('sky:density', (v) => { density = v; buildSky(); });
requestAnimationFrame(paintSky);

/* ---------------- dock ---------------- */
function buildDock() {
  const dock = $('#dock');
  if (!dock) return;
  dock.innerHTML = '';
  for (const app of APPS_FULL) {
    const btn = el('button', { class: 'dockitem', type: 'button', 'data-app': app.id, title: app.title, 'aria-label': app.title },
      el('span', { class: 'ico', html: app.icon }),
      el('span', { class: 'lbl', text: app.title }),
    );
    if (app.id === 'archive') {
      btn.appendChild(el('span', { class: 'badge', id: 'dock-badge', text: '…' }));
    }
    btn.addEventListener('click', () => openApp(app.id));
    btn.addEventListener('pointerenter', () => sound.play('hover'));
    dock.appendChild(btn);
  }
}

function syncDock() {
  $$('.dockitem').forEach((btn) => {
    const id = btn.dataset.app;
    const rec = wm.wins.get(id);
    btn.classList.toggle('open', !!rec && !rec.minimized);
  });
}

/* ---------------- taskbar ---------------- */
function renderTaskbar() {
  const bar = $('#sb-task');
  if (!bar) return;
  bar.innerHTML = '';
  for (const rec of wm.wins.values()) {
    const chip = el('button', { class: 'tb' + (wm.activeId === rec.id ? ' active' : ''), type: 'button', title: rec.app.title, text: rec.app.title });
    chip.addEventListener('click', () => {
      if (rec.minimized) wm.unminimize(rec.id);
      wm.focus(rec.id);
      sound.play('tap');
    });
    bar.appendChild(chip);
  }
  syncDock();
  body.classList.toggle('has-wins', wm.count > 0);
}
wm.onChange = renderTaskbar;

/* ---------------- open apps ---------------- */
function appFor(id) { return APPS_FULL.find((a) => a.id === id) || APPS_FULL[0]; }
setAppLookup((id) => appFor(id));

function openApp(id, opts = {}) {
  const app = appFor(id);
  if (!app) return null;
  return wm.open(app, opts);
}

/* ---------------- hero + counters ---------------- */
function refreshCounters() {
  const n = total();
  const label = fmt(n) + ' مشروع';
  const set = (sel, text) => { const node = $(sel); if (node) node.textContent = text; };
  set('#hud-count', label);
  set('#hs-projects', fmt(n));
  set('#sb-count', label);
  set('#sb-source', 'المصدر: ' + sourceLabel());
  const badge = $('#dock-badge');
  if (badge) badge.textContent = n ? String(n) : '…';
  const archiveRec = wm.wins.get('archive');
  if (archiveRec) archiveRec.handle.setSub(`${fmt(n)} مشروع · ${sourceLabel()}`);
}

/* ---------------- clock ---------------- */
const clockEl = $('#hud-clock');
const starEl = $('#sb-stardate');
function tickClock() {
  const now = new Date();
  const time = now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  if (clockEl) clockEl.textContent = time;
  const secs = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();
  const frac = String(Math.floor((secs / 86400) * 1000)).padStart(3, '0');
  if (starEl) starEl.textContent = `STARDATE 302699.${frac}`;
}
tickClock();
setInterval(tickClock, 1000);

/* ---------------- fps readout ---------------- */
let frames = 0;
let lastFps = performance.now();
function fpsLoop(t) {
  frames++;
  if (t - lastFps >= 1200) {
    const fps = Math.round((frames * 1000) / (t - lastFps));
    const node = $('#sb-fps');
    if (node) node.textContent = fps + ' FPS';
    frames = 0;
    lastFps = t;
  }
  requestAnimationFrame(fpsLoop);
}
requestAnimationFrame(fpsLoop);

/* ---------------- sound button ---------------- */
const soundBtn = $('#btn-sound');
soundBtn?.addEventListener('click', () => {
  const on = sound.toggle();
  body.classList.toggle('muted', !on);
  toast(on ? 'الصوت اتفتح.' : 'الصوت اتقفل.');
});
bus.on('sound:set', (on) => {
  sound.setEnabled(on);
  body.classList.toggle('muted', !on);
});

/* ---------------- hero actions ---------------- */
$$('[data-open]').forEach((btn) => {
  btn.addEventListener('click', () => { sound.play('tap'); openApp(btn.dataset.open); });
});
$('#btn-home')?.addEventListener('click', () => {
  wm.closeAll();
  sound.play('tap');
});
$('#btn-palette')?.addEventListener('click', () => openPalette());

/* ---------------- bus glue ---------------- */
bus.on('app:open', (id) => openApp(id));
bus.on('projects:ready', () => refreshCounters());

/* ---------------- keyboard ---------------- */
window.addEventListener('keydown', (e) => {
  const inField = /^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName || '');
  const mod = e.ctrlKey || e.metaKey;

  if (mod && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    isPaletteOpen() ? closePalette() : openPalette();
    return;
  }
  if (e.key === '/' && !inField) {
    e.preventDefault();
    openPalette();
    return;
  }
  if (e.key === 'Escape') {
    if (isPaletteOpen()) { closePalette(); return; }
    if (wm.activeId) { wm.close(wm.activeId); }
    return;
  }
  if (e.altKey && !mod) {
    const num = parseInt(e.key, 10);
    if (num >= 1 && num <= APPS_FULL.length) {
      e.preventDefault();
      openApp(APPS_FULL[num - 1].id);
      return;
    }
    const k = e.key.toLowerCase();
    if (k === 'w' && wm.activeId) { e.preventDefault(); wm.close(wm.activeId); }
    if (k === 'm' && wm.activeId) { e.preventDefault(); wm.minimize(wm.activeId); }
    if (k === 'enter' && wm.activeId) { e.preventDefault(); wm.toggleMax(wm.activeId); }
  }
});

/* ---------------- boot ---------------- */
let booting = false;
async function startBoot() {
  if (booting) return;
  booting = true;
  body.classList.add('booting');
  body.classList.remove('ready');
  $('#desk')?.setAttribute('aria-hidden', 'true');
  await runBoot({ projectCount: total() });
  body.classList.remove('booting');
  body.classList.add('ready');
  $('#desk')?.setAttribute('aria-hidden', 'false');
  booting = false;
  refreshCounters();
}
bus.on('boot:replay', () => startBoot());
window.addEventListener('mimo:boot', () => startBoot());

/* ---------------- go ---------------- */
unlockAudioOnGesture();
buildDock();
renderTaskbar();
refreshCounters();

loadProjects().then(() => {
  refreshCounters();
  const archiveRec = wm.wins.get('archive');
  if (archiveRec) archiveRec.handle.rerender();
}).catch((err) => {
  console.warn('[main] projects failed', err);
  refreshCounters();
});

startBoot();

/* ---------------- debug / verification handle ---------------- */
window.__MIMO = {
  openApp,
  openProject: (q) => {
    const p = typeof q === 'string' ? search(q, 1)[0] : q;
    return p ? openProject(wm, p) : null;
  },
  search,
  openPalette,
  closePalette,
  state: () => ({
    total: total(),
    source: sourceLabel(),
    counts: counts(),
    windows: wm.count,
    active: wm.activeId,
    booted: body.classList.contains('ready'),
  }),
  wm,
  sound,
};


})();
