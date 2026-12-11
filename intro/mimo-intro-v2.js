/* Mimo theme (light/dark) + shared styles: runs first, synchronously, so the page never flashes the wrong theme */
;(function(){
try{
if(window.__mimoTheme)return;window.__mimoTheme=1;
var KEY='mimo_theme',root=document.documentElement,t='dark';
var ON=(window.MIMO_THEME_ON===true); /* flag: the light/dark switch stays off until the canvas charts follow the theme */
if(ON){try{t=localStorage.getItem(KEY)==='light'?'light':'dark'}catch(e){}}
var css=
'html.mimo-light{color-scheme:light;background:#f6f6f8}'+
'html.mimo-dark{color-scheme:dark}'+
'html.mimo-light body{background:#f6f6f8!important;color:#17171c!important}'+
'html.mimo-light .card,html.mimo-light .panel,html.mimo-light .tile,html.mimo-light .box,html.mimo-light .sheet,html.mimo-light .stat,html.mimo-light .job,html.mimo-light .sgrp,html.mimo-light .cvcard,html.mimo-light .modal,html.mimo-light .dialog,html.mimo-light .wrap,html.mimo-light .container,html.mimo-light main,html.mimo-light .list,html.mimo-light .item,html.mimo-light .entry,html.mimo-light table,html.mimo-light thead,html.mimo-light tbody,html.mimo-light tr{background:#fff!important;border-color:#e3e3ea!important;color:#17171c!important}'+
'html.mimo-light h1,html.mimo-light h2,html.mimo-light h3,html.mimo-light h4,html.mimo-light h5,html.mimo-light h6,html.mimo-light b,html.mimo-light strong{color:#111!important}'+
'html.mimo-light p,html.mimo-light li,html.mimo-light label,html.mimo-light dt,html.mimo-light dd,html.mimo-light td,html.mimo-light th{color:#26262e!important}'+
'html.mimo-light .muted,html.mimo-light small,html.mimo-light .sub,html.mimo-light .note,html.mimo-light .hint,html.mimo-light .meta,html.mimo-light time{color:#6a6a76!important}'+
'html.mimo-light input,html.mimo-light select,html.mimo-light textarea{background:#fff!important;color:#17171c!important;border-color:#d9d9e2!important}'+
'html.mimo-light input::placeholder,html.mimo-light textarea::placeholder{color:#9a9aa6!important}'+
'html.mimo-light button,html.mimo-light .btn,html.mimo-light button.btn{background:#fff!important;color:#c1121f!important;border:1px solid #f0c2c7!important}'+
'html.mimo-light .btn.primary,html.mimo-light button.primary,html.mimo-light .primary{background:#e11d2e!important;color:#fff!important;border-color:#e11d2e!important}'+
'html.mimo-light .pill,html.mimo-light .chip,html.mimo-light .tag,html.mimo-light .badge{background:#ffe9ec!important;color:#b3121f!important;border:1px solid #ffd0d5!important}'+
'html.mimo-light a{color:#c1121f!important}'+
'html.mimo-light pre,html.mimo-light code{background:#f1f1f5!important;color:#26262e!important;border-color:#e3e3ea!important}'+
'html.mimo-light hr{border-color:#e3e3ea!important}'+
'html.mimo-light .mimo-sfx-t,html.mimo-light .mimo-theme-t{background:#fff!important;color:#17171c!important;border-color:#d9d9e2!important}'+
'html.mimo-light ::-webkit-scrollbar-track{background:#f0f0f4}'+
'html.mimo-light ::-webkit-scrollbar-thumb{background:#cfcfd8}'+
'html.mimo-light #mi{background:#fff}'+
'html.mimo-light #mi .nm{color:#141418}'+
'html.mimo-light #mi .ar{color:#55555f}'+
'html.mimo-light #mi .sk{color:#9a9aa6}';
var st=document.createElement('style');st.id='mimo-theme-css';st.textContent=css;
(document.head||root).appendChild(st);
function apply(v){
 t=(!ON||v!=='light')?'dark':'light';
 try{root.classList.remove('mimo-light','mimo-dark');root.classList.add(t==='light'?'mimo-light':'mimo-dark')}catch(e){}
 try{root.setAttribute('data-mimo-theme',t);root.style.colorScheme=t}catch(e){}
 try{localStorage.setItem(KEY,t)}catch(e){}
 var b=document.querySelector('.mimo-theme-t');
 if(b){b.textContent=t==='light'?'🌙':'☀️';b.title=t==='light'?'الوضع الغامق':'الوضع الفاتح';b.setAttribute('aria-label',b.title)}
 try{var ev=new CustomEvent('mimo:theme',{detail:{theme:t}});window.dispatchEvent(ev);document.dispatchEvent(ev)}catch(e){}
}
apply(t);
window.MimoTheme={get:function(){return t},set:function(v){apply(v)},toggle:function(){apply(t==='light'?'dark':'light');return t},ink:function(a){return t==='light'?'rgba(17,17,24,'+a+')':'rgba(255,255,255,'+a+')'},surface:function(a){return t==='light'?'rgba(255,255,255,'+a+')':'rgba(13,13,13,'+a+')'},palette:function(){return t==='light'?{bg:'#f6f6f8',panel:'#ffffff',line:'#e3e3ea',ink:'#17171c',dim:'#6a6a76',acc:'#e11d2e'}:{bg:'#0d0d0d',panel:'#151515',line:'#242424',ink:'#f2f2f2',dim:'#a4b0be',acc:'#ff4757'}}};
}catch(e){}
})();

