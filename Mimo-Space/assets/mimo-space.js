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
const FALLBACK_PROJECTS = [{"n":"مخطط جودة الهواء على مستوى الشارع","d":"يحسب تركيز الجسيمات في كل بقعة من الحي من الحركة والورش ومواقع البناء، ويقارنه بحد منظمة الصحة العالمية قبل ما تقرر تسكن فين.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-a/cairo-airgrid/","c":"p2060","i":"💨","t":["بيئة","مدن","نقل"],"l":"معاينة AirGrid 🔗"},{"n":"ميزانية طاقة الحي","d":"يحاكي كل ساعة في اليوم: حمل الكهرباء، توليد الشمس، وشغل البطارية، ويطلع نسبة الاكتفاء الذاتي وتكلفة الشبكة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-a/district-energy/","c":"p2060","i":"⚡","t":["طاقة","مدن"],"l":"معاينة District 24 🔗"},{"n":"محاكي المسار الشخصي","d":"يبني الرحلة على شبكة مواصلات حقيقية ويقارن الوقت والكربون والتكلفة، ويقول لك أنسب دقيقة تنزل فيها من البيت.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-a/route-sim/","c":"p2060","i":"🚇","t":["نقل","تخطيط"],"l":"معاينة RouteLab 🔗"},{"n":"نموذج الطلب على النقل","d":"يوزّع رحلات السكان على المناطق بجاذبية الوظائف، ويطلع عدد الركاب على كل خط ومستوى الزحمة في الذروة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-a/transit-demand/","c":"p2060","i":"🚇","t":["نقل","مدن"],"l":"معاينة Demand Model 🔗"},{"n":"توزيع مساحات الزراعة العمودية","d":"يوزّع صواني الزراعة على المحاصيل بأعلى ربح مع تغطية طلب السوق، ويحسب المية والطاقة اللي بيستهلكها كل محصول.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-a/vertical-farm/","c":"p2060","i":"🌱","t":["غذاء","مدن"],"l":"معاينة Vertical Allocator 🔗"},{"n":"خريطة الضوضاء","d":"يرسم مستوى الضوضاء في كل نقطة من الحي ويحدد ارتفاع الحواجز اللي ترجّع الشارع تحت الحد القانوني.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-a/noise-map/","c":"p2060","i":"💨","t":["بيئة","مدن"],"l":"معاينة Quiet Grid 🔗"},{"n":"مخاطر الفيضان","d":"يحسب جريان المطر على الأحواض وشبكة المواسير، ويقول لك أي شارع بيغرق وإلى أي عمق في كل عاصفة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-a/flood-risk/","c":"p2060","i":"🌊","t":["مياه","مناخ"],"l":"معاينة Storm Ledger 🔗"},{"n":"جدولة مساحة الرصيف","d":"يوزّع مساحة الرصيف على طلبات التحميل والتاكسي والباركنج بأعلى منفعة وبأقل تعارض بين المواعيد.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-a/curb-scheduler/","c":"p2060","i":"🚇","t":["نقل","مدن"],"l":"معاينة CurbShift 🔗"},{"n":"مخطط إضاءة يحمي سماء الليل","d":"يوازن إضاءة الشارع مع وهج السماء ويقترح تبديل الكشافات اللي يحافظ على الأمان ويقلل التلوث الضوئي.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-a/skyglow-lighting/","c":"p2060","i":"💨","t":["بيئة","طاقة"],"l":"معاينة NightGuard 🔗"},{"n":"دفتر كربون الحي","d":"يسجل انبعاثات الحي شهر بشهر بعوامل الانبعاث الرسمية، ويحسب نصيب الفرد والمسافة الباقية للهدف.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-a/carbon-ledger/","c":"p2060","i":"🌍","t":["مناخ","مدن"],"l":"معاينة Carbon Ledger 🔗"},{"n":"ميزان","d":"يتوقع رصيدك يوم بيوم على مدى شهر كامل من مصروفك اليومي ودخلك الثابت، وينبهك قبل ما الفلوس تخلص.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-c/mizan/","c":"p2060","i":"⚖️","t":["money","budget","forecast"],"l":"معاينة MIZAN 🔗"},{"n":"محاكي هدف التوفير","d":"يحسب مدة الوصول لهدف التوفير بالعائد المركب والتضخم، ويوريك الفايدة الحقيقية في الطريق.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-c/savings-engine/","c":"p2060","i":"🌆","t":["savings","compounding","planning"],"l":"معاينة COMPOUND 🔗"},{"n":"سعر ساعتك","d":"يطلع سعر ساعة شغلك الحر من دخلك المطلوب والضرائب والمصاريف والإجازات، ويسعّر مشروع كامل عليه.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-c/freelance-rate/","c":"p2060","i":"🌆","t":["freelance","pricing","income"],"l":"معاينة RATE 🔗"},{"n":"فاتورة","d":"يطلع فاتورة كاملة بالبنود والخصم وضريبة 14% وإجمالي بالجنيه، ويصدّرها ملف نصي جاهز للعميل.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-c/invoice-2060/","c":"p2060","i":"🌆","t":["billing","invoice","business"],"l":"معاينة INVOICE 🔗"},{"n":"أسبوعك","d":"يرتب بلوكات الشغل والدراسة في أسبوع واحد، ويكشف التعارض ويقترح أقرب وقت فاضي تزحزحله.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-c/shift-planner/","c":"p2060","i":"🌆","t":["schedule","planning","study"],"l":"معاينة GRID 🔗"},{"n":"تركيز","d":"مؤقت جلسات يسجل كل جلسة بالدقيقة ويرسم آخر أسبوعين عشان تشوف تركيزك الحقيقي مش إحساسك بيه.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-c/focus-log/","c":"p2060","i":"🌆","t":["focus","timer","habits"],"l":"معاينة PULSE 🔗"},{"n":"كروت","d":"نظام تكرار متباعد بيحدد لكل كارت ميعاد مراجعة من تقييمك ليه، فالصعب يرجع بكرة والسهل بعد أسبوعين.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-c/srs-deck/","c":"p2060","i":"🌆","t":["memory","study","flashcards"],"l":"معاينة SPACED 🔗"},{"n":"درجاتك","d":"يحسب اللي محققه بأوزان كل بند، ويتوقع نتيجة آخر الترم، ويقولك إيه المطلوب بالظبط في اللي فاضل.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-c/grade-tracker/","c":"p2060","i":"🌆","t":["grades","school","projection"],"l":"معاينة MARK 🔗"},{"n":"مهاراتك","d":"يرسم كل مهارة مقابل هدفها ويرتب الفجوات بالأولوية عشان تعرف تبدأ بإيه.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-c/skills-map/","c":"p2060","i":"🌆","t":["skills","learning","planning"],"l":"معاينة ATLAS 🔗"},{"n":"تكلفة الطبعة","d":"يحسب تكلفة النسخة لمطبعة من الورق والحبر والماكينة والتشغيل، ويطلع سعر البيع ونقطة التعادل.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-c/press-cost/","c":"p2060","i":"🌆","t":["costing","print","business"],"l":"معاينة PRESS COST 🔗"},{"n":"مدار","d":"احسب مسار قمر صناعي حول الأرض من ارتفاع الحضيض والشذوذ، وشاهد السرعة والدورة والطاقة لحظة بلحظة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-d/madar-orbit/","c":"p2060","i":"🌍","t":["فضاء","محاكاة","فيزياء"],"l":"معاينة Orbit 🔗"},{"n":"نافذة الإطلاق","d":"اعرف أقرب ثلاث نوافذ إطلاق نحو المريخ أو الزهرة أو المشتري، مع زمن الرحلة وسرعة الانتقال المحسوبة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-d/window-launch/","c":"p2060","i":"🌍","t":["فضاء","أدوات","حسابات"],"l":"معاينة Launch Window 🔗"},{"n":"شمس السطح","d":"قدّر إنتاج ألواح سطحك في القاهرة بالكيلوواط-ساعة سنويًا، وقارن زاوية الميل بزاوية مثالية محسوبة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-d/solar-cairo/","c":"p2060","i":"⚡","t":["طاقة","أدوات","مناخ"],"l":"معاينة Rooftop Solar 🔗"},{"n":"خزان البيت","d":"شغّل يومًا كاملًا لبطارية منزلية: متى تشحن من الشمس، ومتى تغذي البيت، وكم توفّر في الفاتورة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-d/battery-home/","c":"p2060","i":"⚡","t":["طاقة","محاكاة","اقتصاد"],"l":"معاينة Home Battery 🔗"},{"n":"مقياس الريح","d":"حوّل سرعة ريح مقاسة عند 10 أمتار إلى إنتاج سنوي لتوربين، مع معامل القدرة ومنحنى القدرة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-d/wind-site/","c":"p2060","i":"⚡","t":["طاقة","أدوات","إحصاء"],"l":"معاينة Wind Site 🔗"},{"n":"عاصفة المريخ","d":"حرّك عمق الغبار على المريخ وشاهد ما يتبقى من ضوء الشمس وحرارة السطح ومدى الرؤية.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-d/mars-dust/","c":"p2060","i":"🌍","t":["فضاء","فيزياء","محاكاة"],"l":"معاينة Mars Dust 🔗"},{"n":"مرصد الليلة","d":"رتّب أهداف التلسكوب الليلة حسب ارتفاعها وكثافة الهواء أمامها وبعدها عن القمر من موقعك في القاهرة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-d/sky-tonight/","c":"p2060","i":"🌍","t":["فضاء","أدوات","رصد"],"l":"معاينة Night Sky 🔗"},{"n":"محرك الشطرنج","d":"العب شطرنجًا كامل القواعد ضد محرك يولّد النقلات ويبحث بشجرة ألفا-بيتا قبل كل نقلة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-d/chess-engine/","c":"p2060","i":"♟️","t":["ألعاب","ذكاء","تحدي"],"l":"معاينة Chess Engine 🔗"},{"n":"آلة النغم","d":"ولّد موسيقى حية بمقام عربي: باس وإيقاع ولحن يتغير مع كل بذرة، بصوت محسوب داخل المتصفح.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-d/sound-engine/","c":"p2060","i":"🎵","t":["صوت","إبداعي","موسيقى"],"l":"معاينة Sound Engine 🔗"},{"n":"مختبر الفيزياء","d":"ارمِ الكرات داخل صندوق وشاهد التصادمات والارتداد والطاقة تُحسب أمامك في الوقت الحقيقي.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-d/physics-lab/","c":"p2060","i":"🧪","t":["فيزياء","محاكاة","تفاعل"],"l":"معاينة Physics Lab 🔗"},{"n":"مؤشر الأيض","d":"يحسب عمرك الأيضي من نبض الراحة ووزنك وطولك ويقارنه بعمرك الحقيقي.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-b/metabolic-age/","c":"p2060","i":"❤️","t":["صحة","قياس","تتبع"],"l":"معاينة Metabolic Index 🔗"},{"n":"دَين النوم","d":"يحسب دين نومك المتراكم من لياليك ويرسم خطة ليالٍ تعوّضه.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-b/sleep-debt/","c":"p2060","i":"😴","t":["نوم","تخطيط"],"l":"معاينة Sleep Debt 🔗"},{"n":"حِمل الحرارة","d":"يحسب إجهادك الحراري واحتياجك من المية والملح في جو القاهرة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-b/heat-hydration/","c":"p2060","i":"🌆","t":["حرارة","سوائل","صيف"],"l":"معاينة Heat Load 🔗"},{"n":"بنّاء الوجبة","d":"يبني لك وجبة بأرخص تركيبة توصّل هدف البروتين داخل ميزانيتك.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-b/meal-builder/","c":"p2060","i":"⚖️","t":["تغذية","ميزانية"],"l":"معاينة Meal Forge 🔗"},{"n":"نافذة الصيام","d":"يرتّب نافذة أكلك حول المدرسة والصلاة ويحسب ساعات الصيام والموية.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-b/fasting-window/","c":"p2060","i":"🌆","t":["صيام","تخطيط"],"l":"معاينة Fast Window 🔗"},{"n":"دفتر هدر الأكل","d":"يسجّل أكل البيت وقيمته ويكشف اللي بيترمى وكم كلّفك.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-b/food-waste-ledger/","c":"p2060","i":"💰","t":["أكل","فلوس"],"l":"معاينة Waste Ledger 🔗"},{"n":"دفتر الهضم","d":"يسجّل أكل الألياف والموية والزبادي كل يوم ويحوّلهم لدرجة متابعة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-b/gut-journal/","c":"p2060","i":"🌆","t":["هضم","متابعة"],"l":"معاينة Gut Signal 🔗"},{"n":"فاكّ الملصق","d":"يحوّل جدول القيم الغذائية على أي منتج لحكم واضح بالنسب اليومية.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-b/label-decoder/","c":"p2060","i":"🌆","t":["تغذية","ملصقات"],"l":"معاينة Label Decode 🔗"},{"n":"تتبّع التحاليل","d":"يسجّل قراءات تحاليلك ويرسم اتجاهها جنب المدى الطبيعي المطبوع في التقرير.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-b/lab-trends/","c":"p2060","i":"🌆","t":["تحاليل","رسوم"],"l":"معاينة Lab Trace 🔗"},{"n":"ساعة الجسم","d":"يحسب مواقيت الصلاة للقاهرة ويرتّب يومك حوالين المدرسة والصلاة والأكل والنوم.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-b/body-clock/","c":"p2060","i":"❤️","t":["وقت","صلاة","يوم"],"l":"معاينة Body Clock 🔗"},{"n":"شراء ولا إيجار في القاهرة","d":"بيحسب القسط والفوايد وسنة التعادل بين إنك تشتري شقة بتمويل أو تسكن بإيجار وتستثمر الفرق، ويرسم صافي الثروة في الحالتين سنة بسنة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-f/rent-vs-buy/","c":"p2060","i":"🏠","t":["تمويل","عقار","حاسبة"],"l":"معاينة Rent vs Buy 🔗"},{"n":"عدّاد الكاش للمشروع الصغير","d":"بتحط إيرادك ومصاريفك وموسمية السوق، وبيوريك كام شهر الكاش هيصمد وفين خط التحذير قبل ما توصل لصفر.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-f/cashflow-runway/","c":"p2060","i":"🌆","t":["مشروع","كاش","تخطيط"],"l":"معاينة Runway 🔗"},{"n":"فاحص بنود العقود","d":"الصق نص أي عقد، وبيظلل البنود اللي بتحمّلك المخاطرة ويشرحها بعربي بسيط مع السؤال اللي تسأله قبل التوقيع.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-f/contract-scanner/","c":"p2060","i":"⚖️","t":["قانون","عقود","تحليل نص"],"l":"معاينة Clause Scan 🔗"},{"n":"خط سير القضية","d":"كل مذكرة وجلسة وميعاد قانوني في خط زمني واحد، بيتحرك لوحده وبيعلّم المتأخر بالأحمر عشان مايفوتكش ميعاد.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-f/court-timeline/","c":"p2060","i":"⚖️","t":["قانون","قضايا","مواعيد"],"l":"معاينة CaseLine 🔗"},{"n":"حاسبة مخالفات المرور","d":"تختار المحافظة ونوع المخالفة والسرعة، وبيحسب الغرامة والنقاط ويوريك نص البند اللي المخالفة بتتنسب له في قانون المرور.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-f/traffic-fine/","c":"p2060","i":"🚦","t":["مرور","حاسبة","قانون"],"l":"معاينة Fine Calc 🔗"},{"n":"حاسبة الزكاة","d":"أصولك ودهبك وديونك في مكان واحد، مع نصاب ٨٥ جرام ذهب بسعر تحطه انت من السوق النهارده، وتفصيل كامل للمبلغ المستحق.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-f/zakat/","c":"p2060","i":"💰","t":["مال","زكاة","حاسبة"],"l":"معاينة Zakat 🔗"},{"n":"أطلس الحرف المصرية","d":"خريطة لدبابيس الحرف اليدوية في مصر: الخيامية والنحاس والسجاد والتلي والخوص، كل دبوس بيفتح كارت للحرفة ومكانها.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-f/heritage-crafts/","c":"p2060","i":"🏺","t":["تراث","خريطة","حرف"],"l":"معاينة Craft Atlas 🔗"},{"n":"معمل اللهجات","d":"نفس الجملة بالقاهري والإسكندري والصعيدي جنب بعض، والكلمات اللي بتختلف بتتعلّم بالأحمر مع زرار نطق.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-f/dialect-lab/","c":"p2060","i":"💼","t":["لغة","لهجات","صوت"],"l":"معاينة Dialect Lab 🔗"},{"n":"متابع شكاوى الحي","d":"تسجّل شكوى نظافة أو إنارة أو حفرة، وتشوفها بتتحرك على خمس مراحل بشريط حالة وسجل وقت لكل خطوة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-f/complaint-tracker/","c":"p2060","i":"🏙️","t":["مدني","شكاوى","متابعة"],"l":"معاينة Civic Track 🔗"},{"n":"مخطط ميزانية البيت","d":"طريقة الظروف بالعربي: كل فئة ليها ظرف وحلقة بتوريك نسبة الصرف، واللي يفضل بيتحوّل تلقائي للشهر الجاي.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-f/budget-envelopes/","c":"p2060","i":"⚖️","t":["ميزانية","أسرة","ادخار"],"l":"معاينة Envelopes 🔗"},{"n":"مختبر كلمات السر","d":"يحسب عشوائية كلمة السر بالبت ويقدّر زمن كسرها على ثلاث سرعات هجوم مختلفة، وبعدها يقول لك بالظبط إيه اللي لازم يتغير فيها.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-g/password-lab/","c":"p2060","i":"🔐","t":["أمن","أدوات"],"l":"معاينة KEYSTRENGTH 🔗"},{"n":"مدرب كشف التصيّد","d":"ثمان رسائل بشكل حقيقي، تقرر حقيقي ولا احتيال، وفي الآخر تشوف العلامات اللي فاتتك ودرجتك في الدقة والسرعة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-g/phish-trainer/","c":"p2060","i":"🔐","t":["أمن","تعليم"],"l":"معاينة HOOKLINE 🔗"},{"n":"ملعب الشبكة العصبية","d":"ترسم نقط على اللوحة والتصنيف الصغير بيتدرّب قدامك، وحد الفصل بين الفئتين بيتحرك مع كل جولة تدريب.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-g/neural-play/","c":"p2060","i":"🌐","t":["ذكاء اصطناعي","تجارب"],"l":"معاينة NEURON 🔗"},{"n":"رحلة الحزمة","d":"تتبع الطلب من الموبايل للسيرفر قفزة قفزة: زمن كل قفزة، نسبة فقد الحزم، إعادة الإرسال، وإجمالي زمن الاستجابة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-g/packet-route/","c":"p2060","i":"🌆","t":["شبكات","أدوات"],"l":"معاينة HOPTRACE 🔗"},{"n":"مستكشف الافتتاحيات","d":"تختار افتتاحية شطرنج وتشوف نقلاتها بتتلعب على الرقعة نقلة نقلة، مع خطة اللعب والأفكار الأساسية لكل دور.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-g/opening-explorer/","c":"p2060","i":"♟️","t":["شطرنج","ألعاب"],"l":"معاينة OPENING 🔗"},{"n":"منصة Mimo","d":"لعبة منصة كاملة بمستوى واحد: اقفز على المنصات، اجمع العملات، اوصل العلم، والوقت والقمم بتتحسب.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-g/skyhop/","c":"p2060","i":"🌆","t":["ألعاب"],"l":"معاينة SKYHOP 🔗"},{"n":"مختبر المتاهات","d":"تولّد متاهة بأي حجم وتشوف خوارزمية البحث بتلف فيها خطوة بخطوة قبل ما ترسم أقصر طريق للمخرج.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-g/maze-lab/","c":"p2060","i":"🌆","t":["خوارزميات","تجارب"],"l":"معاينة LABYRINTH 🔗"},{"n":"لوحة السينث","d":"١٢ باد بولي فونيك بفلتر وموجة قابلة للتغيير وراسم إشارة حي، تشتغل باللمس والماوس والكيبورد.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-g/synth-pad/","c":"p2060","i":"🎵","t":["صوت","إبداعي"],"l":"معاينة REDPAD 🔗"},{"n":"طرفية Mimo","d":"شل وهمي بـ١٥ أمر شغالة فعلاً على نظام ملفات داخلي، بتاريخ أوامر ومؤشر بيبرق زي الطرفية الحقيقية.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-g/shell-2060/","c":"p2060","i":"🌆","t":["أدوات","تجارب"],"l":"معاينة SHELL 🔗"},{"n":"استوديو البيانات","d":"تلصق أرقام CSV أو أعمدة من إكسل، تختار شكل الرسم، وتشوفه بيترسم بحركة مع إحصاءات محسوبة على طول.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-g/dataviz-studio/","c":"p2060","i":"📊","t":["بيانات","أدوات"],"l":"معاينة CHARTROOM 🔗"},{"n":"مستكشف التعبير الجيني","d":"تختار نسيج من جسمك فيقوم مشغّل الجينات اللي اتشغلت فيه، بأرقام حقيقية من أطلس التعبير، وتشوف الفرق بين الأنسجة على شريط حرارة واحد.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-e/gene-switch/","c":"p2060","i":"🧬","t":["biology","genomics","expression"],"l":"معاينة GENESWITCH 🔗"},{"n":"ملعب طي البروتين","d":"اسحب الفقرات بإيدك وشوف سلسلة البروتين بتطوى، والطاقة بتقل كل ما التلامسات الكارهة للماء تقرب. آلة طي صغيرة بتلعبها في المتصفح.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-e/protein-fold/","c":"p2060","i":"🧬","t":["biology","protein","simulation"],"l":"معاينة FOLDLAB 🔗"},{"n":"محاكي سيال العصبون","d":"تطلق سيال عصبي وتشوف قنوات الصوديوم والبوتاسيوم بتفتح واحدة ورا التانية، والجهد الكهربي بيرتفع وينزل زي ما بيحصل في خلاياك بالظبط.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-e/neuron-signal/","c":"p2060","i":"🧠","t":["biology","neuroscience","simulation"],"l":"معاينة SPIKE 🔗"},{"n":"نموذج انتشار الوباء","d":"تحرّك R0 والتطعيم والزمن وتشوف منحنى العدوى بيطلع وينزل، وخريطة نقط بتتحول من حي للعدوى لشفاء، مع رقم صريح للوفيات المتوقعة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-e/pandemic-spread/","c":"p2060","i":"🦠","t":["epidemiology","model","public-health"],"l":"معاينة OUTBREAK 🔗"},{"n":"متتبع مقاومة المضادات","d":"تشغّل مستعمرة بكتيريا تحت جرعة مضاد حيوي وتشوف الطفرات المقاومة وهي بتنجو وتتكاثر جيل ورا جيل لحد ما الدوا يبقى مية مية بلا فايدة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-e/antibiotic-resistance/","c":"p2060","i":"🔬","t":["microbiology","evolution","simulation"],"l":"معاينة RESIST 🔗"},{"n":"لوحة صحة التربة","d":"تحرّك حموضة ونيتروجين ورطوبة التربة وتشوف المحصول المتوقع بيتحرك معاها بالطن للفدان، مع توصية واحدة واضحة باللي ناقص.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-e/soil-health/","c":"p2060","i":"🌱","t":["agriculture","soil","yield"],"l":"معاينة SOILLAB 🔗"},{"n":"محاكي ابيضاض الشعاب","d":"تحرّك حرارة البحر وسيناريو الانبعاثات وتشوف الشعاب بتفقد لونها سنة ورا سنة، ومؤشر التنوع بيرجع لورا معاها.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-e/coral-bleaching/","c":"p2060","i":"🐠","t":["ocean","climate","ecology"],"l":"معاينة REEFWATCH 🔗"},{"n":"مهندس دورات النوم","d":"تدخل معاد نومك وصحيتك فيحسب لك دورات النوم ويرسمها، ويقولك أوقات الاستيقاظ اللي هتصحى فيها صاحي فعلاً بدل ما تبقى مكسّر.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-e/sleep-cycles/","c":"p2060","i":"😴","t":["sleep","health","planner"],"l":"معاينة CYCLESLEEP 🔗"},{"n":"خريطة الميكروبيوم","d":"خريطة لأمعائك من المعدة للقولون، فيها أربع عائلات بكتيريا بتتزاحم على المكان، وتغيّر الأكل أو مضاد حيوي بيقلب الميزان في ثانية.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-e/microbiome-map/","c":"p2060","i":"🦠","t":["biology","microbiome","health"],"l":"معاينة GUTMAP 🔗"},{"n":"مراقب سلسلة التبريد","d":"تتابع شحنة لقاح من المصنع للقرية، وتشوف كل ساعة عدّت برة المدى المسموح ٢–٨ درجات، وكل اختراق بياخد من فعالية الجرعات.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-e/vaccine-cold-chain/","c":"p2060","i":"🔬","t":["health","logistics","monitoring"],"l":"معاينة COLDLINE 🔗"},{"n":"Mimo Sokoban","d":"لعبة الصناديق بـ5 مراحل: حرّك العامل وحط كل صندوق على الهدف، بتراجع وحركات محسوبة، وبتشتغل بالكيبورد أو بأزرار على الموبايل.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Sokoban/","c":"games","i":"📦","t":[],"l":"معاينة Mimo Sokoban 🔗"},{"n":"Mimo Dice","d":"نرد تفاعلي بيتحرك بأنيميشن لما تدوس: نرد واحد أو نردين، وبتشوف مجموع الرمية على طول — مناسب لأي لعبة طاولة.","u":"https://ahmedemad0311.github.io/Mimo-Dice/","c":"games","i":"🎲","t":[],"l":"معاينة Mimo Dice 🔗"},{"n":"Mimo Coin","d":"قرعة بين ملك وكتابة بأنيميشن دوران، مع عدّاد لكل نتيجة ونتايجك محفوظة في المتصفح — اقلب وقول اختيارك قبل ما تشوف.","u":"https://ahmedemad0311.github.io/Mimo-Coin/","c":"games","i":"🪙","t":[],"l":"معاينة Mimo Coin 🔗"},{"n":"Mimo Clicker","d":"لعبة دوس: عندك 10 ثواني تجمع فيهم أكبر عدد دوسات، بعدّاد حي ونتيجة نهائية بتتسجل، وزرار تبدأ من جديد تحدى نفسك.","u":"https://ahmedemad0311.github.io/Mimo-Click/","c":"games","i":"👆","t":[],"l":"معاينة Mimo Clicker 🔗"},{"n":"Mimo Game Hub","d":"خمس ألعاب صغيرة في مكان واحد بقائمة اختيار، وكل لعبة بتحفظ أفضل نتيجة ليك في لوحة أعلى النتائج.","u":"https://ahmedemad0311.github.io/Mimo-Games/","c":"games","i":"🎮","t":[],"l":"معاينة Mimo Game Hub 🔗"},{"n":"Mimo World","d":"عالم 3D تمشي فيه بنفسك بـ WASD أو باللمس، بأبواب ومهام وميني ماب وأصوات مولّدة من المتصفح.","u":"https://ahmedemad0311.github.io/Mimo-World/","c":"games","i":"🚪","t":[],"l":"معاينة Mimo World 🔗"},{"n":"Mimo Chess","d":"شطرنج كامل بقواعده بتلعب ضد كمبيوتر بيفكر: تلات مستويات صعوبة، حركات قانونية بس، تراجع عن الحركة، ومؤشر للمادة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Chess/","c":"games","i":"♟️","t":[],"l":"معاينة Mimo Chess 🔗"},{"n":"Mimo TypeRacer","d":"سباق كتابة: الكلمات بتنزل من فوق واكتبها قبل ما تلمس الأرض، بسرعة بتزيد مع مستواك، بنقط وقلوب ونتيجة في الآخر.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-TypeRacer/","c":"games","i":"⌨️","t":[],"l":"معاينة Mimo TypeRacer 🔗"},{"n":"Mimo Maze3D","d":"متاهة ثلاثية الأبعاد بتتولد عشوائي كل مرة: اوصل للنجمة المضيئة بأسرع وقت بالكيبورد أو بالأسهم، بعدّاد وقت ومستوى وأحسن وقت محفوظ.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Maze3D/","c":"games","i":"🧊","t":[],"l":"معاينة Mimo Maze3D 🔗"},{"n":"Mimo Quiz","d":"مسابقة 12 سؤال عام بالعربي، كل سؤال 15 ثانية والعدّاد بيجري، بنقاط ونتيجة نهائية في الآخر وزرار بدء قبل ما تبدأ.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Quiz/","c":"games","i":"❓","t":[],"l":"معاينة Mimo Quiz 🔗"},{"n":"Mimo Memory","d":"لعبة ذاكرة بـ 8 أزواج: اقلب الكروت ولاقي كل شكل مع شكله التاني، بتعدّ الحركات والوقت وأحسن نتيجة ليك، وزرار لعبة جديدة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Memory/","c":"games","i":"🃏","t":[],"l":"معاينة Mimo Memory 🔗"},{"n":"Mimo Snake","d":"الثعبان الكلاسيكي: كُل التفاح وكبّر نفسك من غير ما تخبط في نفسك أو في الحيطة، اسحب بإيدك أو بالأسهم، بسرعة بتزيد وأحسن نتيجة محفوظة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Snake/","c":"games","i":"🐍","t":[],"l":"معاينة Mimo Snake 🔗"},{"n":"Mimo PhotoLevel","d":"ارفع أي صورة وهي تتحول لمرحلة تلعبها: الصورة نفسها هي الخريطة، الأجزاء الغامقة حواجز، وانت بتمشي تجمع الجواهر وتوصل للنهاية.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-PhotoLevel/","c":"games","i":"🖼️","t":[],"l":"معاينة Mimo PhotoLevel 🔗"},{"n":"Mimo Snake 3D","d":"الثعبان بمنظور 3D: مكعبات ليها وش وضلع، شبكة متساوية القياس، أكل بيلمع، سرعة بتزيد كل ما تاكل، ونتيجة بتتحفظ.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Snake3D/","c":"games","i":"🐍","t":[],"l":"معاينة Mimo Snake 3D 🔗"},{"n":"Mimo Typing","d":"تدريب كتابة بالعربي والإنجليزي: جمل عشوائية، تلوين حرف حرف، سرعة بالكلمة في الدقيقة، دقة وأخطاء، ومود 30 أو 60 ثانية.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Typing/","c":"games","i":"⌨️","t":[],"l":"معاينة Mimo Typing 🔗"},{"n":"Mimo Quiz Pro","d":"مسابقة بعشر أسئلة عشوائية من 26 سؤال في البرمجة والجغرافيا والعلوم والرياضة، 15 ثانية للسؤال، وشرح الإجابات في الآخر.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-QuizPro/","c":"games","i":"🧠","t":[],"l":"معاينة Mimo Quiz Pro 🔗"},{"n":"Mimo Platformer","d":"لعبة منصات بتلات مستويات: قفز وجاذبية وصدامات، عملات وأعداء متحركين وكاميرا بتتبعك، وأزرار لمس للموبايل.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Platformer/","c":"games","i":"🏃","t":[],"l":"معاينة Mimo Platformer 🔗"},{"n":"Mimo Tower Defense","d":"لعبة دفاع: 5 موجات أعداء على طريق، تلات أنواع أبراج بمدى وسرعة مختلفة، تطوير كل برج لـ 3 مستويات، وفلوس وأرواح.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-TowerDefense/","c":"games","i":"🏰","t":[],"l":"معاينة Mimo Tower Defense 🔗"},{"n":"Mimo Racing","d":"سباق بمنظور 3D: طريق بيتلوي وعربيات بتيجي عليك، السرعة بتزيد كل ما تمشي، وأفضل مسافة بتتحفظ.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Racing/","c":"games","i":"🏎️","t":[],"l":"معاينة Mimo Racing 🔗"},{"n":"Mimo Tic Tac Toe","d":"لعبة X و O ضد الكمبيوتر بتلات مستويات: عشوائي، متوسط بيهاجم ويدافع، وصعب بيلعب بأفضل حركة ممكنة (مينيماكس) فصعب تكسبه. بتحسب فوزك وتعادلاتك وخسارتك وبتفضل محفوظة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-TicTacToe/","c":"games","i":"❌","t":[],"l":"معاينة Mimo Tic Tac Toe 🔗"},{"n":"Mimo Memory Pro","d":"لعبة ذاكرة بتلات أحجام لحد 6×5: قلب الكروت بأنيميشن 3D، عدّاد حركات ووقت، وأفضل نتيجة بتتحفظ لكل حجم على حدة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-MemoryPro/","c":"games","i":"🧠","t":[],"l":"معاينة Mimo Memory Pro 🔗"},{"n":"Mimo Sudoku","d":"سودوكو بلوحة كاملة وتوليد ألغاز عشوائية كل مرة: تلات صعوبات، تمييز الصف والعمود والمربع، عدّاد وقت وغلطات، مساعدة وتحقق، وشغال بالكيبورد أو بلوحة أرقام على الشاشة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Sudoku/","c":"games","i":"🔢","t":[],"l":"معاينة Mimo Sudoku 🔗"},{"n":"Mimo 2048","d":"لعبة 2048 بدمج الأرقام: سحب باللمس أو أسهم الكيبورد، أنيميشن للدمج، نقاط وأفضل نتيجة محفوظة، وزرار رجوع حركة لو غلطت.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-2048/","c":"games","i":"🔟","t":[],"l":"معاينة Mimo 2048 🔗"},{"n":"Mimo Breakout","d":"كسر الطوب على canvas: 9 أعمدة و5 صفوف بألوان مختلفة، المضرب بيتحرك بالماوس أو الإصبع أو الأسهم، الكورة بتتسارع كل مستوى، تلات حيوات وأفضل نتيجة محفوظة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Breakout/","c":"games","i":"🧱","t":[],"l":"معاينة Mimo Breakout 🔗"},{"n":"Mimo Pong","d":"تنس كلاسيكي بمضربين على canvas: انت ضد الكمبيوتر بتلات مستويات صعوبة، الكورة بتسرع مع كل تبادل، أول واحد يوصل 7 نقط يكسب، وأطول تبادل ليك بيتحفظ.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Pong/","c":"games","i":"🏓","t":[],"l":"معاينة Mimo Pong 🔗"},{"n":"Mimo Space Shooter","d":"لعبة فضاء: مركبتك بتتحرك بالماوس أو الإصبع وبتضرب بـ space، موجات أعداء بتزيد سرعتها كل موجة، نوعين أعداء، انفجارات جزيئات، تلات حيوات وأفضل نتيجة محفوظة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-SpaceShooter/","c":"games","i":"🚀","t":[],"l":"معاينة Mimo Space Shooter 🔗"},{"n":"Mimo Runner","d":"عدّاء لا نهائي: قفزة مزدوجة، عوائق على الأرض وطايرة، عملات بتجمعها، سرعة بتزيد مع المسافة، وخلفية بطبقات بارالاكس مع أفضل مسافة محفوظة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Runner/","c":"games","i":"🏃","t":[],"l":"معاينة Mimo Runner 🔗"},{"n":"Mimo Dice 3D","d":"زهر ثلاثي الأبعاد بيتلف في الفضاء وبيقف على الرقم: من زهرة لـ 3 زهرات، مجموع وأعلى وأقل رقم، سجل آخر 12 رمية، وصوت خفيف لكل رمية.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Dice3D/","c":"games","i":"🎲","t":[],"l":"معاينة Mimo Dice 3D 🔗"},{"n":"Mimo Word Search","d":"كلمات مبعثرة بثلاث أحجام: اسحب على الحروف أفقياً أو رأسياً أو بالقطر، الكلمة بتتعلّم أخضر لما تلاقيها، وعدّاد وقت للعبة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-WordSearch/","c":"games","i":"🔍","t":[],"l":"معاينة Mimo Word Search 🔗"},{"n":"Mimo Solitaire","d":"سوليتير كلونداي كامل: 7 أعمدة و4 أساسات وكومة، اختيار ونقل بالدوس، دبل كليك يودي الكارت على الأساسة، تراجع، وزرار حركة ممكنة لما تقف.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Solitaire/","c":"games","i":"🃏","t":[],"l":"معاينة Mimo Solitaire 🔗"},{"n":"Mimo Stack","d":"لعبة برج: القطع بتتحرك يمين وشمال وانت بتنزلها فوق بعض، وكل جزء بيطلع برة القطعة اللي تحته بيتكسر ويتطاير. أنيميشن ثلاثي الأبعاد، السرعة بتزيد مع الطول، وبيرفكت كومبو لما تحط القطعة بالظبط.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Stack/","c":"games","i":"🧱","t":[],"l":"معاينة Mimo Stack 🔗"},{"n":"Mimo Checkers","d":"ضامة كاملة على لوحة 8×8 ضد كمبيوتر بيفكر: تلات مستويات صعوبة، أكل إجباري وسلاسل أكل متعددة، ملكة بتتحرك في كل الاتجاهات، تراجع عن الحركة، وأنيميشن لكل نقلة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Checkers/","c":"games","i":"⚫","t":[],"l":"معاينة Mimo Checkers 🔗"},{"n":"Mimo Word Guess","d":"خمّن كلمة إنجليزي من 5 حروف في 6 محاولات: أخضر للمكان الصح وأصفر للحرف في مكان تاني، مع كيبورد على الشاشة بيتلوّن وبيشتغل من الموبايل والكيبورد.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-WordGuess/","c":"games","i":"🔤","t":[],"l":"معاينة Mimo Word Guess 🔗"},{"n":"Mimo Minesweeper","d":"كاسحة ألغام بمستويين: أول دوسة دايمًا آمنة، والأرقام بتقولك كام لغم حوالين الخانة، وبتفتح المساحات الفاضية لوحدها، مع وضع علم بالدوسة الطويلة أو زر العلم على الموبايل.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Minesweeper/","c":"games","i":"💣","t":[],"l":"معاينة Mimo Minesweeper 🔗"},{"n":"Mimo Reaction","d":"اختبار رد فعل: استنى الشاشة تبقى خضرا ودوس بأسرع ما تقدر، وهتشوف وقتك بالملّي ثانية مع أحسن نتيجة محفوظة ومتوسط آخر 5 محاولات، ولو دوست بدري بتتحسب غلطة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Reaction/","c":"games","i":"⚡","t":[],"l":"معاينة Mimo Reaction 🔗"},{"n":"Mimo Plinko","d":"بلينكو: كورة بتنزل بين دبابيس وتقف في خانة بمضاعف من x0.6 لحد x10، وتقدر تنزّل كورات ورا بعض أو تدوس على اللوحة، والنتيجة بتتجمع قدامك مع صوت كل هبوط.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Plinko/","c":"games","i":"🎯","t":[],"l":"معاينة Mimo Plinko 🔗"},{"n":"Mimo Simon","d":"لعبة سيمون: تسلسل ألوان وأصوات بيطول كل دور وبتكرره بنفس الترتيب، بأربع نغمات مختلفة وأحسن دور محفوظ في المتصفح — اختبار تركيز وذاكرة سمعي.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Simon/","c":"games","i":"🎵","t":[],"l":"معاينة Mimo Simon 🔗"},{"n":"Mimo Dots","d":"لعبة النقط: وصّل بين النقط بخطوط، واللي يقفل المربع بياخده ويلعب تاني — بتلعب ضد الكمبيوتر اللي بيحاول ياخد المربعات الكبيرة، وممكن تكبّر الشبكة لـ7×7.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Dots/","c":"games","i":"⬛","t":[],"l":"معاينة Mimo Dots 🔗"},{"n":"Mimo Hangman","d":"خمّن الكلمة الإنجليزي قبل ما رسمة المشنقة تكتمل: 6 محاولات غلط، تلميح بالعربي لكل كلمة، وكيبورد على الشاشة بيتلوّن بالأخضر للصح والأحمر للغلط.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Hangman/","c":"games","i":"🪢","t":[],"l":"معاينة Mimo Hangman 🔗"},{"n":"Mimo Cipher","d":"آلة تشفير: سيزر وفيجينير وأتباش وعكسي على العربي والإنجليزي، وشريط متحرك بيوريك كل حرف بيروح فين.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Cipher/","c":"tools","i":"🔐","t":[],"l":"معاينة Mimo Cipher 🔗"},{"n":"Mimo Pass","d":"مولد كلمات مرور قوية: تحدد الطول والحروف الكبيرة والأرقام والرموز، مع مقياس قوة ونسخ بنقرة.","u":"https://ahmedemad0311.github.io/Mimo-Pass/","c":"tools","i":"🔐","t":[],"l":"معاينة Mimo Pass 🔗"},{"n":"Mimo Clock","d":"ساعة رقمية بتعرض الوقت بالثانية واليوم والتاريخ بعرض عربي وستايل مظلم مريح للعين، وبتتحدث كل ثانية من غير ما تعمل أي حاجة.","u":"https://ahmedemad0311.github.io/Mimo-Clock/","c":"tools","i":"🕒","t":[],"l":"معاينة Mimo Clock 🔗"},{"n":"Mimo Calculator","d":"آلة حاسبة بالعمليات الأساسية والنسبة والأشارة، أزرار كبيرة تشتغل باللمس والكيبورد، والنتيجة بتتحدث لحظيًا.","u":"https://ahmedemad0311.github.io/Mimo-Calc/","c":"tools","i":"🧮","t":[],"l":"معاينة Mimo Calculator 🔗"},{"n":"Mimo Stopwatch","d":"ساعة إيقاف بأجزاء الثانية: ابدأ وصفّر وسجّل لفات، وتشوف أسرع لفة وأبطأ لفة في القايمة — للتمرين أو للمطبخ أو لأي حاجة محتاجة عدّ.","u":"https://ahmedemad0311.github.io/Mimo-Stopwatch/","c":"tools","i":"⏱️","t":[],"l":"معاينة Mimo Stopwatch 🔗"},{"n":"Mimo Colors","d":"مولّد ألوان بيعمل بالِت متناسق كل مرة، بتعرض كود HEX لكل لون وتنسخه بنقرة وتجرّب بالِت تاني.","u":"https://ahmedemad0311.github.io/Mimo-Colors/","c":"tools","i":"🎨","t":[],"l":"معاينة Mimo Colors 🔗"},{"n":"Mimo Weather","d":"طقس لأي مدينة: اكتب اسم المدينة وتشوف الحرارة والحالة والرطوبة والريح، وتحفظ مدنك المفضلة.","u":"https://ahmedemad0311.github.io/Mimo-Weather/","c":"tools","i":"⛅","t":[],"l":"معاينة Mimo Weather 🔗"},{"n":"Mimo Code","d":"محرر كود بملفات HTML وCSS وJS: تكتب وتشوف النتيجة في معاينة مباشرة، وتحفظ مشروعك أو تحمله على جهازك.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Code/","c":"tools","i":"⌨️","t":[],"l":"معاينة Mimo Code 🔗"},{"n":"Mimo Auth","d":"عرض تجريبي لتسجيل الدخول في المتصفح بس (مفيش سيرفر ولا حسابات حقيقية): إنشاء حساب وهمي، تحقق من البيانات، مقياس قوة كلمة السر، سؤال أمان للاستعادة، وجلسة بتفضل مفتوحة. اكتب بيانات وهمية — متستخدمش كلمة سر حقيقية.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Auth/","c":"tools","i":"🔐","t":[],"l":"معاينة Mimo Auth 🔗"},{"n":"Mimo Sheet","d":"شيت إكسل في المتصفح: خلايا قابلة للتعديل ودوال SUM وAVG وMIN وMAX وCOUNT وشريط معادلات، مع حفظ تلقائي وتحميل CSV.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Sheet/","c":"tools","i":"📊","t":[],"l":"معاينة Mimo Sheet 🔗"},{"n":"Mimo Maps","d":"خريطة مصر تفاعلية: 32 مدينة، تكبير وسحب، بحث، وتحدد مدينتين فيحسب المسافة بينهم بالكيلومتر ووقت السواقة التقريبي.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Maps/","c":"tools","i":"🗺️","t":[],"l":"معاينة Mimo Maps 🔗"},{"n":"Mimo Translate","d":"مترجم شغال من غير إنترنت: قاموس أكتر من 150 كلمة وعبارة عربي وإنجليزي، تبديل الاتجاه، نطق بصوت المتصفح، ونسخ.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Translate/","c":"tools","i":"🌐","t":[],"l":"معاينة Mimo Translate 🔗"},{"n":"Mimo Calc Pro","d":"حاسبة علمية: sin وcos وtan وlog وln والجذر والأس والمضروب والنسبة، درجات أو راديان، ذاكرة، وتاريخ عمليات بيتحفظ.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-CalcPro/","c":"tools","i":"🔬","t":[],"l":"معاينة Mimo Calc Pro 🔗"},{"n":"Mimo Clock World","d":"ساعات العالم: 20 مدينة، ساعة تحليلية بتتحرك كل ثانية، التوقيت والفرق عن توقيتك، وتضيف وتشيل أي مدينة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-ClockWorld/","c":"tools","i":"🌍","t":[],"l":"معاينة Mimo Clock World 🔗"},{"n":"Mimo Timer","d":"مؤقت تنازلي بحلقة تقدم: مدد جاهزة أو مخصصة، إيقاف وكمّل، صوت تنبيه لما يخلص، والوقت بيظهر في عنوان التاب.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Timer/","c":"tools","i":"⏲️","t":[],"l":"معاينة Mimo Timer 🔗"},{"n":"Mimo Weather 3D","d":"مشهد جو ثلاثي الأبعاد: مدينة ومباني بعمق، شمس وقمر حسب وقت اليوم، غيوم بتتحرك، مطر وتلج جزيئات، والجو الحقيقي من Open-Meteo مع توقعات 5 أيام ووضع تجريبي لو مفيش نت.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Weather3D/","c":"tools","i":"🌦️","t":[],"l":"معاينة Mimo Weather 3D 🔗"},{"n":"Mimo Password Vault","d":"عرض تجريبي لخزنة كلمات سر جوه المتصفح بس: تشفير AES-GCM بمفتاح مشتق من كلمة سر رئيسية بـ PBKDF2 120 ألف دورة، إضافة ونسخ وحذف، ومولّد كلمات قوية. جرّب ببيانات وهمية — متكتبش كلمات سر حقيقية.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-PasswordVault/","c":"tools","i":"🔐","t":[],"l":"معاينة Mimo Password Vault 🔗"},{"n":"Mimo Unit Converter","d":"تحويل وحدات في 9 فئات: طول ووزن ومساحة وحجم وسرعة ووقت وحرارة وبيانات وزاوية، تحويل في الاتجاهين، تبديل سريع، وقايمة بالتحويلات الشائعة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-UnitConverter/","c":"tools","i":"📐","t":[],"l":"معاينة Mimo Unit Converter 🔗"},{"n":"Mimo Split Bill","d":"تقسيم فاتورة بين أصحابك: كل واحد يكتب دفع كام، البرنامج يحسب نصيبه الحقيقي ويقول مين يدفع لمين كام بأقل عدد تحويلات، مع بقشيش 10 و12 و15٪.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-SplitBill/","c":"tools","i":"🧾","t":[],"l":"معاينة Mimo Split Bill 🔗"},{"n":"Mimo Graph Plotter","d":"ارسم لحد 3 معادلات بدلالة x زي sin(x) و x^2 في نفس اللحظة، واسحب للتحريك وكبّر بعجلة الماوس أو بصباعين على الموبايل، والشبكة بتتظبط تلقائيًا مع التكبير.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-GraphPlotter/","c":"tools","i":"📈","t":[],"l":"معاينة Mimo Graph Plotter 🔗"},{"n":"Mimo Markdown","d":"محرر Markdown بمعاينة حية: اكتب عناوين وخط عريض ومائل وقوايم وروابط وكود واقتباسات وشوف الشكل النهائي فورًا جنب النص، ونصك بيتحفظ في المتصفح تلقائيًا.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Markdown/","c":"tools","i":"✍️","t":[],"l":"معاينة Mimo Markdown 🔗"},{"n":"Mimo Text Tools","d":"الصق أي نص وشوف عدد الكلمات والحروف والجمل والأسطر ووقت القراءة لحظيًا، وحوّله لحروف كبيرة أو صغيرة أو اعكسه أو شيل المسافات والأسطر المكررة وانسخه بضغطة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-TextTools/","c":"tools","i":"🔠","t":[],"l":"معاينة Mimo Text Tools 🔗"},{"n":"Mimo Morse","d":"محوّل شفرة مورس: اكتب كلام إنجليزي وشوفه نقط وشرطات واسمعه صوت بنغمات حقيقية، أو الصق مورس وحوّله لكلام، مع جدول كامل للحروف والأرقام بتدوس عليه.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Morse/","c":"tools","i":"📡","t":[],"l":"معاينة Mimo Morse 🔗"},{"n":"Mimo Hash","d":"احسب بصمة أي نص بخوارزميات SHA-1 وSHA-256 وSHA-384 وSHA-512 لحظيًا مع عدد الحروف والبايتات وزر نسخ لكل بصمة — بتوريك إزاي تغيير حرف واحد بيغيّر الناتج كله.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Hash/","c":"tools","i":"🔐","t":[],"l":"معاينة Mimo Hash 🔗"},{"n":"Mimo Roman","d":"محوّل الأرقام الرومانية في الاتجاهين: اكتب رقم من 1 لـ3999 يطلعلك الروماني، أو العكس، مع جدول الرموز وأمثلة سريعة لسنين زي 1999 و2026.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Roman/","c":"tools","i":"🏛️","t":[],"l":"معاينة Mimo Roman 🔗"},{"n":"Mimo Base64","d":"حوّل أي نص لـBase64 والعكس مع دعم كامل للعربي والإيموجي وخيار الصيغة الآمنة للروابط، وكل التحويل بيحصل في المتصفح عندك مع زر نسخ.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Base64/","c":"tools","i":"🔡","t":[],"l":"معاينة Mimo Base64 🔗"},{"n":"Mimo Flash","d":"بطاقات مذاكرة بثلاث مجموعات، الكارت بيتقلب بثلاثة أبعاد، وبتتبع اللي عرفته واللي لسه.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Flash/","c":"apps","i":"⚡","t":[],"l":"معاينة Mimo Flash 🔗"},{"n":"Mimo Fractions","d":"مختبر الكسور: جمع وطرح وضرب وقسمة ومقارنة بقطع متحركة، والخطوات مكتوبة بالعربي.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Fractions/","c":"apps","i":"🍕","t":[],"l":"معاينة Mimo Fractions 🔗"},{"n":"Mimo Offline","d":"مكتبة أوفلاين على الـPC: تحمّل فيها ملفات وصور وروابط وملاحظات وانت عندك نت، بتتخزن على الجهاز، وتفتحها كلها من غير إنترنت لما الباقة تخلص — مع بحث فوري بالعربي ومساحة المتصفح محسوبة لك.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Offline/","c":"apps","i":"🗄️","t":[],"l":"معاينة Mimo Offline 🔗"},{"n":"Mimo Space","d":"سطح مكتب كامل جوه المتصفح: كل مشاريعي وسيرتي وقنواتي وطريقة التواصل في مكان واحد، بنوافذ ودوك وملفات شغّالة من غير أي مكتبة خارجية.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Space/","c":"apps","i":"🖥️","t":[],"l":"معاينة Mimo Space 🔗"},{"n":"Mimo Store (Shoes)","d":"متجر سنيكرز كامل بصفحة منتجات وسلة وطلب على واتساب، ولوحة تحكم سرية تضيف وتعدل وتمسح المنتجات، وكل حاجة بتتحفظ في المتصفح.","u":"https://ahmedemad0311.github.io/Mimo-Store-Shoes/","c":"apps","i":"🛍️","t":[],"l":"معاينة Mimo Store (Shoes) 🔗"},{"n":"Mimo Restaurant","d":"موقع مطعم فاخر بستايل مظلم: منيو بأقسام، صفحة لكل طبق، حجز طاولة بالتاريخ والوقت، وسلة مشتريات.","u":"https://ahmedemad0311.github.io/Mimo-Restaurant/","c":"apps","i":"🍽️","t":[],"l":"معاينة Mimo Restaurant 🔗"},{"n":"Mimo Tasks","d":"تنظيم مهامك اليومية: إضافة وتعديل وحذف وعلامة تم، وفلترة المفتوح والمكتمل، وكل المهام بتفضل محفوظة.","u":"https://ahmedemad0311.github.io/Mimo-Tasks/","c":"apps","i":"✅","t":[],"l":"معاينة Mimo Tasks 🔗"},{"n":"Mimo Notes","d":"ملاحظات سريعة بتتحفظ تلقائي وانت بتكتب، تضيف وتمسح وتفتح الصفحة تاني تلاقي كل حاجة زي ما سيبتها.","u":"https://ahmedemad0311.github.io/Mimo-Notes/","c":"apps","i":"📝","t":[],"l":"معاينة Mimo Notes 🔗"},{"n":"Mimo Quotes","d":"اقتباسات وأمثال عربية بتتغير بنقرة، وتقدر تنسخ الاقتباس وتشاركه مع أي حد، وفي زرار بيجيبلك اقتباس تاني على طول.","u":"https://ahmedemad0311.github.io/Mimo-Quotes/","c":"apps","i":"💬","t":[],"l":"معاينة Mimo Quotes 🔗"},{"n":"Mimo Flix","d":"تصفح أفلام: كروت ببوسترات وتقييمات، صفحة تفاصيل لكل فيلم، ترتيب بالأعلى تقييم والأحدث، وقائمة مفضلة بتتحفظ.","u":"https://ahmedemad0311.github.io/Mimo-Flix/","c":"apps","i":"🎬","t":[],"l":"معاينة Mimo Flix 🔗"},{"n":"Mimo Kanban","d":"لوحة مهام بثلاث أعمدة وأولوية بألوان: تضيف كارت وتحرره وتسحبه بين الأعمدة، وكل حاجة بتتحفظ في متصفحك.","u":"https://ahmedemad0311.github.io/Mimo-Kanban/","c":"apps","i":"📋","t":[],"l":"معاينة Mimo Kanban 🔗"},{"n":"Mimo Fit","d":"خطة تمارين أسبوعية: جدول أيام، تايمر لكل تمرين، عدّاد سعرات وتتبع تقدمك — وكل ده بيتحفظ في متصفحك.","u":"https://ahmedemad0311.github.io/Mimo-Fit/","c":"apps","i":"🔥","t":[],"l":"معاينة Mimo Fit 🔗"},{"n":"Mimo Learn","d":"دروس قصيرة واختبارات في تلات كورسات: تجمع نقاط XP وسلسلة أيام وشارات، وتقدمك بيتحفظ — اتعلم واختبر واكسب.","u":"https://ahmedemad0311.github.io/Mimo-Learn/","c":"apps","i":"🎓","t":[],"l":"معاينة Mimo Learn 🔗"},{"n":"Mimo Shop Pro","d":"متجر تجريبي كامل: منتجات وفلترة وسلة وكود خصم MIMO20 وحساب الإجمالي وتأكيد الطلب — من غير أي دفع حقيقي.","u":"https://ahmedemad0311.github.io/Mimo-Shop/","c":"apps","i":"🛍️","t":[],"l":"معاينة Mimo Shop Pro 🔗"},{"n":"Mimo Breathe","d":"تمرين تنفس 4-4-6: شهيق 4 ثواني وحبس 4 وزفير 6، مع دايرة بأنيميشن بتتبعها وعدّاد دورات — 3 دورات كفاية تهدي أعصابك.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Breathe/","c":"apps","i":"🌬️","t":[],"l":"معاينة Mimo Breathe 🔗"},{"n":"Mimo OS","d":"نظام تشغيل كامل جوه المتصفح: شاشة تحميل وتسجيل دخول، مدير ملفات بفولدرز ورفع صور من جهازك، وعشرة تطبيقات شغالة جوه النظام: حاسبة وتقويم وموسيقى وصور ورسم ومحرر كود وشات وألعاب ومتصفح ومتجر.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-OS/","c":"apps","i":"🖥️","t":[],"l":"معاينة Mimo OS 🔗"},{"n":"Mimo Chat","d":"شات كامل جوه المتصفح: محادثات ومجموعات، تلات بوتات محلية بترد عليك، وكل الرسائل محفوظة وبتفضل بعد ما تقفل الصفحة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Chat/","c":"apps","i":"💬","t":[],"l":"معاينة Mimo Chat 🔗"},{"n":"Mimo Learn Pro","d":"تلات كورسات بدروس ورا بعض واختبار في آخر كل كورس، نقاط XP بتتحفظ، وشهادة بتطلعلك لما تخلص.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Learn/","c":"apps","i":"🎓","t":[],"l":"معاينة Mimo Learn Pro 🔗"},{"n":"Mimo Docs","d":"محرر مستندات: عناوين وقوائم وألوان ومحاذاة، عدة مستندات جنب بعض، حفظ تلقائي، وتحميل HTML أو TXT.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Docs/","c":"apps","i":"📄","t":[],"l":"معاينة Mimo Docs 🔗"},{"n":"Mimo Budget","d":"متابعة مصاريفك: تسجل دخل ومصروف بأقسام، تشوف الإجمالي والفاضل، رسمة بالأقسام، وحد شهري بيحذرك لما تقرب توصله.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Budget/","c":"apps","i":"💰","t":[],"l":"معاينة Mimo Budget 🔗"},{"n":"Mimo Habit","d":"متابعة عاداتك: تعلم كل يوم، تشوف سلسلة الأيام المتواصلة، نسبة الأسبوع، وخريطة حرارية لآخر 30 يوم.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Habit/","c":"apps","i":"🌱","t":[],"l":"معاينة Mimo Habit 🔗"},{"n":"Mimo Notes Pro","d":"ملاحظات بألوان ووسوم: بطاقة بلون لكل ملاحظة، تثبيت المهم فوق، بحث في العنوان والنص والوسوم، وفلترة بالوسم.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-NotesPro/","c":"apps","i":"🗒️","t":[],"l":"معاينة Mimo Notes Pro 🔗"},{"n":"Mimo Cards","d":"كروت مذاكرة بقلب 3D: مجموعات كروت، وش وضهر، خلط عشوائي، «عرفتها» أو «راجعها»، وشريط تقدم وإحصائيات.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Cards/","c":"apps","i":"🃏","t":[],"l":"معاينة Mimo Cards 🔗"},{"n":"Mimo Calendar Pro","d":"تقويم شهري: تنقل بين الشهور، أحداث بوقت ولون، نقاط على الأيام اللي فيها أحداث، وقايمة بالأحداث الجاية.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-CalendarPro/","c":"apps","i":"🗓️","t":[],"l":"معاينة Mimo Calendar Pro 🔗"},{"n":"Mimo Gallery","d":"معرض صورك: ارفع صور من جهازك وبتفضل محفوظة، عرض كبير بالسابق والتالي ولوحة المفاتيح، بحث وتحميل وحذف.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Gallery/","c":"apps","i":"🖼️","t":[],"l":"معاينة Mimo Gallery 🔗"},{"n":"Mimo Player","d":"مشغل فيديو وصوت: افتح ملفاتك بالسحب أو من الجهاز، قائمة تشغيل وتنقل بينها، تقديم وتأخير، سرعة، تكرار، شاشة كاملة، واختصارات كيبورد.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Player/","c":"apps","i":"🎬","t":[],"l":"معاينة Mimo Player 🔗"},{"n":"Mimo Bot","d":"بوت شغال جوه المتصفح من غير سيرفر: يحسب معادلات، يقول الوقت والتاريخ، نكت ونصايح، ويعرّفك على مشاريع Mimo، والمحادثة بتتحفظ.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Bot/","c":"apps","i":"🤖","t":[],"l":"معاينة Mimo Bot 🔗"},{"n":"Mimo Countdown","d":"عدّاد تنازلي لأي مناسبة: اسم وتاريخ ووقت، أربع خانات أيام وساعات ودقايق وثواني بتتحدث كل ثانية، ترتيب تلقائي بالأقرب، وتحذير لما الوقت يوصل.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Countdown/","c":"apps","i":"⏳","t":[],"l":"معاينة Mimo Countdown 🔗"},{"n":"Mimo Time Machine","d":"آلة زمن سينمائية: السنة بتتغير وانت بتنزل بالسكرول عبر 9 محطات، كل محطة بلوحة وألوان ورسم مختلف، والقشرة كلها شاشة كونسول من سنة 2140.","u":"https://ahmedemad0311.github.io/Mimo-Assets/TimeMachine/TimeMachine/TimeMachine.html","c":"creative","i":"🌌","t":[],"l":"معاينة Mimo Time Machine 🔗"},{"n":"Mimo Tarot","d":"اسحب كارت تاروت واحد أو ثلاثة، وكل كارت بيتقلب في الهوا بمعناه في السياق اللي انت فيه.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Tarot/","c":"creative","i":"🔮","t":[],"l":"معاينة Mimo Tarot 🔗"},{"n":"Mimo Plants","d":"دليل زراعة على السطح في مصر: 18 نبات بصورة حقيقية لكل واحد، بحث وفلتر بالأقسام، ولكل نبات مواعيد زراعته والضوء والري وخطوات من البذرة لحد الحصاد.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Plants/","c":"creative","i":"🌱","t":[],"l":"معاينة Mimo Plants 🔗"},{"n":"Mimo Intro","d":"أنيميشن للاسم واللقب مع سيرة ذاتية بتتكتب حرف حرف، وخلفية متحركة، وبيشتغل على أي مقاس شاشة.","u":"https://ahmedemad0311.github.io/Mimo-Intro/","c":"creative","i":"✨","t":[],"l":"معاينة Mimo Intro 🔗"},{"n":"Mimo Hamo","d":"مشغل أغاني حمو الطيخا: مختارات فوق وكل أغانيه تحت بلينكاتها، بواجهة مظلمة وقائمة أغاني من غير ما تخرج من الصفحة.","u":"https://ahmedemad0311.github.io/Mimo-Hamo/","c":"creative","i":"🎤","t":[],"l":"معاينة Mimo Hamo 🔗"},{"n":"Mimo Paint","d":"رسم بالفرشة والألوان: حجم وشفافية للفرشة، تراجع وإعادة، حفظ PNG وإضافة الرسمة لمعرض جوه الموقع، وشغال باللمس على الموبايل.","u":"https://ahmedemad0311.github.io/Mimo-Paint/","c":"creative","i":"🎨","t":[],"l":"معاينة Mimo Paint 🔗"},{"n":"Mimo Music","d":"مشغل موسيقى وبيت ميكر: تراكات مولّدة جوه المتصفح وبيت ميكر 16 خطوة، تسجل إيقاعك وتشغله وتحمّله WAV — مفيش ملفات صوت ولا حقوق.","u":"https://ahmedemad0311.github.io/Mimo-Music/","c":"creative","i":"🎧","t":[],"l":"معاينة Mimo Music 🔗"},{"n":"Mimo Studio","d":"استوديو تصميم وبرمجة (خيالي): صفحة كاملة بخدمات وأعمال وأسعار وأسئلة شائعة ونموذج تواصل، بستايل مظلم وأنيميشن.","u":"https://ahmedemad0311.github.io/Mimo-Studio/","c":"creative","i":"✦","t":[],"l":"معاينة Mimo Studio 🔗"},{"n":"Mimo WordBeat","d":"اكتب أي كلمة أو اسم ويتحول لتراك موسيقي، ونفس الكلمة بتدي نفس التراك دايماً، مع فيجواليزر ولينك تشارك بيه.","u":"https://ahmedemad0311.github.io/Mimo-WordBeat/","c":"creative","i":"🎵","t":[],"l":"معاينة Mimo WordBeat 🔗"},{"n":"Mimo SoundMap","d":"خريطة صوت: ارسم بإيدك أو بالماوس وكل نقطة بتطلع نغمة، وبعدين شغّل رسمتك كأنها أغنية، مع رسمة عشوائية ومسح وحفظ PNG.","u":"https://ahmedemad0311.github.io/Mimo-SoundMap/","c":"creative","i":"🎵","t":[],"l":"معاينة Mimo SoundMap 🔗"},{"n":"Mimo Echo","d":"سجّل 3 ثواني من صوتك، اعكسها، وكررها لوب وضيف طبقات فوقها لحد ما يطلع بيت — كله بيتعمل في المتصفح من غير رفع أي حاجة.","u":"https://ahmedemad0311.github.io/Mimo-Echo/","c":"creative","i":"🔊","t":[],"l":"معاينة Mimo Echo 🔗"},{"n":"Mimo GravityDraw","d":"ارسم والأشكال بتقع وبتترطم وبتتصادم مع بعض بفيزياء حقيقية، غيّر الجاذبية والحجم وشكل الشكل، ونزّل مطر أشكال واحفظ الرسمة PNG.","u":"https://ahmedemad0311.github.io/Mimo-GravityDraw/","c":"creative","i":"🪂","t":[],"l":"معاينة Mimo GravityDraw 🔗"},{"n":"Mimo Constellation","d":"كوكبة بتصنعها بنفسك: دوس في السما تحط نجمة وكل نجمة نغمة، اسحب النجوم وغيّر شكل الكوكبة وشغّلها كأغنية، مع سما عشوائية ومسح وحفظ PNG والنجوم بتفضل محفوظة.","u":"https://ahmedemad0311.github.io/Mimo-Constellation/","c":"creative","i":"✨","t":[],"l":"معاينة Mimo Constellation 🔗"},{"n":"Mimo VoicePaint","d":"ارسم بصوتك: شغّل الميكروفون وارسم بإيدك، وعلو صوتك بيغيّر حجم الفرشاة ولونها — اتكلم وارسم في نفس الوقت.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-VoicePaint/","c":"creative","i":"🎤","t":[],"l":"معاينة Mimo VoicePaint 🔗"},{"n":"Mimo BeatBox","d":"بيت بوكس بمربعات إيقاع: اضغط المربعات تعمل لوب درمز، غيّر السرعة بالـBPM، اسمعه بيتكرر، ونزّله ملف WAV — كل الأصوات مولّدة من المتصفح.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-BeatBox/","c":"creative","i":"🥁","t":[],"l":"معاينة Mimo BeatBox 🔗"},{"n":"Mimo PixelCam","d":"كاميرا بتحوّل الصورة لبكسلات أو ASCII بستايلات مختلفة (نقط وأبيض وأسود)، تغيّر حجم البكسل والستايل وتحفظ الصورة — كله بيتعالج في المتصفح.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-PixelCam/","c":"creative","i":"📷","t":[],"l":"معاينة Mimo PixelCam 🔗"},{"n":"Mimo Piano","d":"بيانو بأصوات مولّدة من المتصفح: اعزف بالمفاتيح أو بكيبورد الكمبيوتر، سجّل لحنك وشغّله تاني، وبدّل نوع الصوت.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Piano/","c":"creative","i":"🎹","t":[],"l":"معاينة Mimo Piano 🔗"},{"n":"Mimo Studio Pro","d":"كانفس تصميم حر: مستطيل ودايرة ومثلث ونص وخط وصور، تحرّكهم بالماوس وترتّب الطبقات وتغيّر اللون والحجم وتصدّر التصميم PNG.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Studio/","c":"creative","i":"🎨","t":[],"l":"معاينة Mimo Studio Pro 🔗"},{"n":"Mimo Paint Pro","d":"رسم بالفرشة والخط والمستطيل والدائرة والممحاة وشفط اللون، بتراجع وتكرار وتحميل PNG، وشغال باللمس.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-PaintPro/","c":"creative","i":"🖌️","t":[],"l":"معاينة Mimo Paint Pro 🔗"},{"n":"Mimo Camera","d":"كاميرا جوه المتصفح: صوّر من كاميرا جهازك بست فلاتر، مؤقت 3 و5 ثواني، مرايا وتبديل الكاميرا، معرض للجلسة، وتحميل PNG.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Camera/","c":"creative","i":"📸","t":[],"l":"معاينة Mimo Camera 🔗"},{"n":"Mimo Voice","d":"مسجل صوت: يسجل من المايك برسم بياني حي للموجة، إيقاف مؤقت وكمّل، ومكتبة تسجيلات تشغلها أو تحملها.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Voice/","c":"creative","i":"🎙️","t":[],"l":"معاينة Mimo Voice 🔗"},{"n":"Mimo Piano Pro","d":"بيانو متولّد بالكامل من Web Audio من غير أي ملفات صوت: 13 مفتاح بأسودهم، أربع أشكال موجة، تغيير اوكتاف، تسجيل وتشغيل اللي عزفته، مترونوم، وتلات ألحان جاهزة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-PianoPro/","c":"creative","i":"🎹","t":[],"l":"معاينة Mimo Piano Pro 🔗"},{"n":"Mimo Drum Machine","d":"درم ماكينة 16 خطوة بـ 8 أصوات متولّدة من Web Audio (كيك، سنير، هات، كلاب، توم، ريم، كراش): سرعة من 60 لـ 180، أربع أنماط جاهزة، نمط عشوائي، وحفظ للنمط.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-DrumMachine/","c":"creative","i":"🥁","t":[],"l":"معاينة Mimo Drum Machine 🔗"},{"n":"Mimo Whiteboard","d":"سبورة رسم: قلم وممحاة وخط ومستطيل ودايرة وسهم، 8 ألوان وحجم متغير، تراجع وإعادة، ومسح وتحميل الرسمة PNG. بتشتغل بالماوس واللمس.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Whiteboard/","c":"creative","i":"🖌️","t":[],"l":"معاينة Mimo Whiteboard 🔗"},{"n":"Mimo Gradient Lab","d":"مولّد تدرجات لونية: خطي ودائري ومخروطي، لحد 6 ألوان بمواقع متغيرة، زاوية كاملة، 8 تدرجات جاهزة، نسخ كود CSS، وتحميل التدرج صورة PNG.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-GradientLab/","c":"creative","i":"🌈","t":[],"l":"معاينة Mimo Gradient Lab 🔗"},{"n":"Mimo Pixel Art","d":"محرر رسم بكسل بشبكة 16 أو 24 أو 32: 16 لون جاهز ولون مخصص، قلم ومسح وتعبئة، تراجع، وتحميل الرسمة PNG بحجم 512.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-PixelArt/","c":"creative","i":"🎨","t":[],"l":"معاينة Mimo Pixel Art 🔗"},{"n":"Mimo Fireworks","d":"سما ليل وصواريخ ألعاب نارية بتنفجر بألوان وأشكال مختلفة: دوس أو اسحب لإطلاق صواريخ بإيدك، أو سيب العرض التلقائي يشتغل لوحده بصوت الانطلاق والانفجار.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Fireworks/","c":"creative","i":"🎆","t":[],"l":"معاينة Mimo Fireworks 🔗"},{"n":"Mimo Synth","d":"سينثسايزر بمفاتيح بيانو بتلعبها باللمس أو بكيبورد الكمبيوتر، تختار نوع الموجة وتظبط الـ Attack والـ Release والصوت، وتشوف شكل الموجة حي وهي بتتحرك.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Synth/","c":"creative","i":"🎹","t":[],"l":"معاينة Mimo Synth 🔗"},{"n":"Mimo Color Mixer","d":"اخلط الأحمر والأخضر والأزرق بالسلايدر وشوف اللون قدامك مع كوده بصيغ HEX وRGB وHSL بتنسخها بدوسة، وتحفظ ألوانك في لوحة بترجع لها بعدين.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-ColorMixer/","c":"creative","i":"🎨","t":[],"l":"معاينة Mimo Color Mixer 🔗"},{"n":"Mimo Spirograph","d":"عجلتين بتلف جوا بعض وقلم بيرسم أشكال سبيروجراف ملونة بتتبني قدامك، وتتحكم في حجم العجلتين وبعد القلم أو تدوس عشوائي عشان تطلع تصميم جديد كل مرة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Spirograph/","c":"creative","i":"🌀","t":[],"l":"معاينة Mimo Spirograph 🔗"},{"n":"Mimo ASCII Art","d":"حوّل أي كلام لرسمة ASCII بحروف ورموز: بنرسم النص على كانفس ونحوّل البكسلات لحروف، وتتحكم في عرض الرسمة وتنسخها أو تنزّلها ملف نصي.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-AsciiArt/","c":"creative","i":"🖨️","t":[],"l":"معاينة Mimo ASCII Art 🔗"},{"n":"Mimo Kaleido","d":"رسام كالايدو: ارسم بإيدك والخط بيتكرر متماثل على شكل نجمة، وتغيّر عدد الأضلاع من 4 لـ12 واللون المتغير، وتنزّل الرسمة صورة PNG.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Kaleido/","c":"creative","i":"🖌️","t":[],"l":"معاينة Mimo Kaleido 🔗"},{"n":"Mimo Word Cloud","d":"سحابة كلمات من أي نص: الكلمة اللي بتتكرر أكتر بتطلع أكبر، مع 3 لوحات ألوان وتنزيل الصورة PNG — كل حاجة بتترسم على كانفس من غير أي مكتبة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-WordCloud/","c":"creative","i":"☁️","t":[],"l":"معاينة Mimo Word Cloud 🔗"},{"n":"Mimo Matrix","d":"مطر الحروف زي فيلم Matrix: اكتب الكلام اللي عايزه بدل الحروف العشوائية، وتتحكم في السرعة والكثافة، وتوقف وتكمل بالدوس على الشاشة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Matrix/","c":"creative","i":"🟩","t":[],"l":"معاينة Mimo Matrix 🔗"},{"n":"Mimo Orbit","d":"المجموعة الشمسية بسرعات الكواكب الحقيقية نسبة لبعض، ودوس على أي كوكب تشوف بياناته.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-Orbit/","c":"experiments","i":"🪐","t":[],"l":"معاينة Mimo Orbit 🔗"},{"n":"Mimo SpeakNumber","d":"اكتب أي رقم وهو يقولك بيتنطق إزاي بالمصري ويكتبهولك صح، وينطقه بصوت المتصفح، مع رقم عشوائي ونسخ النطق.","u":"https://ahmedemad0311.github.io/Mimo-SpeakNumber/","c":"experiments","i":"🔢","t":[],"l":"معاينة Mimo SpeakNumber 🔗"},{"n":"Mimo Shadow","d":"كائن ظل عايش في الصفحة بيتبع إيدك بتأخير ويردّد حركتك، بتلات أوضاع (ظل واحد وأشباح وذيل)، تبدّل بينهم وترجّع الظل وتحمّل المشهد صورة.","u":"https://ahmedemad0311.github.io/Mimo-Shadow/","c":"experiments","i":"🌑","t":[],"l":"معاينة Mimo Shadow 🔗"},{"n":"Mimo PhysicsRope","d":"حبل فيزيائي بتسحبه بإيدك وبيتمايل ويتشد، ودوس في أي مكان تعلّق وزن بيه، مع تحكم في الجاذبية والشد وحبل جديد وحفظ الصورة PNG.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-PhysicsRope/","c":"experiments","i":"🪢","t":[],"l":"معاينة Mimo PhysicsRope 🔗"},{"n":"Mimo GravityText","d":"اكتب أي كلمة وارميها: كل حرف بيقع بفيزياء ويتصادم مع التاني، وتسحب الحروف بإيدك أو تفجّرهم كلهم.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-GravityText/","c":"experiments","i":"🔤","t":[],"l":"معاينة Mimo GravityText 🔗"},{"n":"Mimo DNA","d":"اكتب اسمك والموقع يولّد كائن حي جيناته من حروف الاسم: الجسم والحركة والعيون والقرون والألوان، وبيكبر مع كل زيارة.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-DNA/","c":"experiments","i":"🧬","t":[],"l":"معاينة Mimo DNA 🔗"},{"n":"Mimo Particle Field","d":"حقل جزيئات تفاعلي: 4 أنماط (شبكة، حرة، دوامة، جذب للماوس)، خطوط بتوصل الجزيئات القريبة، عدد وسرعة وألوان متغيرة، وزرار انفجار.","u":"https://ahmedemad0311.github.io/Mimo-Assets/Mimo-ParticleField/","c":"experiments","i":"✨","t":["#"],"l":"معاينة Mimo Particle Field 🔗"}];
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
