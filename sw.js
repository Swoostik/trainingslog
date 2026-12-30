/* Hält alle Dateien der App auf dem Gerät vor. Bei jeder Änderung an der App VERSION erhöhen, sonst kommt das Update nicht an. */
const VERSION="1.2.1";
const CACHE="trainingslog-"+VERSION;
const DATEIEN=["./","index.html","manifest.webmanifest","css/app.css","js/modus.js","js/app.js","js/basis.js","js/daten.js","js/db.js","js/katalog.js","js/statistik.js","js/diagramme.js",
  "fonts/poppins-700.woff","fonts/dmsans.woff","icons/symbol-180.png","icons/symbol-192.png","icons/symbol-512.png"];
self.addEventListener("install",function(ev){
  ev.waitUntil(caches.open(CACHE).then(function(c){return c.addAll(DATEIEN.map(function(d){return new Request(d,{cache:"reload"});}));}));
});
self.addEventListener("activate",function(ev){
  ev.waitUntil(caches.keys().then(function(ks){return Promise.all(ks.filter(function(k){return k.startsWith("trainingslog-")&&k!==CACHE;}).map(function(k){return caches.delete(k);}));}).then(function(){return self.clients.claim();}));
});
self.addEventListener("message",function(ev){
  if(ev.data==="aktualisieren")self.skipWaiting();
  if(ev.data==="version"&&ev.ports[0])ev.ports[0].postMessage(VERSION);
});
self.addEventListener("fetch",function(ev){
  if(ev.request.method!=="GET"||new URL(ev.request.url).origin!==location.origin)return;
  ev.respondWith(caches.open(CACHE).then(function(c){return c.match(ev.request,{ignoreSearch:true});}).then(function(r){return r||fetch(ev.request);}));
});