(function(){
if(window.__mimoIntro)return;window.__mimoIntro=1;
var SK='mimo-seen-'+location.pathname.split('/')[1];try{if(sessionStorage.getItem(SK)&&!/[?&]intro/.test(location.search))return;sessionStorage.setItem(SK,'1')}catch(e){}
var root=document.documentElement;
var css='#mi{position:fixed;inset:0;z-index:2147483647;background:#07070a;display:flex;align-items:center;justify-content:center;overflow:hidden;font-family:system-ui,"Segoe UI",Tahoma,sans-serif;cursor:pointer;transition:opacity .6s}'+
'#mi.out{opacity:0;pointer-events:none}'+
'#mi .cv{position:absolute;inset:0;width:100%;height:100%;display:block}'+
'#mi .st{position:relative;display:flex;flex-direction:column;align-items:center;gap:10px;text-align:center;padding:0 16px;animation:miin .45s ease both}'+
'#mi .mm{font-size:clamp(4.2rem,21vw,11rem);font-weight:900;letter-spacing:.06em;display:flex;gap:.02em;line-height:1;direction:ltr}'+
'#mi .mm span{display:inline-block;color:#e11d2e;opacity:0;transform:translateY(70px) rotateX(90deg) scale(.4);animation:mipop .7s cubic-bezier(.2,1.4,.4,1) forwards,miglow 2.6s ease-in-out 1.15s infinite alternate}'+
'#mi .mm span:nth-child(1){animation-delay:.08s,1.15s}#mi .mm span:nth-child(2){animation-delay:.22s,1.27s}#mi .mm span:nth-child(3){animation-delay:.36s,1.39s}#mi .mm span:nth-child(4){animation-delay:.50s,1.51s}'+
'#mi .nm{font-size:clamp(1.3rem,5vw,2.2rem);font-weight:700;color:#f2f2f2;min-height:1.3em;direction:ltr}'+
'#mi .nm:after{content:"|";color:#e11d2e;animation:miblink .7s infinite}'+
'#mi .ar{font-size:clamp(1.05rem,4vw,1.6rem);color:#ccc;direction:rtl;opacity:0;animation:mifade .45s 2.15s forwards}'+
'#mi .tag{color:#e11d2e;font-weight:700;font-size:clamp(.82rem,3vw,1.05rem);direction:ltr;opacity:0;animation:mifade .45s 2.45s forwards}'+
'#mi .sk{position:absolute;bottom:14px;left:0;right:0;text-align:center;color:#666;font-size:.78rem}'+
'@keyframes mipop{to{opacity:1;transform:none}}'+
'@keyframes miglow{from{text-shadow:0 0 8px #e11d2e,0 0 24px #7a0f18}to{text-shadow:0 0 22px #ff3344,0 0 60px #e11d2e,0 0 90px #7a0f18}}'+
'@keyframes miblink{50%{opacity:0}}'+
'@keyframes mifade{to{opacity:1}}'+
'@keyframes miin{from{opacity:0;transform:scale(.97)}to{opacity:1;transform:none}}';
function build(){
 var light=root.classList.contains('mimo-light');
 var s=document.createElement('style');s.textContent=css;
 var d=document.createElement('div');d.id='mi';
 d.innerHTML='<canvas class="cv" aria-hidden="true"></canvas><div class="st"><div class="mm" aria-label="Mimo"><span>M</span><span>I</span><span>M</span><span>O</span></div><div class="nm"></div><div class="ar">أحمد قنانة</div><div class="tag">// Web Developer in the making //</div></div><div class="sk">tap to skip</div>';
 root.appendChild(s);root.appendChild(d);
 var reduce=!!(window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches);
 var nm=d.querySelector('.nm'),txt='Ahmed Qunana',i=0,timers=[],raf=0,done=false;
 var cv=d.querySelector('canvas'),g=cv.getContext('2d'),W=0,H=0,P=[],mx=-999,my=-999;
 function rs(){var dp=Math.min(window.devicePixelRatio||1,2);W=window.innerWidth;H=window.innerHeight;cv.width=W*dp;cv.height=H*dp;cv.style.width=W+'px';cv.style.height=H+'px';g.setTransform(dp,0,0,dp,0,0)}
 function seed(){P=[];var n=W<520?40:70;for(var k=0;k<n;k++)P.push({x:Math.random()*W,y:Math.random()*H,vx:(Math.random()-.5)*.6,vy:(Math.random()-.5)*.6})}
 function frame(){g.clearRect(0,0,W,H);for(var a=0;a<P.length;a++){var p=P[a];p.x+=p.vx;p.y+=p.vy;if(p.x<0||p.x>W)p.vx*=-1;if(p.y<0||p.y>H)p.vy*=-1;g.fillStyle='#e11d2e';g.fillRect(p.x,p.y,2.5,2.5);for(var b=a+1;b<P.length;b++){var q=P[b],dx=p.x-q.x,dy=p.y-q.y,ss=dx*dx+dy*dy;if(ss<14000){g.strokeStyle='rgba(225,29,46,'+((1-ss/14000)*.35)+')';g.beginPath();g.moveTo(p.x,p.y);g.lineTo(q.x,q.y);g.stroke()}}var ex=p.x-mx,ey=p.y-my;if(ex*ex+ey*ey<22000){g.strokeStyle=light?'rgba(0,0,0,.28)':'rgba(255,255,255,.4)';g.beginPath();g.moveTo(p.x,p.y);g.lineTo(mx,my);g.stroke()}}}
 function loop(){raf=requestAnimationFrame(loop);frame()}
 function pm(e){mx=e.clientX;my=e.clientY}
 rs();seed();
 if(reduce){frame()}else{loop();window.addEventListener('pointermove',pm,{passive:true})}
 window.addEventListener('resize',function(){if(done)return;rs();seed();if(reduce)frame()},{passive:true});
 function type(){if(i<txt.length){i++;nm.textContent=txt.slice(0,i);timers.push(setTimeout(type,80))}}
 if(reduce){nm.textContent=txt}else{timers.push(setTimeout(type,950))}
 function fin(){if(done)return;done=true;cancelAnimationFrame(raf);for(var t=0;t<timers.length;t++)clearTimeout(timers[t]);window.removeEventListener('pointermove',pm);d.classList.add('out');setTimeout(function(){if(d.parentNode)d.remove();if(s.parentNode)s.remove()},700)}
 d.addEventListener('click',fin);
 window.addEventListener('keydown',function(e){if(e.key==='Escape')fin()});
 setTimeout(fin,reduce?1400:3350);
}
build();
})();

