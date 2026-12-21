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
  settings:{imp:1,cor:'caso',vote:'segreto',timer:180},G:null,map:{},closed:false};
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
 touch(room);
}
function setSettings(room,s){
 const n=active(room).length, S=room.settings;
 if(s.imp!=null)S.imp=Math.max(1,Math.min(4,s.imp|0));
 if(['mai','caso','sempre'].includes(s.cor))S.cor=s.cor;
 if(['segreto','a voce'].includes(s.vote))S.vote=s.vote;
 if([0,120,180,300].includes(+s.timer))S.timer=+s.timer;
 if(s.vas!=null)S.vas=!!s.vas;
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
 const G=room.G; G.phase='intro'; G.rd={}; G.tmr={run:false,end:0,left:S.timer}; G.lwPending=null;
 room.state='game'; touch(room);
}
function closeRoom(room){ room.closed=true; room.state='closed'; touch(room); rooms.delete(room.code); }
/* chi esce (o viene espulso) durante la partita esce anche dal gioco */
function leave(room,id,kicked){
 const p=pl(room,id); if(!p)return;
 p.left=true; p.kicked=!!kicked; p.ready=false;
 if(room.state==='game'&&room.G&&room.map[id]!=null)withG(room.G,()=>gone(room,room.map[id]));
 if(room.hostId===id){ const nx=room.players.find(x=>x.conn&&!x.left)||room.players.find(x=>!x.left); if(nx)room.hostId=nx.id; }
 if(!active(room).length)closeRoom(room); else touch(room);
}
function gone(room,i){
 const G=R.__get(), q=G.pl[i]; if(!q||!q.alive)return;
 q.alive=false; q.out={how:'abbandono',day:G.day};
 if(G.night){ const N=G.night; N.ord=N.ord.filter(x=>x!==i); delete N.kv[i]; if(N.ord.every(x=>x in N.ab))endNight(room); }
 if(G.vt){ const V=G.vt; V.ord=V.ord.filter(x=>x!==i); if(G.phase==='vote'&&!(V.voice||G.vote==='a voce')&&V.ord.length&&V.ord.every(x=>V.v[x]!==undefined))endVote(room); }
 if(G.lwPending===i)G.lwPending=null;
 if(G.phase!=='end'&&R.winCheck())G.phase=G.phase==='night'||G.phase==='vote'?'end':G.phase;
}

