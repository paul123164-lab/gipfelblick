// Hält die App selbst offline bereit. Geländedaten legt app.js im Speicher gb-geo-1 ab.
const SHELL='gb-app-1',FILES=["./", "index.html", "app.js", "align.js", "manifest.webmanifest", "fonts/fonts.css", "icons/180.png", "icons/192.png", "fonts/latin-500.woff2", "fonts/latin-ext-500.woff2", "fonts/latin-600.woff2", "fonts/latin-ext-600.woff2", "fonts/latin-700.woff2", "fonts/latin-ext-700.woff2"];
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(caches.open(SHELL).then(c=>c.addAll(FILES)))});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n.startsWith('gb-app-')&&n!==SHELL).map(n=>caches.delete(n)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin||u.pathname.includes('/geo/'))return;
  // Neueste Fassung aus dem Netz, bei schlechtem Empfang nach 3 Sekunden die gespeicherte
  e.respondWith((async()=>{const c=await caches.open(SHELL),old=await c.match(e.request,{ignoreSearch:true}),net=fetch(e.request).then(r=>{if(r.ok)c.put(e.request,r.clone());return r});
    if(!old)return net;net.catch(()=>{});return Promise.race([net.catch(()=>old),new Promise(r=>setTimeout(r,3000,old))])})())});
