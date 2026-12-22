'use strict';
/* ===== STANZE E PARTITE =====
   Il server è l'unica autorità: tiene lo stato completo (ruoli compresi), valida ogni azione
   e manda a ciascun giocatore solo la sua «vista», con le informazioni che gli spettano. */
const crypto=require('crypto');
const {R,withG}=require('./rules');

const ALPH='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const MAXN=16, MINN=4, NAMEMAX=14, VMAX=40, TCMAX=120;
const HOST_GRACE=+process.env.HOST_GRACE_MS||30*1000;           /* dopo 30 s senza host, l'host passa al primo giocatore connesso */
const IDLE_CLOSE=12*3600*1000;      /* stanze ferme da 12 ore: chiuse */
const rooms=new Map();
let onChange=()=>{}, emitTo=()=>{};

const sha=t=>crypto.createHash('sha256').update(String(t)).digest('hex');
const newId=()=>crypto.randomBytes(9).toString('base64url');
const newToken=()=>crypto.randomBytes(24).toString('base64url');
function newCode(){ for(;;){ let c=''; for(let i=0;i<5;i++)c+=ALPH[crypto.randomInt(ALPH.length)]; if(!rooms.has(c))return c; } }
const cleanName=s=>String(s||'').replace(/[\u0000-\u001f<>]/g,'').replace(/\s+/g,' ').trim().slice(0,NAMEMAX);
class GameError extends Error{}
const fail=m=>{ throw new GameError(m); };

/* ---------- stanze ---------- */
function createRoom(name){
 name=cleanName(name); if(!name)fail('Scrivi un nome.');
 const code=newCode(), tok=newToken(), id=newId();
 const room={code,created:Date.now(),last:Date.now(),state:'lobby',hostId:id,players:[],
  settings:{imp:1,cor:'caso',vote:'segreto',timer:180,sec:30},G:null,map:{},closed:false};
 room.players.push({id,name,tok:sha(tok),ready:false,conn:false,sid:null,seen:Date.now(),left:false});
 rooms.set(code,room); touch(room);
 return {room,id,token:tok};
}
function joinRoom(code,name){
 const room=rooms.get(String(code||'').toUpperCase().trim());
 if(!room||room.closed)fail('Nessuna stanza aperta con questo codice.');
 if(room.state!=='lobby')fail('La partita è già cominciata: si può rientrare solo da un telefono che era già nella stanza.');
 name=cleanName(name); if(!name)fail('Scrivi un nome.');
 const act=room.players.filter(p=>!p.left);
 if(act.length>=MAXN)fail('La stanza è piena: al massimo '+MAXN+' giocatori.');
 if(act.some(p=>p.name.toLowerCase()===name.toLowerCase()))fail('Questo nome è già preso nella stanza.');
 const tok=newToken(), id=newId();
 room.players.push({id,name,tok:sha(tok),ready:false,conn:false,sid:null,seen:Date.now(),left:false});
 touch(room);
 return {room,id,token:tok};
}
function resume(code,token){
 const room=rooms.get(String(code||'').toUpperCase().trim());
 if(!room||room.closed)fail('La stanza non esiste più.');
 const h=sha(token), p=room.players.find(x=>x.tok===h&&!x.left);
 if(!p)fail('Questo telefono non fa più parte della stanza.');
 return {room,id:p.id};
}
function bind(room,id,sid){ const p=pl(room,id); p.conn=true; p.sid=sid; p.seen=Date.now(); touch(room); }
function unbind(room,sid){
 const p=room.players.find(x=>x.sid===sid); if(!p)return;
 p.conn=false; p.sid=null; p.seen=Date.now();
 if(p.id===room.hostId)setTimeout(()=>hostCheck(room),HOST_GRACE+50);
 touch(room);
}
function hostCheck(room){
 if(room.closed)return;
 const h=pl(room,room.hostId);
 if(h&&h.conn&&!h.left)return;
 if(h&&!h.left&&Date.now()-h.seen<HOST_GRACE)return;
 const nx=room.players.find(x=>x.conn&&!x.left);
 if(nx){ room.hostId=nx.id; touch(room); }
}
const pl=(room,id)=>room.players.find(x=>x.id===id);
const active=room=>room.players.filter(x=>!x.left);
const isHost=(room,id)=>room.hostId===id;
function touch(room){ room.last=Date.now(); onChange(room); }

