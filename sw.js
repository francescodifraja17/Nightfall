/* Barathrum: la pagina del gioco resta salvata sul telefono, così si apre anche senza rete
   (per giocare su un telefono solo). L'online passa sempre dal server. */
const C='barathrum-v23';
self.addEventListener('install',e=>{ e.waitUntil(caches.open(C).then(c=>c.addAll(['/','/manifest4.webmanifest','/icon2-192.png','/icon2-512.png'])).then(()=>self.skipWaiting())); });
self.addEventListener('activate',e=>{ e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C).map(x=>caches.delete(x)))).then(()=>self.clients.claim())); });
self.addEventListener('fetch',e=>{
 const u=new URL(e.request.url);
 if(e.request.method!=='GET'||u.origin!==location.origin||u.pathname.startsWith('/socket.io')||u.pathname==='/health')return;
 /* prima la rete (versione nuova), se manca si usa la copia salvata */
 e.respondWith(fetch(e.request).then(r=>{ const c=r.clone(); caches.open(C).then(x=>x.put(e.request,c)); return r; }).catch(()=>caches.match(e.request).then(r=>r||caches.match('/'))));
});