/* ---------- la partita ---------- */
function gameAct(room,i,host,a,m){
 const G=R.__get(), me=G.pl[i], ph=G.phase;
 const needHost=()=>{ if(!host)fail('Aspetta l\'host.'); };
 if(a==='timer'){ needHost(); if(ph!=='day')fail('Non ora.'); const T=G.tmr; if(T.run){ T.left=Math.max(0,Math.round((T.end-Date.now())/1000)); T.run=false; } else { if(T.left<=0)T.left=G.timer; T.end=Date.now()+T.left*1000; T.run=true; } return; }
 if(a==='skip_absent'){ needHost(); skipAbsent(room); return; }
 /* "Ho capito": chi ha letto la schermata comune lo segnala all'host */
 if(a==='ack'){ const k=ackKey(G); if(!k||m.k!==k)return; if(G.ackK!==k){ G.ackK=k; G.ackS={}; } G.ackS[i]=1; return; }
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
  case 'intro': if(a==='next'){ needHost(); G.phase='deal'; G.rd={}; return; } break;
  case 'deal':
   if(a==='ready'){ G.rd[i]=1; if(G.pl.every((p,x)=>!p.alive||G.rd[x]||absent(room,x)===2))R.nightStart(); return; }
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
    if(G.night.ord.every(x=>x in G.night.ab))endNight(room);
    return;
   }
   if(a==='eco'){ if(!R.ecoAct(i,{k:String(m.k||''),t:m.t}))fail('Scelta non valida.'); return; }
   break;
  case 'duel': {
   const D=G.duel;
   if(a==='mg_rdy'){ if(!R.duelReady(i))fail('Non sei in duello.'); return; }
   if(a==='mg_pr'){ if(D.st!=='play'||D.ids.indexOf(i)<0||(i in D.sc))return; const p=+m.p; if(isFinite(p))D.pg[i]=Math.max(0,Math.min(1,p)); return; }
   if(a==='mg_sc'){ if(D.st!=='play')fail('La prova non è iniziata.'); if(!R.duelScore(i,m.v,{fs:!!m.fs,err:m.err|0,val:m.val==null?null:+m.val}))fail('Punteggio non valido.'); return; }
   if(a==='duel_next'){ needHost(); if(!D.again)fail('Non c\'è niente da rifare.'); R.duelNext(); return; }
   if(a==='duel_end'){ needHost(); if(!D.res)fail('Il duello non è finito.'); const res=D.res; G.duel=null; afterVote(res); return; }
   break;
  }
  case 'wake': {
   const W=G.wk;
   if(a==='cab'){ if(!R.wakeAct(i,m.c))fail('Scelta non valida.'); if(R.wakeReady())R.wakeResolve(); return; }
   if(a==='wake_ex'){ needHost(); if(!W.show)fail('Non ancora.'); if(G.winner){ G.phase='end'; return; } if(!R.wakeExile(m.x==null?-1:+m.x))fail('Scelta non valida.'); return; }
   break;
  }
  case 'dawn': case 'verdict':
   if(a==='last'){ if(G.lwPending!==i)fail('Non tocca a te.'); const t=String(m.t||'').replace(/[\u0000-\u001f<>]/g,'').replace(/\s+/g,' ').trim().slice(0,VMAX); if(t)G.voices.push({i,t,day:G.day}); G.lwd=G.lwd||{}; G.lwd[i]=1; G.lwPending=null; return; }
   if(a==='skip_last'){ needHost(); if(G.lwPending!=null){ G.lwd=G.lwd||{}; G.lwd[G.lwPending]=1; G.lwPending=null; } return; }
   if(ph==='verdict'&&(a==='ball'||a==='duel_go')){ needHost(); const V=G.vres; if(!V||V.kind!=='tie')fail('Non c\'è un pareggio.'); R.duelStart(V.tie,true); return; }
   if(a==='next'){
    needHost(); if(G.lwPending!=null)fail('Aspetta le ultime parole.');
    if(ph==='verdict'&&G.vres&&G.vres.kind==='tie')fail('C\'è un duello da fare.');
    if(G.winner){ G.phase='end'; return; }
    if(ph==='dawn'&&R.wakeDue()){ R.wakeStart(); return; }
    if(ph==='dawn'){ G.phase='day'; G.tmr={run:false,end:0,left:G.timer}; }
    else R.nightStart();
    return;
   }
   break;
  case 'day':
   if(a==='next'){ needHost(); G.tmr.run=false; R.voteStart(null); G.phase='vote'; return; }
   break;
  case 'vote': {
   const V=G.vt, voice=V.voice||G.vote==='a voce';
   if(a==='voice'){ needHost(); if(Object.keys(V.v).length)fail('Qualcuno ha già votato.'); V.voice=1; return; }
   if(a==='vote'&&!voice){ if(!me.alive)fail('Sei fuori dalla partita.'); if(!R.voteCast(i,m.t,{dbl:m.dbl==null?null:+m.dbl,med:!!m.med}))fail('Voto non valido.'); if(V.ord.every(x=>V.v[x]!==undefined))endVote(room); return; }
   if(a==='vo'&&voice){
    needHost(); const v=+m.v; let res;
    if(v===-3){ if(V.cands)res={kind:'tie2',c:{}}; else { const T=[...new Set((m.ties||[]).map(Number))].filter(x=>G.pl[x]&&G.pl[x].alive); if(T.length<2)fail('Scegli almeno due giocatori in parità.'); res={kind:'tie',c:{},tie:T}; } }
    else if(v===-1)res={kind:'none',c:{}};
    else { const C=R.alive().filter(x=>!V.cands||V.cands.includes(x)); if(!C.includes(v))fail('Giocatore non valido.'); res={kind:'out',out:v,c:{}}; }
    afterVote(res); return;
   }
   break;
  }
  case 'end': if(a==='again'){ needHost(); backToLobby(room); return; } break;
 }
 fail('Azione non valida in questo momento.');
}
function endNight(room){
 const G=R.__get(), L=R.nightResolve(); R.winCheck();
 G.phase='dawn'; G.lwPending=L.dead>=0?L.dead:null;
}
function endVote(room){ afterVote(R.voteTally()); }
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
/* le schermate da leggere tutti insieme, che l'host fa avanzare per tutti */
function ackKey(G){
 const ph=G.phase;
 if(ph==='intro')return 'intro';
 if(ph==='dawn')return 'dawn'+G.day;
 if(ph==='verdict')return 'verdict'+G.day+':'+(G.vres?G.vres.kind+(G.vres.duel?'d':''):'');
 if(ph==='duel'&&G.duel&&G.duel.st==='res')return 'duel'+G.duel.rd+':'+G.duel.ids.join(',');
 if(ph==='wake'&&G.wk&&G.wk.show)return 'wake'+G.wk.r;
 return null;
}
function ackView(room,G,i){
 const k=ackKey(G); if(!k)return null;
 const S=G.ackK===k?G.ackS:{}, hi=room.map[room.hostId];
 const need=G.pl.map((p,x)=>x).filter(x=>x!==hi&&absent(room,x)===1);
 return {k,me:!!S[i],n:need.filter(x=>S[x]).length,need:need.length};
}
/* 1 = connesso, 0 = disconnesso da poco, 2 = uscito */
function absent(room,i){ const id=Object.keys(room.map).find(k=>room.map[k]===i); const p=pl(room,id); if(!p||p.left)return 2; return p.conn?1:0; }
/* l'host può andare avanti senza chi non risponde: chi manca dorme, non vota, conferma */
function skipAbsent(room){
 const G=R.__get(), off=i=>absent(room,i)!==1;
 if(G.phase==='deal'){ G.pl.forEach((p,i)=>{ if(off(i))G.rd[i]=1; }); if(G.pl.every((p,x)=>!p.alive||G.rd[x]))R.nightStart(); return; }
 if(G.phase==='night'){
  const N=G.night;
  N.ord.filter(i=>!(i in N.ab)&&off(i)).forEach(i=>{ const p=G.pl[i], ch={ab:null};
   if(p.imp){ const K=R.killTargets(i); ch.kill=K[Math.floor(Math.random()*K.length)]; }
   if(p.cor==='profeta'){ const C=R.convTargets(i); ch.conv=C[0]; }
   R.nightAct(i,ch); });
  if(N.ord.every(x=>x in N.ab))endNight(room); return;
 }
 if(G.phase==='duel'&&G.duel&&!G.duel.res&&!G.duel.again){ const D=G.duel; if(D.st==='rules'){ D.ids.filter(x=>!D.rdy[x]&&off(x)).forEach(x=>R.duelReady(x)); return; } if(D.st==='play'){ D.ids.filter(x=>!(x in D.sc)&&off(x)).forEach(x=>R.duelScore(x,1e9)); return; } }
 if(G.phase==='wake'&&G.wk&&!G.wk.show){ R.wakeOrd().filter(i=>G.wk.ch[i]==null&&off(i)).forEach(i=>R.wakeAct(i,Math.floor(Math.random()*3))); if(R.wakeReady())R.wakeResolve(); return; }
 if(G.phase==='vote'){ const V=G.vt; V.ord.filter(i=>V.v[i]===undefined&&off(i)).forEach(i=>R.voteCast(i,-1)); if(V.ord.every(x=>V.v[x]!==undefined))endVote(room); return; }
 if((G.phase==='dawn'||G.phase==='verdict')&&G.lwPending!=null&&off(G.lwPending)){ G.lwd=G.lwd||{}; G.lwd[G.lwPending]=1; G.lwPending=null; return; }
 fail('Non c\'è nessuno da saltare.');
}

