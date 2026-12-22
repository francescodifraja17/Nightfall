/* Blacksteam: Nightfall. La pagina del gioco resta salvata sul telefono, così si apre subito e anche senza rete
   (per giocare su un telefono solo). L'online passa sempre dal server. */
const C='nightfall-v29', WAIT=3000;
self.addEventListener('install',e=>{ e.waitUntil(caches.open(C).then(c=>c.addAll(['/','/manifest4.webmanifest','/icon2-192.png','/icon2-512.png'])).then(()=>self.skipWaiting())); });
self.addEventListener('activate',e=>{ e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C).map(x=>caches.delete(x)))).then(()=>self.clients.claim())); });
self.addEventListener('fetch',e=>{
 const u=new URL(e.request.url);
 if(e.request.method!=='GET'||u.origin!==location.origin||u.pathname.startsWith('/socket.io')||u.pathname==='/health')return;
 const page=e.request.mode==='navigate', key=page?'/':e.request;
 /* prima la rete (versione nuova), e intanto si aggiorna la copia salvata; se la rete manca o ci mette più di
    3 secondi (il server gratuito, dopo un po' che nessuno gioca, si addormenta) si parte con la copia salvata */
 const net=fetch(e.request).then(r=>{ if(r.status===200){ const c=r.clone(); e.waitUntil(caches.open(C).then(x=>x.put(key,c)).catch(()=>{})); } return r; });
 const saved=()=>caches.match(key,{ignoreSearch:page}).then(r=>r||caches.match('/'));
 e.respondWith(new Promise((ok,ko)=>{
  let done=false; const fin=r=>{ if(!done&&r){ done=true; ok(r); } };
  net.then(r=>{ if(r.ok||r.status===304||r.type==='opaque')fin(r); else (page?saved():Promise.resolve(null)).then(s=>fin(s||r)); }).catch(()=>saved().then(s=>{ if(s)fin(s); else if(!done){ done=true; ko(new Error('rete')); } }));
  /* se si sta aggiornando (?upd=…) si aspetta la versione nuova */
  if(page&&!u.searchParams.has('upd'))setTimeout(()=>{ if(!done)saved().then(fin); },WAIT);
 }));
});