/* ---------- comandi ---------- */
function act(room,id,m){
 const p=pl(room,id); if(!p||p.left)fail('Non sei più nella stanza.');
 if(room.closed)fail('La stanza è chiusa.');
 m=m||{}; const a=String(m.a||'');
 const host=isHost(room,id);
 /* comandi di stanza */
 if(a==='leave'){ leave(room,id); return; }
 if(a==='kick'){ if(!host)fail('Solo l\'host può espellere.'); const q=pl(room,String(m.id)); if(!q||q.id===id)fail('Giocatore non valido.'); leave(room,q.id,true); return; }
 if(a==='close'){ if(!host)fail('Solo l\'host può chiudere la stanza.'); closeRoom(room); return; }
 if(room.state==='lobby'){
  if(a==='ready'){ p.ready=!p.ready; touch(room); return; }
  if(a==='settings'){ if(!host)fail('Solo l\'host può cambiare le impostazioni.'); setSettings(room,m.s||{}); return; }
  if(a==='start'){ if(!host)fail('Solo l\'host può iniziare.'); start(room); return; }
  fail('Comando non valido nella stanza d\'attesa.');
 }
 const i=room.map[id]; if(i==null)fail('Non partecipi a questa partita.');
 withG(room.G,()=>gameAct(room,i,host,a,m));
 const f=room.force; room.force=0; settle(room,!!f); touch(room);
}
function setSettings(room,s){
 const n=active(room).length, S=room.settings;
 if(s.imp!=null)S.imp=Math.max(1,Math.min(4,s.imp|0));
 if(['mai','caso','sempre'].includes(s.cor))S.cor=s.cor;
 if(['segreto','a voce'].includes(s.vote))S.vote=s.vote;
 if([0,120,180,300].includes(+s.timer))S.timer=+s.timer;
 if(s.vas!=null)S.vas=!!s.vas;
 if([20,30,60].includes(+s.sec))S.sec=+s.sec;
 S.imp=Math.min(S.imp,R.maxImp(Math.max(MINN,n)));
 touch(room);
}
function start(room){
 const A=active(room);
 if(A.length<MINN)fail('Servono almeno '+MINN+' giocatori.');
 if(A.length>MAXN)fail('Al massimo '+MAXN+' giocatori.');
 const nr=A.filter(p=>!p.ready&&p.id!==room.hostId);
 if(nr.length)fail('Non sono ancora pronti: '+nr.map(p=>p.name).join(', ')+'.');
 const S=room.settings, imp=Math.min(S.imp,R.maxImp(A.length));
 room.G=withG(null,()=>{ R.newMatch(A.map(p=>p.name),imp,{vote:S.vote,timer:S.timer,cor:S.cor,vas:S.vas!==false}); return R.__get(); });
 room.map={}; A.forEach((p,i)=>{ room.map[p.id]=i; });
 const G=room.G; G.phase='intro'; G.rd={}; G.lwPending=null; G.dl=null;
 room.state='game'; settle(room); touch(room);
}
function closeRoom(room){ room.closed=true; room.state='closed'; touch(room); rooms.delete(room.code); }
/* chi esce (o viene espulso) durante la partita esce anche dal gioco */
function leave(room,id,kicked){
 const p=pl(room,id); if(!p)return;
 p.left=true; p.kicked=!!kicked; p.ready=false;
 if(room.state==='game'&&room.G&&room.map[id]!=null){ withG(room.G,()=>gone(room,room.map[id])); settle(room); }
 if(room.hostId===id){ const nx=room.players.find(x=>x.conn&&!x.left)||room.players.find(x=>!x.left); if(nx)room.hostId=nx.id; }
 if(!active(room).length)closeRoom(room); else touch(room);
}
function gone(room,i){
 const G=R.__get(), q=G.pl[i], ph=G.phase; if(!q)return;
 if(G.lwPending===i){ G.lwd=G.lwd||{}; G.lwd[i]=1; G.lwPending=null; }
 if(!q.alive){ if(G.duel)R.duelLeave(i); return; }
 q.alive=false; q.out={how:'abbandono',day:G.day};
 R.histDay().d.push(q.name+' ha lasciato la partita.');
 /* via anche dalle scelte in corso: chi l'aveva scelto può scegliere di nuovo */
 if(G.night){ const N=G.night; N.ord=N.ord.filter(x=>x!==i); [N.kv,N.rsv].forEach(o=>{ delete o[i]; }); Object.keys(N.kv).forEach(x=>{ if(N.kv[x]===i)delete N.kv[x]; }); }
 if(ph==='vote'&&G.vt){ const V=G.vt; V.ord=V.ord.filter(x=>x!==i); delete V.v[i]; Object.keys(V.v).forEach(x=>{ if(V.v[x]===i)delete V.v[x]; }); }
 if(ph==='verdict'&&G.vres&&G.vres.kind==='tie'){ const V=G.vres; V.tie=V.tie.filter(x=>x!==i); if(V.tie.length<2)G.vres={kind:'left',who:i,duel:true,c:{}}; }
 if(G.duel)R.duelLeave(i);
 if(ph==='wake'&&G.wk){
  const xv=G.wk.xv||{}; delete xv[i]; Object.keys(xv).forEach(x=>{ if(xv[x]===i)xv[x]=-1; });
  if(!G.winner){ if(!R.impAlive().length)G.winner='inn'; else if(!R.innAlive().length)G.winner='imp'; if(G.winner){ G.wkDone=true; G.phase='end'; } }
  return;
 }
 /* se con questa uscita la partita è decisa, si va alla fine; all'alba e al verdetto prima si finisce di leggere */
 if(ph!=='end'&&R.winCheck()&&!['dawn','verdict'].includes(ph))G.phase='end';
}

