/* Mimo Offline service worker: keeps the app itself on the device so it opens with no connection */
var V='mimo-offline-v1';
var SHELL=['./','./index.html','./manifest.webmanifest','./icon.svg','../mimo-intro.js'];

self.addEventListener('install',function(e){
  e.waitUntil(
    caches.open(V).then(function(c){
      return Promise.all(SHELL.map(function(u){
        return c.add(new Request(u,{cache:'reload'})).catch(function(){});
      }));
    }).then(function(){return self.skipWaiting()})
  );
});

self.addEventListener('activate',function(e){
  e.waitUntil(
    caches.keys().then(function(ks){
      return Promise.all(ks.filter(function(k){return k!==V}).map(function(k){return caches.delete(k)}));
    }).then(function(){return self.clients.claim()})
  );
});

self.addEventListener('message',function(e){
  if(e.data&&e.data.type==='skip'&&self.skipWaiting)self.skipWaiting();
});

self.addEventListener('fetch',function(e){
  var r=e.request;
  if(r.method!=='GET')return;
  var url=new URL(r.url);
  if(url.origin!==location.origin)return;

  if(r.mode==='navigate'){
    e.respondWith(
      fetch(r).then(function(res){
        var cp=res.clone();
        caches.open(V).then(function(c){c.put('./index.html',cp)});
        return res;
      }).catch(function(){
        return caches.match('./index.html').then(function(hit){
          return hit||caches.match('./')||new Response('<!doctype html><meta charset=utf-8><title>Mimo Offline</title><body style="font-family:sans-serif;background:#0d0d0d;color:#fff;padding:40px;text-align:center"><h1>Mimo Offline</h1><p>الصفحة مش متخزنة على الجهاز ده لسه. افتحها مرة وانت عندك نت.</p>',{headers:{'Content-Type':'text/html; charset=utf-8'}});
        });
      })
    );
    return;
  }

  e.respondWith(
    caches.match(r).then(function(hit){
      if(hit)return hit;
      return fetch(r).then(function(res){
        if(res&&res.ok){
          var cp=res.clone();
          caches.open(V).then(function(c){c.put(r,cp)});
        }
        return res;
      });
    })
  );
});
