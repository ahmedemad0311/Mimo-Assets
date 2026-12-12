/* Mimo Arcade - hub: game list, cards, score tabs. */
(function () {
  'use strict';

  /* Every finished game goes here. */
  var GAMES = [
    {
      id: 'jet',
      name: 'Mimo Jet',
      ar: 'صاروخ ميمو',
      en: 'Mimo Jet',
      href: 'games/jet/',
      verb: 'طيران',
      line: 'صاروخ بيطير بين حواجز حمرا. ادفعه لفوق، لمّ الكور، وابعد عن الطوب.',
      art: artJet
    },
    {
      id: 'sadd',
      name: 'Mimo Sadd',
      ar: 'صدّ',
      en: 'Sadd',
      href: 'games/sadd/',
      verb: 'صد',
      line: 'مضرب بيلف حوالين حلقة والكورة مش بتقف. امنعها تهرب وكسّر الطوب.',
      art: artSadd
    },
    {
      id: 'wameed',
      name: 'Mimo Wameed',
      ar: 'وميض',
      en: 'Wameed',
      href: 'games/wameed/',
      verb: 'ذاكرة',
      line: 'أربع مربعات بتنوّر بترتيب. افتكره وكرره، وكل جولة تزيد لمعة.',
      art: artWameed
    },
    {
      id: 'nabd',
      name: 'Mimo Nabd',
      ar: 'نبض',
      en: 'Nabd',
      href: 'games/nabd/',
      verb: 'توقيت',
      line: 'مؤشر بيمشي على شريط ومنطقة بيضا صغيرة. وقّفه في نصها بالظبط.',
      art: artNabd
    }
  ];

  /* ---------- cover art (inline SVG, drawn by hand) ---------- */
  function artJet() {
    var stars = '';
    var pts = [[24, 30], [58, 74], [92, 22], [140, 58], [176, 34], [206, 70], [242, 26], [286, 58], [40, 140], [96, 128], [150, 150], [200, 132], [300, 118], [14, 96]];
    for (var i = 0; i < pts.length; i++) {
      stars += '<circle cx="' + pts[i][0] + '" cy="' + pts[i][1] + '" r="' + (i % 3 === 0 ? 1.6 : 1.1) + '"/>';
    }
    return '' +
      '<svg viewBox="0 0 320 180" preserveAspectRatio="xMidYMid slice" role="img" aria-label="Mimo Jet">' +
      '<defs>' +
      '<linearGradient id="jsky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#171020"/><stop offset="1" stop-color="#0a0a0e"/></linearGradient>' +
      '<linearGradient id="jflame" x1="1" y1="0" x2="0" y2="0"><stop offset="0" stop-color="#ffe3e5"/><stop offset=".4" stop-color="#ff4757"/><stop offset="1" stop-color="#d63031" stop-opacity="0"/></linearGradient>' +
      '<radialGradient id="jglow"><stop offset="0" stop-color="#ff4757" stop-opacity=".5"/><stop offset="1" stop-color="#ff4757" stop-opacity="0"/></radialGradient>' +
      '</defs>' +
      '<rect width="320" height="180" fill="url(#jsky)"/>' +
      '<g fill="#ffffff" opacity=".5">' + stars + '</g>' +
      '<circle cx="230" cy="92" r="76" fill="url(#jglow)"/>' +
      '<g stroke="#ff4757" stroke-opacity=".22" stroke-width="2" stroke-linecap="round">' +
      '<line x1="30" y1="46" x2="86" y2="46"/><line x1="18" y1="112" x2="70" y2="112"/><line x1="44" y1="150" x2="104" y2="150"/>' +
      '</g>' +
      '<rect x="252" y="-4" width="26" height="58" rx="7" fill="#d63031"/>' +
      '<rect x="252" y="118" width="26" height="66" rx="7" fill="#d63031"/>' +
      '<rect x="252" y="56" width="26" height="6" rx="3" fill="#ff8a92"/>' +
      '<rect x="252" y="114" width="26" height="6" rx="3" fill="#ff8a92"/>' +
      '<rect x="300" y="-4" width="24" height="36" rx="7" fill="#8f1d1e"/>' +
      '<rect x="300" y="104" width="24" height="80" rx="7" fill="#8f1d1e"/>' +
      '<circle cx="265" cy="88" r="12" fill="none" stroke="#ff4757" stroke-opacity=".45" stroke-width="2"/>' +
      '<circle cx="265" cy="88" r="6.5" fill="#ffffff"/>' +
      '<g transform="translate(132,92) rotate(-10)">' +
      '<path d="M-40,0 L-64,0" stroke="url(#jflame)" stroke-width="12" stroke-linecap="round"/>' +
      '<path d="M-26,-13 L4,-13 Q26,0 4,13 L-26,13 Q-34,0 -26,-13 Z" fill="#f7f7fa"/>' +
      '<path d="M4,-13 Q26,0 4,13 Z" fill="#d63031"/>' +
      '<circle cx="-6" cy="0" r="5.2" fill="#0d0d12"/>' +
      '<circle cx="-6" cy="0" r="2" fill="#ff4757"/>' +
      '<path d="M-26,-13 L-40,-24 L-30,-7 Z" fill="#d63031"/>' +
      '<path d="M-26,13 L-40,24 L-30,7 Z" fill="#d63031"/>' +
      '</g>' +
      '</svg>';
  }

  function artSadd() {
    var bricks = '';
    var cx = 160, cy = 90;
    var rings = [{ r: 44, n: 11, w: 12 }, { r: 64, n: 13, w: 12 }];
    for (var ri = 0; ri < rings.length; ri++) {
      var ring = rings[ri];
      var stepA = (Math.PI * 2) / ring.n;
      for (var i = 0; i < ring.n; i++) {
        var a0 = i * stepA + 0.05, a1 = (i + 1) * stepA - 0.05;
        var x0 = cx + Math.cos(a0) * (ring.r - ring.w / 2), y0 = cy + Math.sin(a0) * (ring.r - ring.w / 2);
        var x1 = cx + Math.cos(a1) * (ring.r + ring.w / 2), y1 = cy + Math.sin(a1) * (ring.r + ring.w / 2);
        bricks += '<path d="M' + x0.toFixed(1) + ',' + y0.toFixed(1) +
          ' A' + (ring.r - ring.w / 2) + ',' + (ring.r - ring.w / 2) + ' 0 0 1 ' +
          (cx + Math.cos(a1) * (ring.r - ring.w / 2)).toFixed(1) + ',' + (cy + Math.sin(a1) * (ring.r - ring.w / 2)).toFixed(1) +
          ' L' + (cx + Math.cos(a1) * (ring.r + ring.w / 2)).toFixed(1) + ',' + (cy + Math.sin(a1) * (ring.r + ring.w / 2)).toFixed(1) +
          ' A' + (ring.r + ring.w / 2) + ',' + (ring.r + ring.w / 2) + ' 0 0 0 ' +
          (cx + Math.cos(a0) * (ring.r + ring.w / 2)).toFixed(1) + ',' + (cy + Math.sin(a0) * (ring.r + ring.w / 2)).toFixed(1) +
          ' Z" fill="' + (ri === 0 ? '#d63031' : '#a32324') + '"/>';
      }
    }
    return '' +
      '<svg viewBox="0 0 320 180" preserveAspectRatio="xMidYMid slice" role="img" aria-label="Mimo Sadd">' +
      '<defs><radialGradient id="sglow"><stop offset="0" stop-color="#ff4757" stop-opacity=".45"/><stop offset="1" stop-color="#ff4757" stop-opacity="0"/></radialGradient></defs>' +
      '<rect width="320" height="180" fill="#0a0a0e"/>' +
      '<circle cx="160" cy="90" r="96" fill="url(#sglow)"/>' +
      '<circle cx="160" cy="90" r="86" fill="none" stroke="#ffffff" stroke-opacity=".10"/>' +
      bricks +
      '<circle cx="160" cy="90" r="11" fill="#d63031" stroke="#ffffff" stroke-opacity=".55"/>' +
      '<path d="M160 4 A86 86 0 0 1 232 47" fill="none" stroke="#f7f7fa" stroke-width="11" stroke-linecap="round"/>' +
      '<circle cx="118" cy="42" r="6" fill="#ffffff"/>' +
      '<circle cx="118" cy="42" r="13" fill="none" stroke="#ffffff" stroke-opacity=".35"/>' +
      '</svg>';
  }

  function artWameed() {
    var cells = '';
    var pos = [[52, 32], [176, 32], [52, 100], [176, 100]];
    var glyphs = ['◆', '●', '▲', '✚'];
    for (var i = 0; i < 4; i++) {
      var lit = i === 1;
      cells += '<g>' +
        '<rect x="' + pos[i][0] + '" y="' + pos[i][1] + '" width="92" height="56" rx="14" fill="' +
        (lit ? '#d63031' : '#17171d') + '" stroke="' + (lit ? '#ff8a92' : '#2a2a33') + '"/>' +
        (lit ? '<rect x="' + pos[i][0] + '" y="' + pos[i][1] + '" width="92" height="56" rx="14" fill="url(#wglow)"/>' : '') +
        '<text x="' + (pos[i][0] + 46) + '" y="' + (pos[i][1] + 36) + '" font-size="24" text-anchor="middle" fill="' +
        (lit ? '#ffffff' : '#ff8a92') + '" opacity="' + (lit ? 1 : 0.45) + '" font-family="Arial">' + glyphs[i] + '</text>' +
        '</g>';
    }
    return '' +
      '<svg viewBox="0 0 320 180" preserveAspectRatio="xMidYMid slice" role="img" aria-label="Mimo Wameed">' +
      '<defs><radialGradient id="wglow"><stop offset="0" stop-color="#ff8a92" stop-opacity=".55"/><stop offset="1" stop-color="#ff8a92" stop-opacity="0"/></radialGradient></defs>' +
      '<rect width="320" height="180" fill="#0a0a0e"/>' +
      cells +
      '</svg>';
  }

  function artNabd() {
    return '' +
      '<svg viewBox="0 0 320 180" preserveAspectRatio="xMidYMid slice" role="img" aria-label="Mimo Nabd">' +
      '<defs><radialGradient id="nglow"><stop offset="0" stop-color="#d63031" stop-opacity=".35"/><stop offset="1" stop-color="#d63031" stop-opacity="0"/></radialGradient></defs>' +
      '<rect width="320" height="180" fill="#0a0a0e"/>' +
      '<circle cx="160" cy="92" r="110" fill="url(#nglow)"/>' +
      '<rect x="26" y="80" width="268" height="24" rx="12" fill="#14141c" stroke="#ffffff" stroke-opacity=".10"/>' +
      '<rect x="118" y="80" width="52" height="24" rx="8" fill="#ffffff"/>' +
      '<rect x="142" y="80" width="3" height="24" fill="#d63031" opacity=".8"/>' +
      '<rect x="196" y="62" width="9" height="60" rx="4" fill="#ff4757"/>' +
      '<circle cx="200" cy="92" r="30" fill="none" stroke="#ff4757" stroke-opacity=".35"/>' +
      '<circle cx="200" cy="92" r="44" fill="none" stroke="#ff4757" stroke-opacity=".16"/>' +
      '<g stroke="#ffffff" stroke-opacity=".12">' +
      '<line x1="66" y1="66" x2="66" y2="80"/><line x1="106" y1="66" x2="106" y2="80"/>' +
      '<line x1="146" y1="66" x2="146" y2="80"/><line x1="186" y1="66" x2="186" y2="80"/>' +
      '<line x1="226" y1="66" x2="226" y2="80"/><line x1="266" y1="66" x2="266" y2="80"/>' +
      '</g>' +
      '</svg>';
  }

  /* ---------- cards ---------- */
  function card(g) {
    var b = Arcade.best(g.id);
    var bestTxt = b > 0 ? 'أفضل نتيجة: <b>' + Arcade.num(b) + '</b>' : 'لسه محدش سجّل';
    return '<article class="gcard">' +
      '<div class="art">' + g.art() + '</div>' +
      '<div class="body">' +
      '<h3>' + g.name + '</h3>' +
      '<div class="card-ar">' + g.ar + '</div>' +
      '<p class="oneline">' + g.line + '</p>' +
      '<div class="meta"><span class="pill">' + bestTxt + '</span>' +
      '<a class="btn sm" href="' + g.href + '">العب</a></div>' +
      '</div></article>';
  }

  var gamesEl = document.getElementById('games');
  var html = '';
  for (var i = 0; i < GAMES.length; i++) html += card(GAMES[i]);
  gamesEl.innerHTML = html;

  /* ---------- score tabs ---------- */
  var tabsEl = document.getElementById('tabs');
  var bodyEl = document.getElementById('boardBody');

  function select(idx) {
    var g = GAMES[idx];
    var btns = tabsEl.querySelectorAll('.tab');
    for (var k = 0; k < btns.length; k++) btns[k].classList.toggle('on', k === idx);
    Arcade.renderScores(g.id, bodyEl, 10);
  }

  if (GAMES.length > 1) {
    for (var t = 0; t < GAMES.length; t++) {
      (function (idx) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'tab';
        b.setAttribute('role', 'tab');
        b.textContent = GAMES[idx].name;
        b.addEventListener('click', function () { Arcade.sfx('tap'); select(idx); });
        tabsEl.appendChild(b);
      })(t);
    }
  } else {
    tabsEl.classList.add('hidden');
  }
  select(0);

  /* keep best scores fresh when coming back with the browser back button */
  window.addEventListener('pageshow', function () {
    var cards = gamesEl.querySelectorAll('.pill');
    for (var i = 0; i < cards.length; i++) {
      var b = Arcade.best(GAMES[i].id);
      cards[i].innerHTML = b > 0 ? 'أفضل نتيجة: <b>' + Arcade.num(b) + '</b>' : 'لسه محدش سجّل';
    }
    select(0);
  });
})();
