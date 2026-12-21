'use strict';
/* ===== BLACKSTEAM: BARATHRUM — server multigiocatore =====
   HTTP per i file del gioco, Socket.IO per il tempo reale. Avvio: npm start */
const http=require('http'), fs=require('fs'), path=require('path');
const {Server}=require(process.env.SIO_SHIM||'socket.io');
const R=require('./rooms'), store=require('./store');

const PORT=+process.env.PORT||3000;
const ORIGINS=(process.env.CORS_ORIGINS||'*').split(',').map(s=>s.trim()).filter(Boolean);
const TYPES={'.mp3':'audio/mpeg','.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css','.png':'image/png','.webp':'image/webp','.json':'application/json','.ico':'image/x-icon','.webmanifest':'application/manifest+json'};

const srv=http.createServer((req,res)=>{
 const u=new URL(req.url,'http://x');
 if(process.env.SIO_SHIM&&u.pathname==='/socket.io/socket.io.js'){ res.writeHead(200,{'content-type':'text/javascript'}); res.end(fs.readFileSync(process.env.SIO_SHIM.replace('shim-server','shim-client'))); return; }
 if(u.pathname==='/health'){ res.writeHead(200,{'content-type':'application/json'}); res.end(JSON.stringify({ok:true,rooms:R.rooms.size})); return; }
 /* si servono solo i file del gioco: il codice del server e i dati restano privati */
 const FILES={'/':'index.html','/index.html':'index.html','/sw.js':'sw.js','/manifest4.webmanifest':'manifest4.webmanifest','/icon2-192.png':'icon2-192.png','/icon2-512.png':'icon2-512.png','/icon2-maskable-512.png':'icon2-maskable-512.png','/apple-touch-icon2.png':'apple-touch-icon2.png','/musica-gioco.mp3':'musica-gioco.mp3'};
 const f=FILES[u.pathname];
 if(!f){ res.writeHead(404,{'content-type':'text/plain; charset=utf-8'}); res.end('Non trovato'); return; }
 fs.readFile(path.join(__dirname,f),(e,data)=>{
  if(e){ res.writeHead(404); res.end('Non trovato'); return; }
  res.writeHead(200,{'content-type':TYPES[path.extname(f)]||'application/octet-stream','cache-control':/html|sw\.js|webmanifest/.test(f)?'no-cache':'public, max-age=86400','x-content-type-options':'nosniff'});
  res.end(data);
 });
});
const io=new Server(srv,{cors:{origin:ORIGINS.includes('*')?true:ORIGINS},pingInterval:20000,pingTimeout:25000,maxHttpBufferSize:20000});

/* ogni cambiamento: a ciascuno la sua vista, poi salvataggio */
function push(room){
 for(const p of room.players){
  if(!p.sid)continue;
  const s=io.sockets.sockets.get(p.sid); if(!s)continue;
  if(p.left){ s.emit('kicked',{msg:p.kicked?'L\'host ti ha espulso dalla stanza.':'Sei uscito dalla stanza.'}); p.sid=null; p.conn=false; continue; }
  s.emit('view',room.closed?{closed:true}:R.view(room,p.id));
 }
 store.saveSoon(R.rooms);
}
const queued=new Set();
R.setHooks(room=>{ if(queued.has(room))return; queued.add(room); setImmediate(()=>{ queued.delete(room); push(room); }); });

/* limite semplice: niente raffiche di messaggi */
function limiter(){ let n=0,t=Date.now(); return ()=>{ const now=Date.now(); if(now-t>2000){ t=now; n=0; } return ++n<=40; }; }

io.on('connection',socket=>{
 const ok=limiter();
 let bound=null;
 const reply=(ack,fn)=>{
  if(typeof ack!=='function')ack=()=>{};
  if(!ok()){ ack({ok:false,err:'Troppe richieste, rallenta.'}); return; }
  try{ ack(Object.assign({ok:true},fn()||{})); }
  catch(e){ ack({ok:false,err:e instanceof R.GameError?e.message:'Errore del server.'}); if(!(e instanceof R.GameError))console.error(e); }
 };
 const attach=(room,id)=>{
  if(bound&&bound.room!==room)R.unbind(bound.room,socket.id);
  bound={room,id}; R.bind(room,id,socket.id);
 };
 socket.on('create',(d,ack)=>reply(ack,()=>{ const r=R.createRoom(d&&d.name); attach(r.room,r.id); return {code:r.room.code,token:r.token,id:r.id}; }));
 socket.on('join',(d,ack)=>reply(ack,()=>{ const r=R.joinRoom(d&&d.code,d&&d.name); attach(r.room,r.id); return {code:r.room.code,token:r.token,id:r.id}; }));
 socket.on('resume',(d,ack)=>reply(ack,()=>{ const r=R.resume(d&&d.code,d&&d.token); attach(r.room,r.id); return {code:r.room.code,id:r.id}; }));
 socket.on('act',(d,ack)=>reply(ack,()=>{ if(!bound)throw new R.GameError('Non sei in nessuna stanza.'); R.act(bound.room,bound.id,d); }));
 socket.on('disconnect',()=>{ if(bound)R.unbind(bound.room,socket.id); });
});

const n=store.load(R.rooms);
srv.listen(PORT,()=>console.log('Barathrum in ascolto sulla porta '+PORT+(n?' · stanze ripristinate: '+n:'')));
const bye=()=>{ store.saveNow(R.rooms); process.exit(0); };
process.on('SIGTERM',bye); process.on('SIGINT',bye);