/* ---------- il tempo: la partita va avanti da sola ----------
   Ogni momento ha una chiave, un tempo massimo e una condizione «hanno fatto tutti».
   Quando hanno fatto tutti si passa avanti subito; se il tempo scade, il gioco sceglie a caso per chi manca.
   Il tempo si ferma se l'host mette in pausa o se nessuno è collegato. */
const TS=+process.env.T_SCALE||1;                 /* solo per le prove automatiche: accorcia i tempi */
const GRACE=1500*TS;                              /* un attimo in più, perché arrivi la scelta già fatta sul telefono */
const LIM={stallo:14000,scrivi:47000,valvole:42000,pressione:22000};
const rndOf=a=>a[Math.floor(Math.random()*a.length)];
function silence(G){ if(G.lwPending!=null){ G.lwd=G.lwd||{}; G.lwd[G.lwPending]=1; G.lwPending=null; } }
function stage(room){
 const G=R.__get(), ph=G.phase, T=(room.settings.sec||30)*1000, on=i=>absent(room,i)===1, id=G.mid+':';
 const livOn=R.alive().filter(on);
 /* le schermate da leggere aspettano il «Ho capito» dei vivi collegati */
 const read=(k,ms,go)=>({k:id+k,ms,read:livOn,done:()=>G.lwPending==null&&livOn.length>0&&livOn.every(x=>(G.ackS||{})[x]),late:()=>silence(G),go});
 if(ph==='intro')return read('intro',80000,()=>{ G.phase='deal'; G.rd={}; });
 if(ph==='deal')return {k:id+'deal',ms:T+15000,done:()=>G.pl.every((p,x)=>!p.alive||G.rd[x]),go:()=>R.nightStart()};
 if(ph==='night'){
  const N=G.night, miss=N.ord.filter(x=>!(x in N.ab));
  if(miss.length)return {k:id+'notte'+G.day,ms:T,late:()=>miss.forEach(x=>{ if(!R.nightAuto(x))N.ab[x]=null; }),go:()=>{ if(N.ord.every(x=>x in N.ab))endNight(); }};
  /* i vivi hanno finito: gli Eco che non hanno ancora scelto hanno pochi secondi */
  const prev=G.dl&&G.dl.k===id+'notte'+G.day?Math.max(1000,G.dl.left/TS):8000;
  return {k:id+'eco'+G.day,ms:Math.min(8000,prev),done:()=>N.eord.filter(on).every(x=>N.eco[x]),go:()=>endNight()};
 }
 if(ph==='dawn')return read('alba'+G.day,T+(G.last&&G.last.dead>=0?10000:0),()=>{ if(G.winner)G.phase='end'; else if(R.wakeDue())R.wakeStart(); else { G.phase='day'; G.vr={}; } });
 if(ph==='day')return {k:id+'giorno'+G.day,ms:(G.timer||0)*1000,done:()=>livOn.length>0&&livOn.every(x=>(G.vr||{})[x]),go:()=>{ R.voteStart(null); G.phase='vote'; }};
 if(ph==='vote'){
  const V=G.vt;
  if(V.voice||G.vote==='a voce')return {k:id+'voce'+G.day,ms:0,manual:1,done:()=>false,go:()=>{}};
  return {k:id+'voto'+G.day,ms:T,done:()=>V.ord.every(x=>V.v[x]!==undefined),late:()=>V.ord.filter(x=>V.v[x]===undefined).forEach(x=>R.voteCast(x,on(x)?rndOf(R.voteOpts(x).concat(-1)):-1)),go:()=>afterVote(R.voteTally())};
 }
 if(ph==='verdict'){ const V=G.vres;
  return read('verdetto'+G.day+V.kind+(V.duel?'d':''),V.kind==='tie'?Math.min(T,20000):T+(G.lwPending!=null?5000:0),()=>{ if(G.winner)G.phase='end'; else if(V.kind==='tie')R.duelStart(V.tie,true); else R.nightStart(); }); }
 if(ph==='duel'){ const D=G.duel, dk='duello'+G.day+'.'+D.rd;
  if(D.st==='rules')return {k:id+dk+'r',ms:T,late:()=>D.ids.slice().forEach(x=>R.duelReady(x)),go:()=>{}};
  if(D.st==='play')return {k:id+dk+'p',ms:Math.max(0,D.t0-Date.now())/TS+(LIM[D.game]||45000),quiet:1,late:()=>D.ids.slice().forEach(x=>{ if(!(x in D.sc))R.duelScore(x,1e9); }),go:()=>{}};
  return read(dk+'e'+(D.res?D.res.kind:'x'),20000,()=>{ if(D.res){ const res=D.res; G.duel=null; afterVote(res); } else R.duelNext(); }); }
 if(ph==='wake'){ const W=G.wk, O=R.wakeOrd();
  if(!W.show)return {k:id+'cavo'+W.r,ms:T+(W.r===1?15000:0),done:()=>R.wakeReady(),late:()=>O.forEach(x=>{ if(W.ch[x]==null)R.wakeAct(x,Math.floor(Math.random()*3)); }),go:()=>R.wakeResolve()};
  if(G.winner)return read('motore',T,()=>{ G.phase='end'; });
  return {k:id+'via'+W.r,ms:T+15000,done:()=>{ const L=O.filter(on); return L.length>0&&L.every(x=>(W.xv||{})[x]!=null); },go:()=>R.wakeXend()}; }
 return null;
}
/* fa avanzare la stanza finché c'è qualcosa di pronto; force = l'host salta l'attesa. Rende vero se è cambiato qualcosa */
function settle(room,force){
 if(room.state!=='game'||!room.G||room.closed)return false;
 let ch=false;
 withG(room.G,()=>{ for(let n=0;n<12;n++){
  const G=R.__get(), s=stage(room); if(!s){ G.dl=null; return; }
  if(!G.dl||G.dl.k!==s.k){ const ms=Math.round((s.ms||0)*TS); G.dl={k:s.k,left:ms,tot:ms,hold:false}; G.ackS={}; ch=true; }
  const late=force||(G.dl.tot>0&&G.dl.left<=-GRACE); force=false;
  if(!late&&!(s.done&&s.done()))return;
  if(late&&s.late)s.late();
  s.go(); ch=true;
 } });
 return ch;
}
let lastT=Date.now();
setInterval(()=>{ const now=Date.now(), dt=Math.min(2000,now-lastT); lastT=now;
 for(const r of rooms.values()){
  if(r.state!=='game'||!r.G||r.closed||!r.players.some(p=>p.conn&&!p.left))continue;
  const D=r.G.dl; if(D&&D.tot>0&&!D.hold)D.left-=dt;
  try{ if(settle(r))touch(r); }catch(e){ console.error('stanza '+r.code,e); }
 } },Math.max(30,250*Math.min(1,TS*4))).unref();