/* Mimo SFX + theme toggle + responsive safety net (shared by every Mimo site) */
;(function(){
try{
if(window.__mimoSfx)return;window.__mimoSfx=1;
var d=document;
function ready(f){d.readyState!=='loading'?f():d.addEventListener('DOMContentLoaded',f)}
ready(function(){
 if(!d.querySelector('meta[name=viewport]')){var m=d.createElement('meta');m.name='viewport';m.content='width=device-width,initial-scale=1';d.head.appendChild(m)}
 var st=d.createElement('style');st.textContent='html{-webkit-text-size-adjust:100%}img,video{max-width:100%;height:auto}.mimo-sfx-t{position:fixed;bottom:10px;left:10px;z-index:2147483000;width:38px;height:38px;border-radius:50%;border:1px solid #ffffff44;background:#000a;color:#fff;font-size:17px;line-height:1;cursor:pointer;padding:0;opacity:.7;transition:.2s;backdrop-filter:blur(4px)}.mimo-sfx-t:hover{opacity:1;transform:scale(1.1)}.mimo-theme-t{position:fixed;bottom:10px;left:56px;z-index:2147483000;width:38px;height:38px;border-radius:50%;border:1px solid #ffffff44;background:#000a;color:#fff;font-size:15px;line-height:1;cursor:pointer;padding:0;opacity:.7;transition:.2s;backdrop-filter:blur(4px)}.mimo-theme-t:hover{opacity:1;transform:scale(1.1)}';d.head.appendChild(st);
 var AC=null,on=true;try{on=localStorage.getItem('mimo_sfx')!=='0'}catch(e){}
 function ctx(){if(!AC){try{AC=new(window.AudioContext||window.webkitAudioContext)()}catch(e){}}if(AC&&AC.state==='suspended')AC.resume();return AC}
 function tone(f,t,du,ty,v,sl){var a=ctx();if(!a||!on)return;var o=a.createOscillator(),g=a.createGain(),n=a.currentTime+t;o.type=ty||'sine';o.frequency.setValueAtTime(f,n);if(sl)o.frequency.exponentialRampToValueAtTime(sl,n+du);g.gain.setValueAtTime(0.0001,n);g.gain.exponentialRampToValueAtTime(v||.07,n+.01);g.gain.exponentialRampToValueAtTime(.0001,n+du);o.connect(g);g.connect(a.destination);o.start(n);o.stop(n+du+.02)}
 var S={tap:function(){tone(520,0,.07,'triangle',.07,380)},tick:function(){tone(880,0,.04,'square',.025)},hover:function(){tone(1200,0,.03,'sine',.012)},pop:function(){tone(300,0,.12,'sine',.1,700)},confirm:function(){tone(523,0,.1,'triangle',.07);tone(784,.08,.16,'triangle',.07)},success:function(){tone(523,0,.1,'triangle',.08);tone(659,.09,.1,'triangle',.08);tone(784,.18,.22,'triangle',.08)},error:function(){tone(200,0,.18,'sawtooth',.06,120);tone(150,.12,.2,'sawtooth',.06,90)},coin:function(){tone(988,0,.07,'square',.04);tone(1319,.07,.22,'square',.04)},whoosh:function(){tone(200,0,.25,'sawtooth',.03,1200)}};
 window.MimoSFX={play:function(n){(S[n]||S.tap)()},mute:function(v){on=!v;try{localStorage.setItem('mimo_sfx',on?'1':'0')}catch(e){}ui()}};
 d.addEventListener('pointerdown',function(e){ctx();var t=e.target.closest&&e.target.closest('button,a,[role=button],.btn,summary,select,label,input[type=checkbox],input[type=radio],input[type=range]');if(!t||t.classList.contains('mimo-sfx-t')||t.classList.contains('mimo-theme-t'))return;var k=(t.tagName==='INPUT'||t.tagName==='SELECT')?'tick':'tap';S[k]()},true);
 d.addEventListener('pointerover',function(e){if(e.pointerType!=='mouse')return;var t=e.target.closest&&e.target.closest('button,a,.btn');if(t&&t!==e.relatedTarget&&!(e.relatedTarget&&t.contains(e.relatedTarget))&&!t.classList.contains('mimo-sfx-t')&&!t.classList.contains('mimo-theme-t'))S.hover()},true);
 d.addEventListener('keydown',function(e){var t=e.target;if(e.key==='Enter'&&t&&(t.tagName==='INPUT'||t.tagName==='TEXTAREA')&&t.tagName!=='TEXTAREA')S.confirm();else if(e.key.length===1&&t&&(t.tagName==='INPUT'||t.tagName==='TEXTAREA'))S.tick()},true);
 d.addEventListener('submit',function(){S.confirm()},true);
 var skip=/Mimo-World/i.test(location.pathname);
 var b=d.createElement('button');b.className='mimo-sfx-t';b.setAttribute('aria-label','الصوت');b.type='button';
 b.setAttribute('style','position:fixed!important;bottom:10px!important;left:10px!important;top:auto!important;right:auto!important;z-index:2147483000!important;width:38px;height:38px;box-sizing:border-box;border-radius:50%;border:1px solid #ffffff44;background:#000a;color:#fff;font-size:17px;line-height:1;padding:0;margin:0;display:block;opacity:.7');
 function ui(){b.textContent=on?'🔊':'🔇';b.title=on?'كتم المؤثرات':'تشغيل المؤثرات'}ui();
 b.addEventListener('click',function(e){e.stopPropagation();on=!on;try{localStorage.setItem('mimo_sfx',on?'1':'0')}catch(x){}ui();if(on){ctx();S.pop()}});
 if(!skip)d.body.appendChild(b);
 var tb=d.createElement('button');tb.className='mimo-theme-t';tb.type='button';
 tb.setAttribute('style','position:fixed!important;bottom:10px!important;left:56px!important;top:auto!important;right:auto!important;z-index:2147483000!important;width:38px;height:38px;box-sizing:border-box;border-radius:50%;border:1px solid #ffffff44;background:#000a;color:#fff;font-size:15px;line-height:1;padding:0;margin:0;display:block;opacity:.7');
 function tui(){var v=(window.MimoTheme&&window.MimoTheme.get)?window.MimoTheme.get():'dark';tb.textContent=v==='light'?'🌙':'☀️';tb.title=v==='light'?'الوضع الغامق':'الوضع الفاتح';tb.setAttribute('aria-label',tb.title)}tui();
 tb.addEventListener('click',function(e){e.stopPropagation();if(window.MimoTheme&&window.MimoTheme.toggle){window.MimoTheme.toggle();tui();S.tap()}});
 if(!skip&&window.MIMO_THEME_ON===true)d.body.appendChild(tb);
});
}catch(e){}
})();
