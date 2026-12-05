(function(){
if(window.__mimoIntro)return;window.__mimoIntro=1;
var SK='mimo-seen-'+location.pathname.split('/')[1];try{if(sessionStorage.getItem(SK)&&!/[?&]intro/.test(location.search))return;sessionStorage.setItem(SK,'1')}catch(e){}
var root=document.documentElement;
var css='#mi{position:fixed;inset:0;z-index:2147483647;background:radial-gradient(ellipse at 40% 65%,#4a0a10 0%,#12060a 45%,#050506 80%);display:flex;align-items:center;justify-content:center;overflow:hidden;font-family:system-ui,"Segoe UI",Tahoma,sans-serif;direction:ltr;cursor:pointer;transition:opacity .7s}'+
'#mi.out{opacity:0;pointer-events:none}'+
'#mi .fog{position:absolute;left:-20%;right:-20%;bottom:0;height:45%;background:linear-gradient(0deg,rgba(225,29,46,.28),rgba(225,29,46,0));animation:mifog 4s ease-in-out infinite alternate}'+
'#mi .flash{position:absolute;inset:0;background:#fff;opacity:0;animation:miflash 4.2s both}'+
'#mi .wrap{position:relative;width:min(94vw,820px);animation:miwalk 1.1s cubic-bezier(.2,.8,.3,1) both,mibob .28s ease-in-out 5,mishake .08s linear 1.2s 18}'+
'#mi .d{display:block;width:100%;height:auto;filter:drop-shadow(0 0 3px #ff3344) drop-shadow(0 0 26px rgba(225,29,46,.75));transform-origin:20% 60%;animation:miroarbody 1.7s 1.1s ease-in-out both}'+
'#mi .ring{position:absolute;left:4%;top:38%;width:40px;height:40px;margin:-20px;border:3px solid rgba(255,80,90,.9);border-radius:50%;opacity:0;animation:miring 1.1s 1.25s ease-out 2}'+
'#mi .ring:nth-child(3){animation-delay:1.5s}#mi .ring:nth-child(4){animation-delay:1.75s}'+
'#mi .roar{position:absolute;top:14%;left:50%;transform:translateX(-50%);font-size:clamp(1.8rem,7vw,3.4rem);font-weight:900;color:#ff3344;letter-spacing:.2em;opacity:0;text-shadow:0 0 22px #e11d2e;animation:miroar 1.7s 1.2s both;white-space:nowrap}'+
'#mi .nm{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;opacity:0;animation:minm 2s 3s both;background:radial-gradient(ellipse at 50% 55%,#2a070c,#050506 75%)}'+
'#mi .nm b{font-size:clamp(2.8rem,13vw,6.4rem);font-weight:900;color:#fff;letter-spacing:.1em;line-height:1.1;animation:miglow 1.2s 3.2s ease-in-out infinite alternate}'+
'#mi .nm b.m{color:#e11d2e}'+
'#mi .nm i{display:block;width:70px;height:3px;background:#e11d2e;margin:10px 0;animation:miline 1s 3.3s both}'+
'#mi .sk{position:absolute;bottom:14px;left:0;right:0;text-align:center;color:#777;font-size:.8rem}'+
'#mi .em{position:absolute;bottom:-10px;width:4px;height:4px;border-radius:50%;background:#ff6b3d;box-shadow:0 0 8px #ff3344;opacity:0;animation:miem 3.2s linear infinite}'+
'@keyframes miem{0%{opacity:0;transform:translateY(0)}15%{opacity:.9}100%{opacity:0;transform:translateY(-70vh) translateX(30px)}}'+
'@keyframes mibob{0%,100%{translate:0 0}50%{translate:0 -6px}}'+
'@keyframes miwalk{from{transform:translateX(70vw)}to{transform:none}}'+
'@keyframes mishake{0%,100%{translate:0 0}25%{translate:3px -2px}75%{translate:-3px 2px}}'+
'@keyframes miroarbody{0%{transform:none}20%{transform:rotate(-3deg) scale(1.05)}40%{transform:rotate(-1.5deg) scale(1.08)}60%{transform:rotate(-3deg) scale(1.05)}100%{transform:none}}'+
'@keyframes miring{0%{opacity:.9;transform:scale(1)}100%{opacity:0;transform:scale(16)}}'+
'@keyframes miroar{0%{opacity:0;transform:translateX(-50%) scale(.4)}25%{opacity:1;transform:translateX(-50%) scale(1.1)}70%{opacity:1}100%{opacity:0;transform:translateX(-50%) scale(1.5)}}'+
'@keyframes mifog{from{transform:translateX(-4%)}to{transform:translateX(4%)}}'+
'@keyframes miflash{0%,22%{opacity:0}25%{opacity:.35}28%{opacity:0}33%{opacity:.2}38%,100%{opacity:0}}'+
'@keyframes minm{0%{opacity:0}25%{opacity:1}100%{opacity:1}}'+
'@keyframes miline{from{width:0}to{width:70px}}'+
'@keyframes miglow{from{text-shadow:0 0 8px #e11d2e}to{text-shadow:0 0 28px #ff3344,0 0 60px #e11d2e}}';
var svg='<svg class="d" viewBox="0 0 1536 463" aria-hidden="true"><g transform="translate(0.000000,463.000000) scale(0.100000,-0.100000)" fill="#050506" stroke="none"> <path d="M1772 4616 c-102 -24 -172 -64 -211 -121 -36 -54 -35 -54 -100 -30 -24 9 -62 18 -86 22 -42 5 -42 5 -88 -55 -39 -51 -55 -63 -99 -78 -29 -9 -65 -25 -79 -35 -32 -22 -91 -48 -217 -96 -67 -25 -101 -33 -123 -28 -24 6 -35 2 -56 -19 -14 -14 -42 -28 -62 -32 -20 -3 -75 -22 -124 -41 -57 -23 -96 -33 -112 -29 -13 3 -26 2 -30 -4 -3 -5 -25 -18 -49 -29 -130 -57 -305 -203 -323 -269 -5 -15 -8 -90 -8 -167 l0 -140 52 -10 c28 -5 62 -20 75 -32 32 -30 48 -29 48 2 0 23 2 24 20 15 11 -6 20 -19 20 -29 0 -20 36 -71 51 -71 5 0 9 20 9 44 0 50 14 67 30 36 14 -26 26 -25 34 3 6 19 9 16 32 -30 40 -83 74 -83 74 0 l1 52 22 -27 c27 -33 47 -36 47 -8 0 27 12 25 40 -5 31 -33 54 -33 48 0 -6 31 5 40 22 20 17 -21 40 -19 40 4 0 23 28 35 46 20 15 -13 34 -4 34 17 0 9 10 14 29 14 16 0 31 4 33 9 2 5 35 23 73 41 77 36 143 42 223 21 68 -19 85 -42 77 -104 -28 -221 -47 -299 -102 -415 -44 -95 -66 -129 -116 -179 -34 -35 -66 -63 -73 -63 -6 0 -16 -12 -23 -26 -9 -21 -14 -24 -26 -14 -19 16 -35 4 -35 -25 0 -33 -19 -41 -37 -16 -12 18 -18 20 -29 10 -9 -7 -14 -24 -14 -38 3 -42 1 -45 -21 -25 -17 15 -22 16 -29 4 -5 -8 -7 -26 -4 -40 l6 -25 -20 24 c-25 30 -42 20 -42 -26 0 -30 -2 -34 -15 -23 -20 17 -35 4 -35 -31 0 -16 -3 -29 -7 -29 -5 0 -26 -16 -48 -34 l-40 -34 23 -25 c30 -32 123 -81 182 -97 56 -15 176 -15 215 0 38 14 104 69 294 243 84 78 170 154 190 168 20 15 196 113 391 218 264 142 364 191 389 191 25 0 127 -47 365 -169 446 -228 518 -267 541 -299 40 -55 108 -122 153 -150 26 -17 144 -69 262 -117 118 -49 221 -92 228 -98 6 -5 12 -31 12 -59 0 -27 8 -65 18 -86 10 -20 27 -66 38 -102 23 -80 80 -172 90 -146 6 16 -6 94 -21 141 -9 26 41 -52 55 -87 7 -15 22 -34 35 -42 13 -9 26 -25 30 -36 3 -11 11 -20 17 -20 19 0 0 86 -32 150 -16 33 -30 64 -30 71 0 6 -14 42 -31 81 -17 38 -29 72 -27 74 3 2 58 -14 124 -36 180 -61 410 -126 594 -168 l165 -38 72 -108 c104 -156 150 -205 307 -331 201 -160 290 -263 318 -367 11 -44 10 -58 -17 -165 l-30 -116 -45 -29 c-72 -46 -450 -234 -508 -253 -72 -23 -117 -64 -131 -119 -6 -24 -22 -58 -36 -74 -30 -36 -177 -112 -216 -112 -16 0 -52 -9 -80 -20 -29 -12 -83 -25 -122 -30 -91 -11 -154 -49 -185 -110 -23 -46 -26 -100 -6 -107 7 -2 33 14 58 37 50 43 66 49 66 25 0 -26 32 -33 120 -23 62 7 90 6 107 -3 19 -10 26 -9 43 6 17 15 31 17 92 12 75 -6 131 7 243 58 28 12 80 27 117 34 37 6 74 14 83 17 9 4 15 1 15 -7 0 -26 46 -73 64 -66 14 6 16 15 11 51 -6 39 -4 47 16 63 41 32 83 83 115 136 35 60 69 81 391 244 106 53 208 109 227 125 19 16 50 59 68 96 29 59 33 76 33 147 0 78 -2 84 -44 155 -82 139 -102 178 -126 250 -36 105 -46 202 -38 366 l6 144 31 4 c17 3 58 7 91 11 33 3 130 15 215 27 l155 21 95 -76 c218 -175 473 -276 825 -327 310 -45 484 -137 618 -328 60 -86 107 -126 176 -152 54 -20 62 -32 185 -245 l86 -150 0 -81 c0 -66 4 -89 23 -125 45 -85 44 -107 -12 -191 -28 -42 -62 -80 -77 -87 -15 -7 -44 -25 -65 -42 -31 -24 -46 -29 -95 -29 -78 -1 -134 -27 -173 -81 -53 -72 -35 -101 35 -58 27 16 34 18 34 6 0 -8 7 -18 16 -21 25 -9 254 -7 254 3 0 5 25 11 55 13 48 4 61 10 96 44 l40 39 30 -18 c70 -40 101 -17 171 125 63 127 70 153 82 307 l11 135 31 8 c16 4 41 19 54 33 26 28 23 30 -50 39 -32 3 -49 11 -60 27 -8 12 -36 43 -62 68 -36 36 -71 94 -162 271 -63 124 -121 251 -130 283 -28 111 -78 163 -209 217 -43 18 -105 53 -139 77 -109 81 -308 289 -395 414 -45 64 -107 143 -138 177 l-56 61 33 17 c40 20 203 128 240 159 14 12 44 25 66 28 22 4 45 14 53 23 7 8 34 27 61 40 26 13 48 30 48 38 0 10 84 14 433 19 760 12 1373 43 1817 93 711 80 1262 192 2112 428 1028 286 1394 355 1823 343 271 -8 413 -41 612 -141 178 -89 328 -202 556 -417 81 -77 153 -139 159 -137 7 3 16 11 22 20 14 23 -31 76 -233 279 -216 216 -402 354 -637 472 -144 72 -362 141 -525 167 -130 20 -378 29 -528 19 -228 -15 -1036 -94 -1466 -144 -1203 -139 -1512 -150 -2025 -74 -198 30 -879 167 -1230 249 -614 142 -1332 326 -1425 364 -509 212 -1082 361 -1474 383 -125 7 -510 -11 -701 -33 -460 -52 -774 -111 -1331 -253 -423 -107 -532 -126 -638 -111 -160 23 -268 67 -458 188 -232 148 -353 206 -513 248 -121 32 -305 41 -398 20z"/> </g></svg>';
function build(){
 var s=document.createElement('style');s.textContent=css;
 var d=document.createElement('div');d.id='mi';
 d.innerHTML='<div class="fog"></div><i class="em" style="left:8%;animation-delay:0.0s"></i><i class="em" style="left:16%;animation-delay:0.4s"></i><i class="em" style="left:24%;animation-delay:0.7s"></i><i class="em" style="left:32%;animation-delay:1.1s"></i><i class="em" style="left:40%;animation-delay:1.5s"></i><i class="em" style="left:48%;animation-delay:1.9s"></i><i class="em" style="left:56%;animation-delay:2.2s"></i><i class="em" style="left:64%;animation-delay:2.6s"></i><i class="em" style="left:72%;animation-delay:3.0s"></i><i class="em" style="left:80%;animation-delay:0.3s"></i><i class="em" style="left:88%;animation-delay:0.7s"></i><div class="wrap">'+svg+'<i class="ring"></i><i class="ring"></i><i class="ring"></i></div><div class="flash"></div><div class="nm"><b>Ahmed</b><i></i><b class="m">Mimo</b></div><div class="sk">tap to skip</div>';
 root.appendChild(s);root.appendChild(d);
 var done=false;function fin(){if(done)return;done=true;d.classList.add('out');setTimeout(function(){d.remove();s.remove()},800)}
 d.addEventListener('click',fin);
 var reduce=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
 setTimeout(fin,reduce?600:5300);
 
}
build();
})();

