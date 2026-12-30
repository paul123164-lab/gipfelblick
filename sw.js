// Hält die App offline bereit. Alle Dateien einer Fassung werden zusammen gespeichert und nur zusammen ausgetauscht.
// Nach jeder Änderung an der App die Nummer erhöhen, sonst bekommen Geräte die neue Fassung nicht.
// Geländedaten legen app.js (gb-geo-2) und gelaende.js (gb-fein-1) selbst ab.
const SHELL='gb-app-3',FILES=["./","index.html","app.js","align.js","gelaende.js","sterne.js","manifest.webmanifest","fonts/fonts.css","icons/180.png","icons/192.png","fonts/latin-500.woff2","fonts/latin-ext-500.woff2","fonts/latin-600.woff2","fonts/latin-ext-600.woff2","fonts/latin-700.woff2","fonts/latin-ext-700.woff2"];
self.addEventListener('install',e=>e.waitUntil((async()=>{const c=await caches.open(SHELL);
  await Promise.all(FILES.map(async f=>{const r=await fetch(f,{cache:'no-cache'});if(!r.ok)throw Error(f);await c.put(f,r)}));await self.skipWaiting()})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{for(const n of await caches.keys())if(n.startsWith('gb-app-')&&n!==SHELL)await caches.delete(n);await self.clients.claim()})()));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin||u.pathname.includes('/geo/'))return;
  e.respondWith(caches.open(SHELL).then(c=>c.match(e.request,{ignoreSearch:true})).then(r=>r||fetch(e.request)))});