/* ---------- la partita ---------- */
function gameAct(room,i,host,a,m){
 const G=R.__get(), me=G.pl[i], ph=G.phase;
 const needHost=()=>{ if(!host)fail('Aspetta l\'host.'); };
 /* l'host può fermare il tempo o andare avanti subito; la chiave evita di saltare il momento dopo */
 if(a==='hold'){ needHost(); if(!G.dl||m.k!==G.dl.k)return; if(!G.dl.tot||(stage(room)||{}).quiet)fail('Adesso il tempo non si può fermare.'); G.dl.hold=!G.dl.hold; return; }
 if(a==='go'){ needHost(); if(!G.dl||m.k!==G.dl.k)return; const s=stage(room); if(!s)return; if(s.manual)fail('Prima segna il risultato del voto.'); if(s.quiet)fail('La prova è in corso.'); room.force=1; return; }
 /* "Ho capito": chi ha letto la schermata comune. Quando hanno letto tutti i vivi si va avanti da soli */
 if(a==='ack'){ if(!G.dl||m.k!==G.dl.k)return; G.ackS=G.ackS||{}; G.ackS[i]=1; return; }
 if(a==='vready'){ if(ph!=='day'||!me.alive)return; G.vr=G.vr||{}; if(G.vr[i])delete G.vr[i]; else G.vr[i]=1; return; }
 /* la chat dei Tesla: sempre aperta, di notte e di giorno, solo per gli impostori vivi */
 /* i dispetti dei morti: disturbano lo schermo di un vivo (mai durante il duello) */
 if(a==='prank'){
  const k=String(m.k||''), P=PRK[k], t=+m.t, now=Date.now();
  if(!P)fail('Dispetto sconosciuto.');
  if(me.alive||G.winner||['end','intro','deal','duel'].includes(ph))fail('Non ora.');
  if(!G.pl[t]||!G.pl[t].alive||absent(room,t)!==1)fail('Bersaglio non valido.');
  G.pk=G.pk||{n:0,q:[],cd:{},tg:{},js:{}};
  if((G.pk.cd[i]||0)>now)fail('Aspetta ancora un po\'.');
  if((G.pk.tg[t]||0)>now)fail('Quel giocatore è appena stato disturbato.');
  if(k==='js'){ if(G.pk.js[i])fail('Il jumpscare l\'hai già usato.'); G.pk.js[i]=1; }
  G.pk.cd[i]=now+P.cd*1000; G.pk.tg[t]=now+15000;
  G.pk.q.push({id:++G.pk.n,to:t,k,at:now}); if(G.pk.q.length>40)G.pk.q.splice(0,G.pk.q.length-40);
  return;
 }
 if(a==='tchat'){
  if(!me.imp||!me.alive||G.winner||ph==='end'||ph==='intro')fail('Non puoi scrivere qui.');
  const t=String(m.t||'').replace(/[\u0000-\u001f<>]/g,'').trim().slice(0,TCMAX); if(!t)fail('Messaggio vuoto.');
  G.tchat=G.tchat||[]; G.tchat.push({i:i,t:t,day:G.day,ph:ph}); if(G.tchat.length>300)G.tchat.splice(0,G.tchat.length-300);
  return;
 }
 switch(ph){
  case 'deal':
   if(a==='ready'){ G.rd[i]=1; return; }
   break;
  case 'night':
   if(a==='night'){
    if(!me.alive)fail('Sei fuori dalla partita.');
    if(G.night.ab&&(i in G.night.ab))fail('Hai già scelto.');
    const ch={ab:m.ab==null?null:{t:m.ab===-2?null:+m.ab,t2:m.ab2==null?null:+m.ab2}}; if(m.tele!=null)ch.tele=String(m.tele).slice(0,60);
    if(me.imp){ if(m.rs)ch.rs={m:String(m.rs),t:m.rst}; if(m.kill!=null&&(!m.rs||G.night.nImp===1))ch.kill=m.kill; if(m.sp&&R.TACT[m.sp])ch.sp={k:String(m.sp),t:m.spt}; }
    if(me.cor==='profeta')ch.conv=m.conv;
    if(ch.ab&&R.CHARS[me.c].kind==='free')ch.ab={t:null};
    if(!R.nightAct(i,ch))fail('Scelta non valida.');
    return;
   }
   if(a==='eco'){ if(!R.ecoAct(i,{k:String(m.k||''),t:m.t}))fail('Scelta non valida.'); return; }
   break;
  case 'duel': {
   const D=G.duel;
   if(a==='mg_rdy'){ if(!R.duelReady(i))fail('Non sei in duello.'); return; }
   if(a==='mg_pr'){ if(D.st!=='play'||D.ids.indexOf(i)<0||(i in D.sc))return; const p=+m.p; if(isFinite(p))D.pg[i]=Math.max(0,Math.min(1,p)); return; }
   if(a==='mg_sc'){ if(D.st!=='play')fail('La prova non è iniziata.'); if(!R.duelScore(i,m.v,{fs:!!m.fs,err:m.err|0,val:m.val==null?null:+m.val}))fail('Punteggio non valido.'); return; }
   break;
  }
  case 'wake': {
   if(a==='cab'){ if(!R.wakeAct(i,m.c))fail('Scelta non valida.'); return; }
   if(a==='wake_ex'){ if(!R.wakeXv(i,m.x==null?-1:+m.x))fail('Scelta non valida.'); return; }
   break;
  }
  case 'dawn': case 'verdict':
   if(a==='last'){ if(G.lwPending!==i)fail('Non tocca a te.'); const t=String(m.t||'').replace(/[\u0000-\u001f<>]/g,'').replace(/\s+/g,' ').trim().slice(0,VMAX); if(t)G.voices.push({i,t,day:G.day}); G.lwd=G.lwd||{}; G.lwd[i]=1; G.lwPending=null; return; }
   break;
  case 'vote': {
   const V=G.vt, voice=V.voice||G.vote==='a voce';
   if(a==='voice'){ needHost(); if(Object.keys(V.v).length)fail('Qualcuno ha già votato.'); V.voice=1; return; }
   if(a==='vote'&&!voice){ if(!me.alive)fail('Sei fuori dalla partita.'); if(!R.voteCast(i,m.t))fail('Voto non valido.'); return; }
   if(a==='vo'&&voice){
    needHost(); const v=+m.v; let res;
    if(v===-3){ const T=[...new Set((m.ties||[]).map(Number))].filter(x=>G.pl[x]&&G.pl[x].alive); if(T.length<2)fail('Scegli almeno due giocatori in parità.'); res={kind:'tie',c:{},tie:T}; }
    else if(v===-1)res={kind:'none',c:{}};
    else { if(!R.alive().includes(v))fail('Giocatore non valido.'); res={kind:'out',out:v,c:{}}; }
    afterVote(res); return;
   }
   break;
  }
  case 'end': if(a==='again'){ needHost(); backToLobby(room); return; } break;
 }
 fail('Azione non valida in questo momento.');
}
function endNight(){
 const G=R.__get(), L=R.nightResolve(); R.winCheck();
 G.phase='dawn'; G.lwPending=L.dead>=0?L.dead:null;
}
function afterVote(res){
 const G=R.__get();
 R.voteApply(res); if(res.kind==='out')R.winCheck();
 G.phase='verdict'; G.lwPending=(res.kind==='out'&&G.winner!=='fum')?res.out:null;
}
function backToLobby(room){
 room.state='lobby'; room.G=null; room.map={}; room.players.forEach(p=>{ p.ready=false; });
}
/* i dispetti dei morti: k → secondi di attesa per chi lo fa */
const PRK={mir:{cd:30},nebbia:{cd:40},buio:{cd:45},nomi:{cd:30},scappa:{cd:35},js:{cd:20}};
/* 1 = connesso, 0 = disconnesso da poco, 2 = uscito */
function absent(room,i){ const id=Object.keys(room.map).find(k=>room.map[k]===i); const p=pl(room,id); if(!p||p.left)return 2; return p.conn?1:0; }
/* ---------- la vista di ciascun giocatore ---------- */
const P=(G,i)=>({i,name:G.pl[i].name});
function view(room,id){
 const me=pl(room,id);
 const v={code:room.code,me:id,host:room.hostId===id,state:room.state,settings:room.settings,now:Date.now(),
  players:active(room).map(p=>({id:p.id,name:p.name,ready:p.ready,conn:p.conn,host:p.id===room.hostId})),
  hostName:(pl(room,room.hostId)||{}).name||''};
 if(room.state!=='game'||!room.G)return v;
 const i=room.map[id];
 v.game=withG(room.G,()=>{ const g=gameView(room,i), G=R.__get(), s=stage(room);
  if(s&&G.dl&&G.dl.k===s.k){
   g.dl={k:s.k,left:Math.max(0,Math.round(G.dl.left)),tot:G.dl.tot,hold:!!G.dl.hold,quiet:s.quiet||0};
   if(s.read){ const S=G.ackS||{}; g.ack={k:s.k,me:!!S[i],n:s.read.filter(x=>S[x]).length,need:s.read.length,in:s.read.includes(i)}; }
  }
  return g; });
 return v;
}
function gameView(room,i){
 const G=R.__get(), ph=G.phase, mine=i!=null&&G.pl[i];
 const g={phase:ph,day:G.day,ris:G.ris||0,vote:G.vote,timer:G.timer,
  mid:G.mid,safe:R.safeToday()>=0,
  pl:G.pl.map((p,x)=>({name:p.name,alive:p.alive,out:p.out?{how:p.out.how,day:p.out.day}:null,conn:absent(room,x)})),
  voices:(G.voices||[]).map(x=>x.t),
  lw:G.lwPending!=null?{i:G.lwPending,name:G.pl[G.lwPending].name,me:G.lwPending===i}:null,
  winner:G.winner||null};
 if(mine){
  const p=G.pl[i], C=R.CHARS[p.c];
  g.me={i,name:p.name,c:p.c,imp:p.imp,cor:p.cor,alive:p.alive,used:!!p.used.ab,rt:G.rt===i,ris:p.imp?0:(p.ris||0),tras:p.tras,tv:p.tv||0};
  /* la chat dei Tesla arriva solo a chi è impostore: a nessun altro, nemmeno per sbaglio */
  { const now=Date.now(), K=G.pk; if(K){ g.prk=K.q.filter(e=>e.to===i&&now-e.at<8000).map(e=>({id:e.id,k:e.k})); }
    if(!p.alive&&!G.winner&&!['end','intro','deal'].includes(ph)){ g.ghost={ok:ph!=='duel',cd:Math.max(0,((K&&K.cd[i])||0)-now),js:!!(K&&K.js[i]),
      T:G.pl.map((q,x)=>({i:x,name:q.name,busy:Math.max(0,((K&&K.tg[x])||0)-now)})).filter(x=>G.pl[x.i].alive&&absent(room,x.i)===1)}; } }
  if(p.imp)g.tchat=(G.tchat||[]).slice(-120).map(x=>({name:G.pl[x.i].name,t:x.t,mine:x.i===i,day:x.day,ph:x.ph}));
  if(p.imp){ g.me.mates=R.impOf().filter(x=>x!==i).map(x=>G.pl[x].name); g.me.vasOn=!!(G.vasOn&&!G.vasUsed); }
  g.me.nImp=G.pl.filter(x=>x.imp).length;
 }
 if(ph==='deal'){ g.ready=!!(G.rd&&G.rd[i]); g.waiting=G.pl.filter((p,x)=>p.alive&&!G.rd[x]).length; }
 if(ph==='night'){
  const N=G.night, inN=mine&&N.ord.includes(i);
  g.night={mine:!!inN,done:!!(inN&&(i in N.ab)),waiting:N.ord.filter(x=>!(x in N.ab)).length};
  if(inN&&!(i in N.ab)){
   const p=G.pl[i], o={};
   o.ab=R.abInfo(i);
   if(p.imp){ o.killT=R.killTargets(i).map(x=>P(G,x)); o.spT=R.spTargets(i).map(x=>P(G,x));
    o.kv=Object.keys(N.kv).map(Number).filter(x=>x!==i).map(x=>({by:G.pl[x].name,t:G.pl[N.kv[x]].name}));
    o.sp=N.sp?{k:N.sp.k,by:G.pl[N.sp.by].name,t:N.sp.t!=null?G.pl[N.sp.t].name:null}:null;
    o.risT=R.risTargets(i).map(x=>({i:x,name:G.pl[x].name,ris:G.pl[x].ris||0})); o.nImp=N.nImp; o.single=N.nImp===1; o.rv=R.rVal(N.nImp);
    o.rsl=Object.keys(N.rsv||{}).map(Number).filter(x=>x!==i).map(x=>({by:G.pl[x].name,m:N.rsv[x].m,t:N.rsv[x].t!=null?G.pl[N.rsv[x].t].name:''})); }
   if(p.cor==='profeta'){ o.convT=R.convTargets(i).map(x=>P(G,x)); o.conv=G.pl.filter(q=>q.conv&&q.alive).map(q=>q.name); }
   g.night.o=o;
  }
 }
 if(ph==='night'&&mine&&!G.pl[i].alive&&G.night.eord&&G.night.eord.includes(i))g.eco=R.ecoInfo(i);
 if(ph==='duel'&&G.duel){
  const D=G.duel, inD=mine&&D.ids.includes(i);
  g.duel={ids:D.ids.map(x=>P(G,x)),game:D.game,data:inD||D.st!=='rules'?D.data:null,rd:D.rd,st:D.st,rdy:D.rdy,sc:D.sc,fs:D.fs,er:D.er,vl:D.vl,pg:D.pg,
   cd:D.st==='play'?D.t0-Date.now():0,inD:!!inD,done:!!(inD&&(i in D.sc)),again:D.again?D.again.map(x=>G.pl[x].name):null,res:D.res?{kind:D.res.kind,out:D.res.out!=null?D.res.out:null,who:D.res.who!=null?G.pl[D.res.who].name:null}:null};
 }
 if(ph==='wake'&&G.wk){
  const W=G.wk, O=R.wakeOrd();
  g.wake={r:W.r,charge:W.charge,show:W.show,mine:!!(mine&&O.includes(i)&&!W.show),done:!!(mine&&W.ch[i]!=null),clue:mine&&O.includes(i)?W.clue[i]:null,
   waiting:O.filter(x=>W.ch[x]==null).length,ord:O.map(x=>P(G,x)),ex:W.ex.map(x=>G.pl[x].name),rec:W.show?W.log[W.log.length-1]:null,xin:!!(mine&&W.show&&!G.winner&&O.includes(i)),xv:mine&&W.xv&&W.xv[i]!=null?W.xv[i]:null,
   xn:O.filter(x=>W.xv&&W.xv[x]!=null).length,xt:O.length};
 }
 if(ph==='day'){ const L=R.alive().filter(x=>absent(room,x)===1), V=G.vr||{}; g.vr={me:!!(mine&&V[i]),n:L.filter(x=>V[x]).length,need:L.length}; }
 if(ph==='dawn'&&G.last)g.dawn={pub:G.last.pub,dead:G.last.dead};
 if(ph==='vote'){
  const V=G.vt, inV=mine&&V.ord.includes(i);
  g.vt={cands:V.cands?V.cands.map(x=>P(G,x)):null,voice:!!(V.voice||G.vote==='a voce'),mine:!!inV,done:!!(inV&&V.v[i]!==undefined),
   waiting:V.ord.filter(x=>V.v[x]===undefined).length,opts:inV?R.voteOpts(i).map(x=>P(G,x)):[],
   alive:R.alive().filter(x=>!V.cands||V.cands.includes(x)).map(x=>P(G,x)),any:Object.keys(V.v).length>0,
   blkMe:mine&&V.blk===i,blk:V.blk>=0?G.pl[V.blk].name:null};
 }
 if(ph==='verdict'&&G.vres){
  const r=G.vres, secret=!(G.vt&&G.vt.voice)&&G.vote!=='a voce';
  g.vres={duel:!!r.duel,game:r.game||null,vas:!!r.vas,kind:r.kind,out:r.out!=null&&r.out>=0?G.pl[r.out].name:null,saved:r.saved!=null?G.pl[r.saved].name:null,who:r.who!=null?G.pl[r.who].name:null,tie:r.tie?r.tie.map(x=>P(G,x)):null,
   c:secret?Object.keys(r.c||{}).map(k=>({name:+k<0?'Nessuno':G.pl[+k].name,n:r.c[k]})).sort((a,b)=>b.n-a.n):null};
 }
 if(ph==='end')g.end=R.endInfo();
 return g;
}

/* ---------- pulizia ---------- */
setInterval(()=>{ const now=Date.now(); for(const r of rooms.values()){ if(now-r.last>IDLE_CLOSE)closeRoom(r); else if(!r.players.some(p=>p.conn&&!p.left)&&now-r.last>2*3600*1000)closeRoom(r); else hostCheck(r); } },60*1000).unref();

module.exports={rooms,createRoom,joinRoom,resume,bind,unbind,act,view,GameError,
 setHooks:(c,e)=>{ onChange=c; emitTo=e; },pl,active};