/* Mimo SFX + responsive safety net (shared by every Mimo site) */
;(function(){
try{
if(window.__mimoSfx)return;window.__mimoSfx=1;
var d=document;
function ready(f){d.readyState!=='loading'?f():d.addEventListener('DOMContentLoaded',f)}
ready(function(){
 if(!d.querySelector('meta[name=viewport]')){var m=d.createElement('meta');m.name='viewport';m.content='width=device-width,initial-scale=1';d.head.appendChild(m)}
 var st=d.createElement('style');st.textContent='html{-webkit-text-size-adjust:100%}img,video{max-width:100%;height:auto}.mimo-sfx-t{position:fixed;bottom:10px;left:10px;z-index:2147483000;width:38px;height:38px;border-radius:50%;border:1px solid #ffffff44;background:#000a;color:#fff;font-size:17px;line-height:1;cursor:pointer;padding:0;opacity:.7;transition:.2s;backdrop-filter:blur(4px)}.mimo-sfx-t:hover{opacity:1;transform:scale(1.1)}';d.head.appendChild(st);
 var AC=null,on=true;try{on=localStorage.getItem('mimo_sfx')!=='0'}catch(e){}
 function ctx(){if(!AC){try{AC=new(window.AudioContext||window.webkitAudioContext)()}catch(e){}}if(AC&&AC.state==='suspended')AC.resume();return AC}
 function tone(f,t,du,ty,v,sl){var a=ctx();if(!a||!on)return;var o=a.createOscillator(),g=a.createGain(),n=a.currentTime+t;o.type=ty||'sine';o.frequency.setValueAtTime(f,n);if(sl)o.frequency.exponentialRampToValueAtTime(sl,n+du);g.gain.setValueAtTime(0.0001,n);g.gain.exponentialRampToValueAtTime(v||.07,n+.01);g.gain.exponentialRampToValueAtTime(.0001,n+du);o.connect(g);g.connect(a.destination);o.start(n);o.stop(n+du+.02)}
 var S={tap:function(){tone(520,0,.07,'triangle',.07,380)},tick:function(){tone(880,0,.04,'square',.025)},hover:function(){tone(1200,0,.03,'sine',.012)},pop:function(){tone(300,0,.12,'sine',.1,700)},confirm:function(){tone(523,0,.1,'triangle',.07);tone(784,.08,.16,'triangle',.07)},success:function(){tone(523,0,.1,'triangle',.08);tone(659,.09,.1,'triangle',.08);tone(784,.18,.22,'triangle',.08)},error:function(){tone(200,0,.18,'sawtooth',.06,120);tone(150,.12,.2,'sawtooth',.06,90)},coin:function(){tone(988,0,.07,'square',.04);tone(1319,.07,.22,'square',.04)},whoosh:function(){tone(200,0,.25,'sawtooth',.03,1200)}};
 window.MimoSFX={play:function(n){(S[n]||S.tap)()},mute:function(v){on=!v;try{localStorage.setItem('mimo_sfx',on?'1':'0')}catch(e){}ui()}};
 d.addEventListener('pointerdown',function(e){ctx();var t=e.target.closest&&e.target.closest('button,a,[role=button],.btn,summary,select,label,input[type=checkbox],input[type=radio],input[type=range]');if(!t||t.classList.contains('mimo-sfx-t'))return;var k=(t.tagName==='INPUT'||t.tagName==='SELECT')?'tick':'tap';S[k]()},true);
 d.addEventListener('pointerover',function(e){if(e.pointerType!=='mouse')return;var t=e.target.closest&&e.target.closest('button,a,.btn');if(t&&t!==e.relatedTarget&&!(e.relatedTarget&&t.contains(e.relatedTarget))&&!t.classList.contains('mimo-sfx-t'))S.hover()},true);
 d.addEventListener('keydown',function(e){var t=e.target;if(e.key==='Enter'&&t&&(t.tagName==='INPUT'||t.tagName==='TEXTAREA')&&t.tagName!=='TEXTAREA')S.confirm();else if(e.key.length===1&&t&&(t.tagName==='INPUT'||t.tagName==='TEXTAREA'))S.tick()},true);
 d.addEventListener('submit',function(){S.confirm()},true);
 var skip=/Mimo-World/i.test(location.pathname);
 var b=d.createElement('button');b.className='mimo-sfx-t';b.setAttribute('aria-label','الصوت');b.type='button';
 b.setAttribute('style','position:fixed!important;bottom:10px!important;left:10px!important;top:auto!important;right:auto!important;z-index:2147483000!important;width:38px;height:38px;box-sizing:border-box;border-radius:50%;border:1px solid #ffffff44;background:#000a;color:#fff;font-size:17px;line-height:1;padding:0;margin:0;display:block;opacity:.7');
 function ui(){b.textContent=on?'🔊':'🔇';b.title=on?'كتم المؤثرات':'تشغيل المؤثرات'}ui();
 b.addEventListener('click',function(e){e.stopPropagation();on=!on;try{localStorage.setItem('mimo_sfx',on?'1':'0')}catch(x){}ui();if(on){ctx();S.pop()}});
 if(!skip)d.body.appendChild(b);
});
}catch(e){}
})();
