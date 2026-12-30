(function () {
  'use strict';

  var SB_URL = 'https://odrcyisfduevxmnwipsz.supabase.co';
  var SB_KEY = 'sb_publishable_yb0beGb_gDXcfe1miN_N-Q_GcevdxwG';
  var D = window.FQ_DATA;
  var CAIRO = 'Africa/Cairo';
  var app = document.getElementById('app');
  var tickTimer = null;

  /* ---------------- utils ---------------- */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  var toastEl = null;
  function toast(msg) {
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.className = 'toast';
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastEl._t);
    toastEl._t = setTimeout(function () { toastEl.classList.remove('show'); }, 3200);
  }

  function tzOffsetMs(date) {
    var dtf = new Intl.DateTimeFormat('en-US', {
      timeZone: CAIRO, hour12: false, year: 'numeric', month: '2-digit',
      day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit'
    });
    var p = {};
    dtf.formatToParts(date).forEach(function (x) { p[x.type] = x.value; });
    var asUTC = Date.UTC(+p.year, +p.month - 1, +p.day, (+p.hour) % 24, +p.minute, +p.second);
    return asUTC - date.getTime();
  }

  function cairoWallToISO(s) {
    var dp = s.split('T')[0].split('-').map(Number);
    var tp = s.split('T')[1].split(':').map(Number);
    var base = Date.UTC(dp[0], dp[1] - 1, dp[2], tp[0], tp[1]);
    var guess = base;
    for (var i = 0; i < 3; i++) guess = base - tzOffsetMs(new Date(guess));
    return new Date(guess).toISOString();
  }

  function isoToCairoWall(iso) {
    var dtf = new Intl.DateTimeFormat('en-US', {
      timeZone: CAIRO, hour12: false, year: 'numeric', month: '2-digit',
      day: '2-digit', hour: '2-digit', minute: '2-digit'
    });
    var p = {};
    dtf.formatToParts(new Date(iso)).forEach(function (x) { p[x.type] = x.value; });
    var h = p.hour === '24' ? '00' : p.hour;
    return p.year + '-' + p.month + '-' + p.day + 'T' + h + ':' + p.minute;
  }

  function niceDate(iso) {
    try {
      return new Intl.DateTimeFormat('ar-EG', {
        timeZone: CAIRO, weekday: 'long', day: 'numeric', month: 'long',
        year: 'numeric', hour: 'numeric', minute: '2-digit'
      }).format(new Date(iso));
    } catch (e) { return iso; }
  }

  function humanLeft(ms) {
    if (ms <= 0) return 'فتحت 🎉';
    var s = Math.floor(ms / 1000);
    var d = Math.floor(s / 86400); s -= d * 86400;
    var h = Math.floor(s / 3600); s -= h * 3600;
    var m = Math.floor(s / 60);
    var out = [];
    if (d) out.push(d + ' يوم');
    if (h) out.push(h + ' ساعة');
    if (!d && m) out.push(m + ' دقيقة');
    if (!d && !h && !m) out.push('أقل من دقيقة');
    return 'فاضل ' + out.join(' و ');
  }

  function startTicker(el, iso, onZero) {
    if (tickTimer) { clearInterval(tickTimer); tickTimer = null; }
    function upd() {
      if (!el || !el.isConnected) { clearInterval(tickTimer); tickTimer = null; return; }
      var ms = new Date(iso).getTime() - Date.now();
      if (ms <= 0) {
        el.textContent = 'فتحت 🎉';
        clearInterval(tickTimer); tickTimer = null;
        if (onZero) { var f = onZero; onZero = null; f(); }
        return;
      }
      el.textContent = humanLeft(ms);
    }
    upd();
    tickTimer = setInterval(upd, 1000);
  }

  /* ---------------- data ---------------- */
  async function rpc(fn, args) {
    var res = await fetch(SB_URL + '/rest/v1/rpc/' + fn, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'apikey': SB_KEY,
        'Authorization': 'Bearer ' + SB_KEY
      },
      body: JSON.stringify(args || {})
    });
    var txt = await res.text();
    var data = null;
    try { data = txt ? JSON.parse(txt) : null; } catch (e) { data = null; }
    if (!res.ok) {
      var msg = (data && (data.message || data.hint || data.details)) || ('خطأ ' + res.status);
      if (/schema cache|JWT|permission denied|does not exist/i.test(msg)) msg = 'حصلت مشكلة في الاتصال، جرّب تحديث الصفحة.';
      throw new Error(msg);
    }
    return data;
  }

  var store = {
    all: function () {
      try { return JSON.parse(localStorage.getItem('fq_mine') || '{}'); } catch (e) { return {}; }
    },
    save: function (id, obj) {
      var m = this.all(); m[id] = obj; localStorage.setItem('fq_mine', JSON.stringify(m));
    },
    get: function (id) { return this.all()[id] || null; },
    name: function () { return localStorage.getItem('fq_name') || ''; },
    setName: function (n) { try { localStorage.setItem('fq_name', n); } catch (e) {} }
  };

  function loading(txt) {
    return '<div class="loading"><div class="spin"></div>' + (txt || 'لحظة…') + '</div>';
  }

  function shareUrl(id) {
    return location.origin + location.pathname + '#/q/' + id;
  }
  function adminUrl(id, code) {
    return location.origin + location.pathname + '#/q/' + id + '/admin/' + code;
  }

  function copyText(txt, okMsg) {
    function done() { toast(okMsg || 'اتنسخ ✅'); }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txt).then(done, function () { fallbackCopy(txt); done(); });
    } else { fallbackCopy(txt); done(); }
  }
  function fallbackCopy(txt) {
    var t = document.createElement('textarea');
    t.value = txt; t.style.position = 'fixed'; t.style.opacity = '0';
    document.body.appendChild(t); t.select();
    try { document.execCommand('copy'); } catch (e) {}
    document.body.removeChild(t);
  }

  function bindCopyButtons(root) {
    root.addEventListener('click', function (e) {
      var b = e.target.closest('[data-copy]');
      if (!b) return;
      var input = b.parentElement.querySelector('input');
      copyText(input ? input.value : b.getAttribute('data-copy'), b.getAttribute('data-ok') || 'اتنسخ ✅');
    });
  }

  /* ---------------- notifications ---------------- */
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(function () {});
  }

  function armedKey(id) { return 'fq_notify_' + id; }
  function sentKey(id) { return 'fq_notified_' + id; }

  async function enableNotify(quiz) {
    if (!('Notification' in window)) {
      toast('المتصفح ده مش بيدعم الإشعارات — بس الهدايا هتفتح قدامك عادي.');
      return;
    }
    var perm = Notification.permission;
    if (perm === 'default') {
      try { perm = await Notification.requestPermission(); } catch (e) { perm = 'denied'; }
    }
    if (perm !== 'granted') {
      toast('مفيش إشعارات — أول ما تفتح الصفحة بعد الميعاد هتلاقي الهدايا فتحت.');
      return;
    }
    try { localStorage.setItem(armedKey(quiz.id), '1'); } catch (e) {}
    scheduleNotify(quiz);
    toast('تمام، هفكرك وقت الفتح لو الصفحة مفتوحة.');
    render();
  }

  function scheduleNotify(quiz) {
    var armed = null;
    try { armed = localStorage.getItem(armedKey(quiz.id)); } catch (e) {}
    if (armed !== '1') return;
    var ms = new Date(quiz.unlock_at).getTime() - Date.now();
    if (ms <= 0) { fireNotify(quiz); return; }
    if (ms < 2000000000) setTimeout(function () { fireNotify(quiz); }, ms + 400);
  }

  async function fireNotify(quiz) {
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    try { if (localStorage.getItem(sentKey(quiz.id)) === '1') return; } catch (e) {}
    try { localStorage.setItem(sentKey(quiz.id), '1'); } catch (e) {}
    var title = '🎁 الهدايا فتحت!';
    var body = 'هدايا كويز ' + quiz.owner_name + ' مستنياك — دوس تشوفها.';
    var url = shareUrl(quiz.id) + '/gifts';
    try {
      var reg = await navigator.serviceWorker.getRegistration();
      if (reg && reg.showNotification) {
        await reg.showNotification(title, { body: body, tag: 'fq-' + quiz.id, data: { url: url } });
      } else {
        new Notification(title, { body: body });
      }
    } catch (e) {
      try { new Notification(title, { body: body }); } catch (_) {}
    }
  }

  /* ---------------- question editor ---------------- */
  function editorHtml(model) {
    return model.map(function (q, i) {
      var opts = '';
      for (var j = 0; j < 4; j++) {
        opts += '<div class="opt">' +
          '<input type="radio" name="c' + i + '" value="' + j + '"' + (q.correct === j ? ' checked' : '') + ' aria-label="الإجابة الصح">' +
          '<input type="text" class="otext" data-j="' + j + '" maxlength="80" value="' + esc(q.options[j] || '') + '" placeholder="اختيار ' + (j + 1) + '">' +
          '</div>';
      }
      return '<div class="qcard" data-i="' + i + '">' +
        '<div class="qhead"><span class="lbl">سؤال ' + (i + 1) + '</span>' +
        (model.length > 1 ? '<button type="button" class="qdel">حذف</button>' : '') + '</div>' +
        '<input type="text" class="qtext" maxlength="140" value="' + esc(q.q || '') + '" placeholder="اكتب السؤال">' +
        opts +
        '<p class="hint">دوس على الدايرة اللي جنب الإجابة الصح.</p>' +
        '</div>';
    }).join('');
  }

  function bindEditor(root, holder, rerender) {
    root.addEventListener('input', function (e) {
      var card = e.target.closest('.qcard'); if (!card) return;
      var i = +card.dataset.i;
      if (e.target.classList.contains('qtext')) holder.model[i].q = e.target.value;
      if (e.target.classList.contains('otext')) holder.model[i].options[+e.target.dataset.j] = e.target.value;
    });
    root.addEventListener('change', function (e) {
      if (e.target.type !== 'radio') return;
      var card = e.target.closest('.qcard'); if (!card) return;
      holder.model[+card.dataset.i].correct = +e.target.value;
    });
    root.addEventListener('click', function (e) {
      var del = e.target.closest('.qdel');
      if (!del) return;
      var card = del.closest('.qcard');
      if (holder.model.length <= 1) { toast('لازم سؤال واحد على الأقل'); return; }
      holder.model.splice(+card.dataset.i, 1);
      rerender();
    });
  }

  function normalizeQuestions(model) {
    var out = [], bad = [];
    model.forEach(function (q, i) {
      var text = (q.q || '').trim();
      if (!text) { bad.push(i + 1); return; }
      var pairs = [];
      q.options.forEach(function (o, j) {
        var t = (o || '').trim();
        if (t) pairs.push({ t: t, ok: j === q.correct });
      });
      if (pairs.length < 2) { bad.push(i + 1); return; }
      var correct = 0;
      pairs.forEach(function (p, idx) { if (p.ok) correct = idx; });
      out.push({
        q: text.slice(0, 140),
        options: pairs.map(function (p) { return p.t.slice(0, 80); }),
        correct: correct
      });
    });
    return { questions: out, bad: bad };
  }

  /* ---------------- views ---------------- */
  function viewHome() {
    var mine = store.all();
    var ids = Object.keys(mine);
    var mineHtml = '';
    if (ids.length) {
      mineHtml = '<div class="card" style="margin-top:22px"><h3>كويزاتك</h3>' +
        '<p class="hint">بتفتح من هنا على طول من الجهاز ده.</p><div class="stack" style="margin-top:10px">' +
        ids.map(function (id) {
          var it = mine[id];
          return '<a class="btn btn-ghost" style="justify-content:space-between" href="#/q/' + id + '/admin/' + it.code + '">' +
            '<span>' + esc(it.name || 'كويز') + '</span><span style="color:#f7c159">صفحة التحكم ←</span></a>';
        }).join('') + '</div></div>';
    }

    app.innerHTML =
      '<section class="hero">' +
        '<div class="hero-badge">🎁 هدايا آخر السنة</div>' +
        '<h1>كويز <span class="grad">الأصحاب</span></h1>' +
        '<p class="lead">اعمل كويز عن نفسك، صحابك يجاوبوا ويعرفوا هم فاهمينك قد إيه… وكل واحد يسيبلك <b>هدية رسالة</b> تتقفل في الصندوق لحد أول السنة.</p>' +
        '<div class="hero-actions">' +
          '<a class="btn btn-primary" href="#/create">اعمل الكويز بتاعي</a>' +
          '<a class="btn btn-ghost" href="#/mine">نتايجي 🏆</a>' +
          '<button class="btn btn-ghost" id="haveLink">عندي لينك كويز</button>' +
        '</div>' +
      '</section>' +
      '<section class="steps">' +
        '<div class="step"><div class="n">١</div><h3>جاوب عن نفسك</h3><p>أسئلة جاهزة تعدّلها وتحط إجاباتك إنت.</p></div>' +
        '<div class="step"><div class="n">٢</div><h3>ابعت اللينك</h3><p>كل صاحبك يجاوب ويطلعله درجته ورده.</p></div>' +
        '<div class="step"><div class="n">٣</div><h3>افتحوا الهدايا</h3><p>كل الهدايا مقفولة وتتفتح مع بعض أول السنة.</p></div>' +
      '</section>' +
      mineHtml;

    document.getElementById('haveLink').addEventListener('click', function () {
      var link = prompt('حط لينك الكويز هنا:');
      if (!link) return;
      var m = link.match(/q\/([0-9a-f-]{36})/i);
      if (!m) { toast('اللينك مش مفهوم، جرّب تنسخه تاني.'); return; }
      location.hash = '#/q/' + m[1];
    });
  }

  function viewMine() {
    var mine = store.all();
    var ids = Object.keys(mine);
    var quick = '';
    if (ids.length) {
      quick = '<div class="card" style="margin-top:12px"><h3>كويزاتك على الجهاز ده</h3>' +
        '<div class="stack" style="margin-top:8px">' +
        ids.map(function (id) {
          var it = mine[id];
          return '<a class="btn btn-ghost" style="justify-content:space-between" href="#/q/' + id + '/admin/' + it.code + '">' +
            '<span>' + esc(it.name || 'كويز') + '</span><span style="color:#f7c159">النتايج ←</span></a>';
        }).join('') + '</div></div>';
    }

    app.innerHTML =
      '<h1 style="font-size:30px">نتايجي \uD83C\uDFC6</h1>' +
      '<p class="dim">حط الكود اللي جالك وقت ما عملت الكويز، وهنفتحلك صفحة نتايج كويزك إنت بس.</p>' +
      '<form class="card" id="mineForm" style="margin-top:14px" novalidate>' +
        '<label class="fld" for="mineCode">الكود أو لينك التحكم</label>' +
        '<input type="text" id="mineCode" placeholder="a6607066e8" autocomplete="off" spellcheck="false" dir="ltr" style="text-align:left">' +
        '<p class="hint">ينفع تلصق لينك التحكم كله برضه، هنطلّع منه الكود لوحده.</p>' +
        '<div id="mineErr"></div>' +
        '<button class="btn btn-primary" type="submit" id="mineBtn" style="margin-top:12px">افتح نتايجي</button>' +
      '</form>' +
      quick +
      '<div class="card"><h3>مش لاقي الكود؟</h3>' +
        '<p class="hint">الكود بيظهر مرة واحدة وقت إنشاء الكويز ومحدش يقدر يطلّعه تاني. لو الكويز اتعمل على الجهاز ده، هتلاقيه فوق على طول. غير كده، اعمل كويز جديد واحفظ الكود.</p>' +
      '</div>';

    document.getElementById('mineForm').addEventListener('submit', async function (e) {
      e.preventDefault();
      var err = document.getElementById('mineErr');
      err.innerHTML = '';
      var raw = document.getElementById('mineCode').value.trim();
      if (!raw) { err.innerHTML = '<div class="err">حط الكود الأول.</div>'; return; }
      var linkId = (raw.match(/q\/([0-9a-f-]{36})/i) || [])[1];
      var linkCode = (raw.match(/admin\/([A-Za-z0-9]+)/) || [])[1];
      if (linkId && linkCode) { location.hash = '#/q/' + linkId + '/admin/' + linkCode; return; }
      var code = linkCode || raw.replace(/[^A-Za-z0-9]/g, '');
      if (code.length < 4) { err.innerHTML = '<div class="err">الكود قصير — راجع اللي جالك وقت الإنشاء.</div>'; return; }
      var btn = document.getElementById('mineBtn');
      btn.disabled = true; btn.textContent = 'بندوّر…';
      try {
        var res = await rpc('fq_lookup_code', { p_code: code });
        if (!res || !res.found) {
          err.innerHTML = '<div class="err">مفيش كويز بالكود ده. راجع الكود وجرب تاني.</div>';
          btn.disabled = false; btn.textContent = 'افتح نتايجي';
          return;
        }
        var prev = store.get(res.id) || {};
        store.save(res.id, { code: code, name: prev.name || '' });
        location.hash = '#/q/' + res.id + '/admin/' + code;
      } catch (ex) {
        err.innerHTML = '<div class="err">' + esc(ex.message) + '</div>';
        btn.disabled = false; btn.textContent = 'افتح نتايجي';
      }
    });
  }

  function viewCreate() {
    var holder = {
      model: D.questions.map(function (q) {
        return { q: q.q, options: q.options.slice(), correct: q.correct };
      })
    };

    app.innerHTML =
      '<h1 style="font-size:30px">اعمل كويزك</h1>' +
      '<p class="dim">كل حاجة تقدر تعدّلها، واللينك بيطلع على طول.</p>' +
      '<form id="createForm" class="card" style="margin-top:16px" novalidate>' +
        '<label class="fld" for="ownerName">اسمك</label>' +
        '<input type="text" id="ownerName" maxlength="40" placeholder="اكتب اسمك زي ما صحابك يعرفوك" value="' + esc(store.name()) + '">' +
        '<label class="fld" for="unlockAt">الهدايا تتفتح امتى؟ (بتوقيت القاهرة)</label>' +
        '<input type="datetime-local" id="unlockAt" value="' + D.defaultUnlockLocal + '">' +
        '<p class="hint">ده الميعاد اللي كل الهدايا هتفتح فيه مع بعض. تقدر تغيّره بعدين من صفحة التحكم.</p>' +
        '<h2 style="margin-top:24px">الأسئلة</h2>' +
        '<p class="hint">دي أسئلة جاهزة على نمط اللي منتشر، وإجاباتها اللي تحت متعلقة بيك — عدّل أي حاجة على مزاجك.</p>' +
        '<div id="editor" style="margin-top:12px"></div>' +
        '<button type="button" class="btn btn-ghost" id="addQ" style="margin-bottom:14px">+ زوّد سؤال</button>' +
        '<div id="createErr"></div>' +
        '<button type="submit" class="btn btn-primary" id="createBtn">اعمل الكويز وطلّع اللينك</button>' +
      '</form>';

    var ed = document.getElementById('editor');
    function rerender() { ed.innerHTML = editorHtml(holder.model); }
    rerender();
    bindEditor(ed, holder, rerender);

    document.getElementById('addQ').addEventListener('click', function () {
      if (holder.model.length >= 30) { toast('الحد الأقصى ٣٠ سؤال'); return; }
      holder.model.push({ q: '', options: ['', '', '', ''], correct: 0 });
      rerender();
      ed.lastElementChild.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });

    document.getElementById('createForm').addEventListener('submit', async function (e) {
      e.preventDefault();
      var err = document.getElementById('createErr');
      err.innerHTML = '';
      var name = document.getElementById('ownerName').value.trim();
      if (!name) { err.innerHTML = '<div class="err">اكتب اسمك الأول.</div>'; return; }
      var norm = normalizeQuestions(holder.model);
      if (norm.bad.length) {
        err.innerHTML = '<div class="err">سؤال ' + norm.bad.join(' و ') + ' ناقص — محتاج سؤال وإجابتين على الأقل.</div>';
        return;
      }
      var unlockVal = document.getElementById('unlockAt').value;
      if (!unlockVal) { err.innerHTML = '<div class="err">اختار ميعاد فتح الهدايا.</div>'; return; }
      var btn = document.getElementById('createBtn');
      btn.disabled = true; btn.textContent = 'بيتعمل…';
      try {
        var res = await rpc('fq_create_quiz', {
          p_owner_name: name,
          p_questions: norm.questions,
          p_unlock_at: cairoWallToISO(unlockVal)
        });
        store.setName(name);
        store.save(res.id, { code: res.code, name: name });
        showCreated(res.id, res.code, name, res.unlock_at);
      } catch (ex) {
        err.innerHTML = '<div class="err">' + esc(ex.message) + '</div>';
        btn.disabled = false; btn.textContent = 'اعمل الكويز وطلّع اللينك';
      }
    });
  }

  function showCreated(id, code, name, unlockAt) {
    var link = shareUrl(id);
    var text = 'اعمل الكويز بتاعي واعرف انت فاهمني قد إيه: ' + link;
    app.innerHTML =
      '<div class="ok-box">تمام يا ' + esc(name) + ' — الكويز بقى جاهز 🎉</div>' +
      '<div class="card">' +
        '<h3>لينك الكويز</h3><p class="hint">ده اللي تبعته لصحابك.</p>' +
        '<div class="linkbox"><input type="text" readonly value="' + esc(link) + '"><button class="copy" data-copy>انسخ</button></div>' +
        '<a class="btn btn-primary" style="margin-top:6px" target="_blank" rel="noopener" href="https://wa.me/?text=' + encodeURIComponent(text) + '">ابعته على واتساب</a>' +
      '</div>' +
      '<div class="card">' +
        '<h3>لينك التحكم بتاعك 🔑</h3>' +
        '<p class="hint">ده بتاعك إنت بس — منه تعدّل الأسئلة وتغيّر ميعاد الفتح وتشوف مين جاوب. متبعتوش لحد.</p>' +
        '<p class="hint">كودك: <b style="color:#f7c159;direction:ltr;display:inline-block;letter-spacing:1px">' + esc(code) + '</b> — تقدر تدخل بيه في أي وقت من «نتايجي 🏆» في الصفحة الرئيسية، حتى من جهاز تاني.</p>' +
        '<div class="linkbox"><input type="text" readonly value="' + esc(adminUrl(id, code)) + '"><button class="copy" data-copy>انسخ</button></div>' +
        '<a class="btn btn-ghost" style="margin-top:6px" href="#/q/' + id + '/admin/' + code + '">افتح صفحة التحكم</a>' +
      '</div>' +
      '<div class="card"><h3>الهدايا هتفتح</h3><p class="dim">' + esc(niceDate(unlockAt)) + '</p></div>';
    bindCopyButtons(app);
  }

  async function viewQuiz(id) {
    app.innerHTML = loading();
    var q;
    try { q = await rpc('fq_get_quiz', { p_id: id }); }
    catch (e) { app.innerHTML = '<div class="card"><div class="err">' + esc(e.message) + '</div></div>'; return; }
    if (!q || !q.found) {
      app.innerHTML = '<div class="card" style="margin-top:30px"><h2>الكويز مش موجود</h2>' +
        '<p class="dim">يمكن اللينك غلط أو الكويز اتشال.</p><a class="btn btn-primary" href="#/">ارجع للرئيسية</a></div>';
      return;
    }
    var armed = false;
    try { armed = localStorage.getItem(armedKey(id)) === '1'; } catch (e) {}
    if (q.unlocked) { fireNotify(q); }

    var giftBlock = q.unlocked
      ? '<div class="card"><h3>🎁 الهدايا فتحت</h3><p class="dim">' + (q.gift_count ? 'الهدايا: ' + q.gift_count : 'لسه مفيش هدايا') + '</p>' +
        '<a class="btn btn-gold" href="#/q/' + id + '/gifts">شوف الهدايا</a></div>'
      : '<div class="locked"><div class="lock">🔒</div><h3>صندوق الهدايا مقفول</h3>' +
        '<p class="dim" style="margin:0">كل هدية بتتحفظ ومحدش يشوفها — ولا إنت — لحد الميعاد.</p>' +
        '<div class="cd" id="cd"></div>' +
        '<div class="cnt">' + (q.gift_count ? 'الهدايا في الصندوق: ' + q.gift_count : 'لسه مفيش هدايا جوه الصندوق') + '</div>' +
        '<div style="margin-top:12px;font-size:13px;color:#9b8a95">' + esc(niceDate(q.unlock_at)) + '</div>' +
        '</div>';

    app.innerHTML =
      '<div class="quiz-hero">' +
        '<div class="hero-badge">كويز أصحاب</div>' +
        '<div class="quiz-name">' + esc(q.owner_name) + '</div>' +
        '<p class="dim">' + q.questions.length + ' سؤال عن ' + esc(q.owner_name) + ' — اعرف انت فاهمه قد إيه.</p>' +
        '<div class="pills"><span class="pill">' + q.questions.length + ' أسئلة</span><span class="pill">درجة ورد على طول</span><span class="pill">هدية آخر السنة</span></div>' +
        '<a class="btn btn-primary" href="#/q/' + id + '/play">يلا نبدأ</a>' +
        '<div style="height:10px"></div>' +
        '<a class="btn btn-ghost" href="#/q/' + id + '/gift">مش فاضي تلعب؟ ابعت هدية على طول</a>' +
      '</div>' +
      '<div style="margin-top:18px">' + giftBlock + '</div>' +
      (q.unlocked ? '' :
        '<div class="card" style="margin-top:12px"><h3>🔔 فكرني لما تفتح</h3>' +
        '<p class="hint">هنبعتلك إشعار لحظة ما الهدايا تفتح — بس لو الصفحة مفتوحة في التاب ساعتها. لو التاب مقفول، أول ما تفتح الموقع هتلاقي الهدايا فتحت.</p>' +
        '<button class="btn btn-ghost btn-sm" id="notifyBtn" style="margin-top:6px">' + (armed ? 'الإشعار متظبط ✅' : 'شغّل الإشعار') + '</button></div>');

    var cd = document.getElementById('cd');
    if (cd) startTicker(cd, q.unlock_at, function () { render(); });
    scheduleNotify(q);

    var nb = document.getElementById('notifyBtn');
    if (nb) nb.addEventListener('click', function () { enableNotify(q); });
  }

  var play = { quiz: null, idx: 0, answers: [] };

  async function viewPlay(id) {
    app.innerHTML = loading();
    var q;
    try { q = await rpc('fq_get_quiz', { p_id: id }); }
    catch (e) { app.innerHTML = '<div class="card"><div class="err">' + esc(e.message) + '</div></div>'; return; }
    if (!q || !q.found) { location.hash = '#/q/' + id; return; }
    play = { quiz: q, idx: 0, answers: [] };
    nameGate();
  }

  function nameGate() {
    var q = play.quiz;
    app.innerHTML =
      '<div class="card" style="margin-top:20px">' +
        '<h2 style="margin-top:0">قبل ما نبدأ</h2>' +
        '<p class="dim">اسمك إيه؟ عشان ' + esc(q.owner_name) + ' يعرف مين جاوب ومين ساب الهدية.</p>' +
        '<input type="text" id="playerName" maxlength="40" placeholder="اسمك" value="' + esc(store.name()) + '">' +
        '<p class="hint">لو الجهاز ده بيستخدمه أكتر من واحد، اكتب اسمك إنت قبل ما تبدأ.</p>' +
        '<div style="height:12px"></div>' +
        '<button class="btn btn-primary" id="startBtn">يلا نبدأ</button>' +
      '</div>';
    var go = function () {
      var n = document.getElementById('playerName').value.trim();
      if (!n) { toast('اكتب اسمك الأول'); return; }
      store.setName(n);
      startPlay(n);
    };
    document.getElementById('startBtn').addEventListener('click', go);
    document.getElementById('playerName').addEventListener('keydown', function (e) { if (e.key === 'Enter') go(); });
    document.getElementById('playerName').focus();
  }

  function startPlay(name) {
    play.name = name;
    renderQuestion();
  }

  function renderQuestion() {
    var q = play.quiz;
    var i = play.idx;
    var item = q.questions[i];
    var pct = Math.round((i / q.questions.length) * 100);
    var choices = item.options.map(function (o, j) {
      return '<button type="button" class="choice" data-j="' + j + '"><span class="k">' + (j + 1) + '</span><span>' + esc(o) + '</span></button>';
    }).join('');

    app.innerHTML =
      '<div class="qmeta">سؤال ' + (i + 1) + ' من ' + q.questions.length + ' · كويز ' + esc(q.owner_name) + '</div>' +
      '<div class="progress"><i style="width:' + pct + '%"></i></div>' +
      '<div class="qtext">' + esc(item.q) + '</div>' +
      '<div id="choices">' + choices + '</div>' +
      (i > 0 ? '<button class="btn btn-ghost btn-sm" id="backBtn" style="margin-top:6px">← السؤال اللي فات</button>' : '');

    var box = document.getElementById('choices');
    box.addEventListener('click', function (e) {
      var b = e.target.closest('.choice'); if (!b) return;
      var j = +b.dataset.j;
      play.answers[i] = j;
      box.querySelectorAll('.choice').forEach(function (c) { c.classList.remove('sel'); });
      b.classList.add('sel');
      setTimeout(function () {
        if (play.idx < q.questions.length - 1) { play.idx++; renderQuestion(); }
        else finishPlay();
      }, 220);
    });
    var back = document.getElementById('backBtn');
    if (back) back.addEventListener('click', function () { play.idx--; renderQuestion(); });
  }

  async function finishPlay() {
    var q = play.quiz;
    app.innerHTML = loading('بنجهّز نتيجتك…');
    var answers = [];
    for (var i = 0; i < q.questions.length; i++) answers.push(play.answers[i] == null ? -1 : play.answers[i]);
    try {
      var res = await rpc('fq_submit', { p_id: q.id, p_friend_name: play.name, p_answers: answers });
      renderResult(q, res);
    } catch (e) {
      app.innerHTML = '<div class="card"><div class="err">' + esc(e.message) + '</div>' +
        '<a class="btn btn-ghost" href="#/q/' + q.id + '/play">جرّب تاني</a></div>';
    }
  }

  function renderResult(q, res) {
    var pct = res.total ? Math.round((res.score / res.total) * 100) : 0;
    var v = D.verdicts.filter(function (x) { return pct >= x.min; })[0] || D.verdicts[D.verdicts.length - 1];
    var marks = q.questions.map(function (item, i) {
      var ok = res.correct && res.correct[i];
      return '<div class="mark ' + (ok ? 'ok' : 'no') + '"><span class="ic">' + (ok ? '✓' : '✕') + '</span>' +
        '<span class="t">' + esc(item.q) + '</span></div>';
    }).join('');

    app.innerHTML =
      '<div class="score-wrap">' +
        '<div class="score-big">' + res.score + '/' + res.total + '</div>' +
        '<div class="score-of">' + pct + '%</div>' +
        '<div class="dim" style="font-size:14px;margin-top:8px">اتسجل باسم: <b>' + esc(play.name) + '</b></div>' +
        '<div class="verdict">' + esc(v.t) + '</div>' +
        '<div class="verdict-d">' + esc(v.d) + '</div>' +
      '</div>' +
      '<div class="card">' +
        '<h3>دلوقتي سيب هدية لـ' + esc(q.owner_name) + ' 🎁</h3>' +
        '<p class="hint">رسالة كلام بس. هتتقفل في الصندوق وتتفتح مع كل الهدايا يوم ' + esc(niceDate(q.unlock_at)) + '.</p>' +
        '<a class="btn btn-gold" style="margin-top:8px" href="#/q/' + q.id + '/gift">اكتب الهدية</a>' +
      '</div>' +
      '<div class="card"><h3>إجاباتك</h3><div class="marks">' + marks + '</div></div>' +
      '<div class="card"><h3>خلي غيرك يجرب</h3>' +
        '<div class="linkbox"><input type="text" readonly value="' + esc(shareUrl(q.id)) + '"><button class="copy" data-copy>انسخ</button></div>' +
        '<a class="btn btn-ghost" href="#/create" style="margin-top:8px">اعمل كويزك إنت كمان</a></div>';
    bindCopyButtons(app);
  }

  async function viewGift(id) {
    app.innerHTML = loading();
    var q;
    try { q = await rpc('fq_get_quiz', { p_id: id }); }
    catch (e) { app.innerHTML = '<div class="card"><div class="err">' + esc(e.message) + '</div></div>'; return; }
    if (!q || !q.found) { app.innerHTML = '<div class="card"><h2>الكويز مش موجود</h2></div>'; return; }

    app.innerHTML =
      '<h1 style="font-size:28px">هدية لـ' + esc(q.owner_name) + ' 🎁</h1>' +
      '<p class="dim">كلام من قلبك، ومحدش هيشوفه — ولا ' + esc(q.owner_name) + ' نفسه — قبل ' + esc(niceDate(q.unlock_at)) + '.</p>' +
      '<form class="card" id="giftForm" novalidate>' +
        '<label class="fld" for="gName">اسمك</label>' +
        '<input type="text" id="gName" maxlength="40" value="' + esc(store.name()) + '" placeholder="اسمك">' +
        '<label class="fld" for="gMsg">رسالتك</label>' +
        '<textarea id="gMsg" maxlength="600" placeholder="اكتب اللي نفسك تقوله…"></textarea>' +
        '<p class="hint"><span id="gCount">0</span>/600</p>' +
        '<div id="giftErr"></div>' +
        '<button type="submit" class="btn btn-primary" id="giftBtn">اقفل الهدية في الصندوق 🔒</button>' +
      '</form>';

    var msg = document.getElementById('gMsg');
    var cnt = document.getElementById('gCount');
    msg.addEventListener('input', function () { cnt.textContent = msg.value.length; });

    document.getElementById('giftForm').addEventListener('submit', async function (e) {
      e.preventDefault();
      var err = document.getElementById('giftErr');
      err.innerHTML = '';
      var name = document.getElementById('gName').value.trim();
      var text = msg.value.trim();
      if (!name) { err.innerHTML = '<div class="err">اكتب اسمك.</div>'; return; }
      if (!text) { err.innerHTML = '<div class="err">اكتب رسالتك.</div>'; return; }
      var btn = document.getElementById('giftBtn');
      btn.disabled = true; btn.textContent = 'بيتقفل…';
      try {
        var res = await rpc('fq_add_gift', { p_id: id, p_friend_name: name, p_message: text });
        store.setName(name);
        app.innerHTML =
          '<div class="ok-box">هديتك اتقفلت في الصندوق 🔒</div>' +
          '<div class="card"><h3>الهدايا في الصندوق دلوقتي: ' + res.count + '</h3>' +
          '<p class="dim">كلهم هيتفتحوا مع بعض يوم ' + esc(niceDate(q.unlock_at)) + '.</p>' +
          '<a class="btn btn-primary" href="#/q/' + id + '">ارجع للكويز</a>' +
          '<div style="height:8px"></div>' +
          '<a class="btn btn-ghost" href="#/q/' + id + '/play">لسه مجاوبتش الكويز؟ يلا</a></div>';
      } catch (ex) {
        err.innerHTML = '<div class="err">' + esc(ex.message) + '</div>';
        btn.disabled = false; btn.textContent = 'اقفل الهدية في الصندوق 🔒';
      }
    });
  }

  async function viewGifts(id) {
    app.innerHTML = loading();
    var g;
    try { g = await rpc('fq_get_gifts', { p_id: id }); }
    catch (e) { app.innerHTML = '<div class="card"><div class="err">' + esc(e.message) + '</div></div>'; return; }

    if (g.locked) {
      app.innerHTML =
        '<div class="locked" style="margin-top:20px">' +
          '<div class="lock">🔒</div>' +
          '<h3>لسه مقفول</h3>' +
          '<p class="dim" style="margin:0">الهدايا هتفتح كلها مع بعض.</p>' +
          '<div class="cd" id="cd"></div>' +
          '<div class="cnt">' + (g.count ? 'الهدايا المستنية: ' + g.count : 'لسه مفيش هدايا') + '</div>' +
          '<div style="margin-top:12px;font-size:13px;color:#9b8a95">' + esc(niceDate(g.unlock_at)) + '</div>' +
        '</div>' +
        '<a class="btn btn-ghost" style="margin-top:14px" href="#/q/' + id + '">ارجع للكويز</a>';
      var cd = document.getElementById('cd');
      startTicker(cd, g.unlock_at, function () { render(); });
      return;
    }

    app.innerHTML =
      '<h1 style="font-size:28px">الهدايا 🎁</h1>' +
      '<p class="dim">' + (g.count ? 'الهدايا: ' + g.count : 'مفيش هدايا لسه') + '</p>' +
      '<div class="gift-list">' +
      (g.gifts || []).map(function (x) {
        return '<div class="gift"><div class="who">🎁 ' + esc(x.name) + '</div>' +
          '<div class="msg">' + esc(x.message) + '</div>' +
          '<div class="when">' + esc(niceDate(x.at)) + '</div></div>';
      }).join('') +
      '</div>' +
      '<a class="btn btn-ghost" style="margin-top:16px" href="#/q/' + id + '">ارجع للكويز</a>';
  }

  async function viewAdmin(id, code) {
    app.innerHTML = loading();
    var v;
    try { v = await rpc('fq_owner_view', { p_id: id, p_code: code }); }
    catch (e) {
      app.innerHTML = '<div class="card" style="margin-top:20px"><h2>مش هيفتح</h2>' +
        '<div class="err">' + esc(e.message) + '</div>' +
        '<a class="btn btn-ghost" href="#/">ارجع للرئيسية</a></div>';
      return;
    }
    var holder = {
      model: v.questions.map(function (q) {
        return { q: q.q, options: (q.options || []).slice(0, 4), correct: q.correct || 0 };
      })
    };
    var allResp = (v.responses || []).slice();
    var byName = {};
    allResp.forEach(function (r) {
      var key = String(r.name || '').trim().toLowerCase() || '\u2014';
      var pct = r.total ? r.score / r.total : 0;
      var cur = byName[key];
      if (!cur) { byName[key] = { name: r.name, score: r.score, total: r.total, at: r.at, tries: 1 }; return; }
      cur.tries += 1;
      var curPct = cur.total ? cur.score / cur.total : 0;
      if (pct > curPct || (pct === curPct && String(r.at) < String(cur.at))) {
        cur.name = r.name; cur.score = r.score; cur.total = r.total; cur.at = r.at;
      }
    });
    var resp = Object.keys(byName).map(function (k) { return byName[k]; }).sort(function (a, b) {
      var pa = a.total ? a.score / a.total : 0, pb = b.total ? b.score / b.total : 0;
      if (pb !== pa) return pb - pa;
      return String(a.at) < String(b.at) ? -1 : 1;
    });
    var answered = resp.length;
    var totalAnswers = allResp.length;
    var avg = answered ? Math.round(resp.reduce(function (sum, r) { return sum + (r.total ? (r.score / r.total) * 100 : 0); }, 0) / answered) : 0;
    var best = answered ? resp[0] : null;
    var medals = ['\uD83E\uDD47', '\uD83E\uDD48', '\uD83E\uDD49'];
    var rankHtml = resp.map(function (r, i) {
      var pct = r.total ? Math.round((r.score / r.total) * 100) : 0;
      return '<div class="rrow">' +
        '<div class="rtop"><span class="rname">' + (i < 3 ? medals[i] + ' ' : '') + esc(r.name) +
          (r.tries > 1 ? ' <em class="tries">\u00d7' + r.tries + '</em>' : '') + '</span>' +
        '<span class="rscore">' + r.score + '/' + r.total + ' <em>' + pct + '%</em></span></div>' +
        '<div class="rbar"><i style="width:' + pct + '%"></i></div>' +
        '<div class="rtime">' + esc(niceDate(r.at)) + '</div>' +
        '</div>';
    }).join('');

    var scoresCard =
      '<div class="card">' +
        '<h3>\u0627\u0644\u0646\u062a\u0627\u064a\u062c \uD83C\uDFC6</h3>' +
        '<p class="hint">\u062f\u064a \u0646\u062a\u0627\u064a\u062c \u0643\u0648\u064a\u0632\u0643 \u0625\u0646\u062a \u0628\u0633 \u2014 \u0623\u064a \u062d\u062f \u062a\u0627\u0646\u064a \u0628\u064a\u0641\u062a\u062d \u0627\u0644\u0644\u064a\u0646\u0643 \u0627\u0644\u0639\u0627\u062f\u064a \u0645\u0634 \u0628\u064a\u0634\u0648\u0641\u0647\u0627.</p>' +
        (answered
          ? '<div class="stats">' +
              '<div class="stat"><b>' + answered + '</b><span>\u062c\u0627\u0648\u0628\u0648\u0627</span></div>' +
              '<div class="stat"><b>' + avg + '%</b><span>\u0645\u062a\u0648\u0633\u0637 \u0627\u0644\u062f\u0631\u062c\u0627\u062a</span></div>' +
              '<div class="stat"><b>' + best.score + '/' + best.total + '</b><span>\u0623\u0639\u0644\u0649 \u062f\u0631\u062c\u0629</span></div>' +
            '</div>' +
            '<div class="rank">' + rankHtml + '</div>' +
            '<p class="hint" style="margin-top:12px">' +
              (totalAnswers === answered
                ? 'الإجمالي ' + totalAnswers + ' إجابة.'
                : 'الإجمالي ' + totalAnswers + ' إجابة من ' + answered + ' اسم — بنعرض أفضل درجة لكل اسم.') +
            '</p>'
          : '<p class="dim">\u0644\u0633\u0647 \u0645\u062d\u062f\u0634 \u062c\u0627\u0648\u0628. \u0627\u0628\u0639\u062a \u0644\u064a\u0646\u0643 \u0627\u0644\u0643\u0648\u064a\u0632 \u0644\u0635\u062d\u0627\u0628\u0643.</p>') +
      '</div>';

    app.innerHTML =
      '<h1 style="font-size:28px">تحكم كويز ' + esc(v.owner_name) + '</h1>' +
      scoresCard +
      '<div class="card">' +
        '<h3>لينك الكويز</h3>' +
        '<div class="linkbox"><input type="text" readonly value="' + esc(shareUrl(id)) + '"><button class="copy" data-copy>انسخ</button></div>' +
        '<a class="btn btn-ghost" style="margin-top:8px" href="#/q/' + id + '">شوف صفحة الكويز</a>' +
      '</div>' +
      '<div class="card">' +
        '<h3>ميعاد فتح الهدايا</h3>' +
        '<p class="hint">' + esc(niceDate(v.unlock_at)) + ' (بتوقيت القاهرة)</p>' +
        '<input type="datetime-local" id="unlockAt" value="' + esc(isoToCairoWall(v.unlock_at)) + '">' +
        '<div style="height:10px"></div>' +
        '<button class="btn btn-primary btn-sm" id="saveDate">حفظ الميعاد</button>' +
      '</div>' +
      '<div class="card">' +
        '<h3>الهدايا</h3>' +
        '<p class="dim">' + (v.gift_count ? 'الهدايا في الصندوق: ' + v.gift_count : 'لسه مفيش هدايا') + ' — ' + (v.unlocked ? 'الصندوق فتح.' : 'الصندوق مقفول لحد الميعاد، حتى عليك.') + '</p>' +
        '<a class="btn btn-gold btn-sm" href="#/q/' + id + '/gifts">' + (v.unlocked ? 'افتح الهدايا' : 'شوف الصندوق') + '</a>' +
      '</div>' +
      '<div class="card">' +
        '<h3>الأسئلة</h3>' +
        '<p class="hint">عدّل أي حاجة وبعدين احفظ.</p>' +
        '<div id="editor" style="margin-top:12px"></div>' +
        '<button type="button" class="btn btn-ghost btn-sm" id="addQ">+ زوّد سؤال</button>' +
        '<div id="saveErr"></div>' +
        '<button type="button" class="btn btn-primary" id="saveQs" style="margin-top:12px">حفظ الأسئلة</button>' +
      '</div>' +
      '<div class="card">' +
        '<h3>لينك التحكم</h3>' +
        '<p class="hint">متبعتوش لحد — أي حد معاه يعدّل الكويز.</p>' +
        '<div class="linkbox"><input type="text" readonly value="' + esc(adminUrl(id, code)) + '"><button class="copy" data-copy>انسخ</button></div>' +
      '</div>';

    bindCopyButtons(app);

    var ed = document.getElementById('editor');
    function rerender() { ed.innerHTML = editorHtml(holder.model); }
    rerender();
    bindEditor(ed, holder, rerender);
    document.getElementById('addQ').addEventListener('click', function () {
      if (holder.model.length >= 30) { toast('الحد الأقصى ٣٠ سؤال'); return; }
      holder.model.push({ q: '', options: ['', '', '', ''], correct: 0 });
      rerender();
    });

    document.getElementById('saveQs').addEventListener('click', async function () {
      var err = document.getElementById('saveErr');
      err.innerHTML = '';
      var norm = normalizeQuestions(holder.model);
      if (norm.bad.length) {
        err.innerHTML = '<div class="err">سؤال ' + norm.bad.join(' و ') + ' ناقص.</div>';
        return;
      }
      var btn = document.getElementById('saveQs');
      btn.disabled = true; btn.textContent = 'بيتحفظ…';
      try {
        await rpc('fq_update_quiz', { p_id: id, p_code: code, p_questions: norm.questions });
        toast('الأسئلة اتحفظت ✅');
      } catch (e) {
        err.innerHTML = '<div class="err">' + esc(e.message) + '</div>';
      }
      btn.disabled = false; btn.textContent = 'حفظ الأسئلة';
    });

    document.getElementById('saveDate').addEventListener('click', async function () {
      var val = document.getElementById('unlockAt').value;
      if (!val) { toast('اختار ميعاد'); return; }
      var btn = document.getElementById('saveDate');
      btn.disabled = true; btn.textContent = 'بيتحفظ…';
      try {
        await rpc('fq_update_quiz', { p_id: id, p_code: code, p_unlock_at: cairoWallToISO(val) });
        toast('الميعاد اتظبط ✅');
        render();
      } catch (e) {
        toast(e.message);
        btn.disabled = false; btn.textContent = 'حفظ الميعاد';
      }
    });
  }

  /* ---------------- router ---------------- */
  function render() {
    if (tickTimer) { clearInterval(tickTimer); tickTimer = null; }
    var h = (location.hash || '').replace(/^#\/?/, '');
    var p = h.split('/').filter(Boolean);
    window.scrollTo(0, 0);
    if (!p.length) return viewHome();
    if (p[0] === 'create') return viewCreate();
    if (p[0] === 'mine') return viewMine();
    if (p[0] === 'q' && p[1]) {
      var id = p[1];
      if (!/^[0-9a-f-]{36}$/i.test(id)) { app.innerHTML = '<div class="card"><h2>لينك غلط</h2></div>'; return; }
      if (p[2] === 'play') return viewPlay(id);
      if (p[2] === 'gift') return viewGift(id);
      if (p[2] === 'gifts') return viewGifts(id);
      if (p[2] === 'admin' && p[3]) return viewAdmin(id, p[3]);
      return viewQuiz(id);
    }
    return viewHome();
  }

  window.addEventListener('hashchange', render);
  render();
})();