/* ---------- la vista di ciascun giocatore ---------- */
const P=(G,i)=>({i,name:G.pl[i].name});
function view(room,id){
 const me=pl(room,id);
 const v={code:room.code,me:id,host:room.hostId===id,state:room.state,settings:room.settings,now:Date.now(),
  players:active(room).map(p=>({id:p.id,name:p.name,ready:p.ready,conn:p.conn,host:p.id===room.hostId})),
  hostName:(pl(room,room.hostId)||{}).name||''};
 if(room.state!=='game'||!room.G)return v;
 const i=room.map[id];
 v.game=withG(room.G,()=>{ const g=gameView(room,i); g.ack=ackView(room,R.__get(),i); return g; });
 return v;
}
function gameView(room,i){
 const G=R.__get(), ph=G.phase, mine=i!=null&&G.pl[i];
 const g={phase:ph,day:G.day,ris:G.ris||0,vote:G.vote,timer:G.timer,
  tmr:G.tmr?{run:G.tmr.run,left:G.tmr.run?Math.max(0,Math.round((G.tmr.end-Date.now())/1000)):G.tmr.left}:null,
  pl:G.pl.map((p,x)=>({name:p.name,alive:p.alive,out:p.out?{how:p.out.how,day:p.out.day}:null,conn:absent(room,x)})),
  voices:(G.voices||[]).map(x=>x.t),
  lw:G.lwPending!=null?{i:G.lwPending,name:G.pl[G.lwPending].name,me:G.lwPending===i}:null,
  winner:G.winner||null};
 if(mine){
  const p=G.pl[i], C=R.CHARS[p.c];
  g.me={i,name:p.name,c:p.c,imp:p.imp,cor:p.cor,alive:p.alive,used:!!p.used.ab,rt:G.rt===i,ris:p.imp?0:(p.ris||0),tras:p.tras};
  /* la chat dei Tesla arriva solo a chi è impostore: a nessun altro, nemmeno per sbaglio */
  { const now=Date.now(), K=G.pk; if(K){ g.prk=K.q.filter(e=>e.to===i&&now-e.at<8000).map(e=>({id:e.id,k:e.k})); }
    if(!p.alive&&!G.winner&&!['end','intro','deal'].includes(ph)){ g.ghost={ok:ph!=='duel',cd:Math.max(0,((K&&K.cd[i])||0)-now),js:!!(K&&K.js[i]),
      T:G.pl.map((q,x)=>({i:x,name:q.name,busy:Math.max(0,((K&&K.tg[x])||0)-now)})).filter(x=>G.pl[x.i].alive&&absent(room,x.i)===1)}; } }
  if(p.imp)g.tchat=(G.tchat||[]).slice(-120).map(x=>({name:G.pl[x.i].name,t:x.t,mine:x.i===i,day:x.day,ph:x.ph}));
  if(p.imp){ g.me.mates=R.impOf().filter(x=>x!==i).map(x=>G.pl[x].name+(G.pl[x].vas?' (il Vascello)':'')); g.me.vas=!!p.vas; }
  if(p.imp)g.me.nImp=G.pl.filter(x=>x.imp).length; else g.me.nImp=G.pl.filter(x=>x.imp).length;
 }
 if(ph==='deal'){ g.ready=!!(G.rd&&G.rd[i]); g.waiting=G.pl.filter((p,x)=>!G.rd[x]).length; }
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
   cd:D.st==='play'?D.t0-Date.now():0,inD:!!inD,done:!!(inD&&(i in D.sc)),again:D.again?D.again.map(x=>G.pl[x].name):null,res:D.res?{kind:D.res.kind,out:D.res.out!=null?D.res.out:null}:null};
 }
 if(ph==='wake'&&G.wk){
  const W=G.wk, O=R.wakeOrd();
  g.wake={r:W.r,charge:W.charge,show:W.show,mine:!!(mine&&O.includes(i)&&!W.show),done:!!(mine&&W.ch[i]!=null),clue:mine&&O.includes(i)?W.clue[i]:null,
   waiting:O.filter(x=>W.ch[x]==null).length,ord:O.map(x=>P(G,x)),ex:W.ex.map(x=>G.pl[x].name),rec:W.show?W.log[W.log.length-1]:null};
 }
 if(ph==='dawn'&&G.last)g.dawn={pub:G.last.pub,dead:G.last.dead};
 if(ph==='vote'){
  const V=G.vt, inV=mine&&V.ord.includes(i);
  g.vt={cands:V.cands?V.cands.map(x=>P(G,x)):null,voice:!!(V.voice||G.vote==='a voce'),mine:!!inV,done:!!(inV&&V.v[i]!==undefined),
   waiting:V.ord.filter(x=>V.v[x]===undefined).length,opts:inV?R.voteOpts(i).map(x=>P(G,x)):[],
   alive:R.alive().filter(x=>!V.cands||V.cands.includes(x)).map(x=>P(G,x)),any:Object.keys(V.v).length>0,
   vi:inV&&!(V.voice||G.vote==='a voce')?R.voteInfo(i):{},blkMe:mine&&V.blk===i,blk:V.blk>=0?G.pl[V.blk].name:null};
 }
 if(ph==='verdict'&&G.vres){
  const r=G.vres, secret=!(G.vt&&G.vt.voice)&&G.vote!=='a voce';
  g.vres={duel:!!r.duel,game:r.game||null,vas:!!r.vas,kind:r.kind,out:r.out!=null&&r.out>=0?G.pl[r.out].name:null,saved:r.saved!=null?G.pl[r.saved].name:null,tie:r.tie?r.tie.map(x=>P(G,x)):null,
   c:secret?Object.keys(r.c||{}).map(k=>({name:+k<0?'Nessuno':G.pl[+k].name,n:r.c[k]})).sort((a,b)=>b.n-a.n):null};
 }
 if(ph==='end'){
  const W=R.winners();
  g.end={winner:G.winner,extra:W.extra.map(x=>({name:G.pl[x].name,cor:G.pl[x].cor})),twins:W.twins?W.twins.map(x=>G.pl[x].name):null,eco:W.eco&&W.eco.length?W.eco.map(x=>G.pl[x].name):null,wk:!!G.wkDone,
   pl:G.pl.map(p=>({name:p.name,c:p.c,imp:p.imp,cor:p.cor,conv:p.conv,alive:p.alive,out:p.out})),
   hist:G.hist,voices:(G.voices||[]).map(x=>({t:x.t,day:x.day,name:G.pl[x.i].name})),
   fum:G.winner==='fum'?(G.pl.find(p=>p.cor==='fumatore')||{}).name:null,ipn:(G.pl.find(p=>p.c==='Ipnotista')||{}).name||null};
 }
 return g;
}

/* ---------- pulizia ---------- */
setInterval(()=>{ const now=Date.now(); for(const r of rooms.values()){ if(now-r.last>IDLE_CLOSE)closeRoom(r); else if(!r.players.some(p=>p.conn&&!p.left)&&now-r.last>2*3600*1000)closeRoom(r); else hostCheck(r); } },60*1000).unref();

module.exports={rooms,createRoom,joinRoom,resume,bind,unbind,act,view,GameError,
 setHooks:(c,e)=>{ onChange=c; emitTo=e; },pl,active};
