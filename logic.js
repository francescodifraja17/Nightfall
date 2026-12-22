'use strict';
/* ===== BARATHRUM — regole e motore della partita (nessun accesso al DOM: si prova anche da node) ===== */

const MINP=4, MAXP=16;
/* gli impostori sono da 1 a 4, ma devono restare meno degli innocenti: altrimenti la partita finirebbe prima di cominciare */
const maxImp=n=>Math.max(1,Math.min(4,Math.ceil(n/2)-1));

/* ---- i sedici personaggi ---- */
const CHARS={
 Reduce:{g:'m',d:'Veterano di guerra con un occhio d\'ottone. Scorte, risse e sparatorie: è fatto per combattere.',
  ab:'Istinto di sopravvivenza',ad:'Una volta per partita, se di notte viene scelto come vittima, sopravvive all\'attacco. Scatta da solo e protegge soltanto lui.',kind:'passive',once:1,fn:'Sopravvivenza'},
 Professore:{g:'m',d:'Occhiali e giacca di tweed. Smonta serrature, meccanismi e automi. Cerca una collega scomparsa alla Tesla.',
  ab:'Esame a fondo',ad:'Una volta per partita esamina un giocatore e scopre se nella sua mente si nasconde Tesla.',kind:'target',once:1,fn:'Indagine'},
 Fuochista:{g:'m',d:'Braccio d\'ottone a pistoni, una vita davanti alle caldaie. Ripara, modifica e sabota.',
  ab:'Valvola chiusa',ad:'Una volta per partita blocca l\'abilità notturna di un altro giocatore: quella notte non funziona.',kind:'target',once:1,fn:'Blocco'},
 Diva:{g:'f',d:'Abito rosso e voce da palcoscenico. Invitata al gala della Tesla, apre porte che agli altri restano chiuse.',
  ab:'Controfigura',ad:'Ogni notte sceglie un giocatore come controfigura. Se quella notte i Tesla attaccano lei, muore lui al suo posto. Funziona una volta sola per partita.',kind:'target',trig:1,fn:'Scambio'},
 Dirigente:{g:'m',d:'Completo nero e impianti discreti sul collo. Controlla i conti, corrompe e dà ordini.',
  ab:'Documenti falsi',ad:'Una volta per partita falsifica i documenti di un giocatore: quella notte chi indaga su di lui scopre il contrario della verità. Può coprire un Tesla o far sospettare di un innocente.',kind:'target',once:1,self:1,fn:'Depistaggio'},
 Cronista:{g:'f',d:'Trench e taccuino. Scrive cronaca nera per l\'Evening Courier e segue una soffiata sul treno.',
  ab:'Fonte anonima',ad:'Ogni notte fa sorvegliare la porta di un giocatore: al mattino si scopre quante persone sono passate da lui, ma non chi.',kind:'target',fn:'Informazioni'},
 Detective:{g:'m',d:'Ex poliziotto diventato investigatore privato. Cerca il marito sparito di una vedova.',
  ab:'Pedinamento',ad:'Ogni notte pedina un giocatore e scopre se si è mosso nel buio, cioè se ha usato un potere. Non scopre quale, né su chi.',kind:'target',fn:'Pedinamento'},
 Infermiera:{g:'f',d:'Anni di turni di notte al Bellevue Hospital. Ricuce chiunque, senza fare domande.',
  ab:'Pronto soccorso',ad:'Tre volte per partita veglia su un giocatore: quella notte i Tesla non possono ucciderlo. Mai la stessa persona per due notti di fila. Può proteggere sé stessa una sola volta.',kind:'target',self:1,uses:3,fn:'Protezione'},
 Reverendo:{g:'m',d:'Prete di Hell\'s Kitchen che ha seppellito troppi operai morti «di fumo». Resiste meglio degli altri alle Voci.',
  ab:'Benedizione',ad:'Ogni notte prega su un giocatore, anche su sé stesso, e gli toglie 30 di Risonanza. Resiste alle Voci: la sua Risonanza sale solo della metà.',kind:'target',self:1,fn:'Purificazione'},
 Jazzista:{g:'m',d:'Trombettista del Blue Valve, ad Harlem. Quando suona, qualcuno canta con lui: sente le Voci prima di tutti.',
  ab:'Sinfonia delle Voci',ad:'Una volta per partita ascolta le Voci e scopre quanti Tesla sono ancora vivi, ma non chi sono.',kind:'free',once:1,fn:'Percezione'},
 Gemelli:{g:'p',d:'Fratello e sorella, cresciuti tra gli orologi del padre. Sul treno sedevano vicini, e qualcosa li lega ancora.',
  ab:'Legame di sangue',ad:'Sono due giocatori. Nella prima notte si riconoscono, ma nessuno dei due sa da che parte stia l\'altro. Se arrivano vivi entrambi alla fine, vincono insieme, qualunque squadra vinca. Una volta per partita ognuno può mandare all\'altro un messaggio segreto, che l\'altro legge la notte dopo.',kind:'twin',fn:'Telepatia'},
 Ladro:{g:'m',d:'Grimaldelli in tasca e guanti sottili. Sul treno ha alleggerito più di un passeggero.',
  ab:'Mani leste',ad:'Di notte ruba l\'abilità di un giocatore, senza sapere quale sia. La notte dopo la usa al posto suo, e il derubato resta senza. Chi non ha un\'abilità da usare di notte ha le tasche vuote: il furto non serve a niente.',kind:'steal',fn:'Furto'},
 Ipnotista:{g:'m',d:'Pendolo d\'oro e voce bassa. Nei teatri di Broadway faceva dormire le platee: ora vuole di più.',
  ab:'Pendolo',ad:'Ogni notte ipnotizza un giocatore, che non se ne accorge. Gioca da solo: vince se tutti i giocatori ancora vivi sono ipnotizzati.',kind:'target',fn:'Ipnosi',solo:1},
 Mediatore:{g:'m',d:'Guanti di pelle e bastone d\'ottone. Ha chiuso accordi tra sindacati e Tesla senza mai alzare la voce.',
  ab:'Salvacondotto',ad:'Una volta per partita, di notte, protegge un giocatore, anche se stesso: il giorno dopo non può essere eliminato, né con il voto né con il duello. Il giornale dice che qualcuno è protetto, ma non chi.',kind:'target',once:1,self:1,fn:'Immunità'},
 Fotografo:{g:'m',d:'Macchina a soffietto e una lente d\'ottone sull\'occhio. Le sue lastre vedono quello che gli occhi non vedono.',
  ab:'Foto al buio',ad:'Ogni notte fotografa un giocatore e scopre il valore della sua Risonanza. Attento: i Tesla sanno truccare la foto, quindi il numero non basta a smascherarli.',kind:'target',self:1,fn:'Misura'},
 Ricattatore:{g:'m',d:'Gessato e buste chiuse con la ceralacca. Conosce un segreto di ognuno di voi.',
  ab:'Busta sigillata',ad:'Una volta per partita sceglie un giocatore: il giorno dopo non può votare.',kind:'target',once:1,fn:'Ricatto'}
};
const CHAR_ORDER=['Reduce','Professore','Fuochista','Diva','Dirigente','Cronista','Detective','Infermiera','Reverendo','Jazzista','Gemelli','Ladro','Ipnotista','Mediatore','Fotografo','Ricattatore'];
const ART={Reduce:'il',Professore:'il',Fuochista:'il',Diva:'la',Dirigente:'il',Cronista:'la',Detective:'il',Infermiera:'l\'',Reverendo:'il',Jazzista:'il',Gemelli:'i',Ladro:'il',Ipnotista:'l\'',Mediatore:'il',Fotografo:'il',Ricattatore:'il'};
/* il Ladro può usare solo abilità notturne attive: le altre, rubate, vanno a vuoto */
const STEALABLE=['Professore','Fuochista','Dirigente','Cronista','Detective','Infermiera','Reverendo','Jazzista','Fotografo','Ricattatore','Diva','Mediatore'];
const theC=c=>ART[c]+(ART[c].endsWith('\'')?'':' ')+c;

/* ---- le azioni di Tesla: una sola per notte, scelta dal gruppo degli impostori ---- */
const TACT={
 interf:{n:'Interferenza',d:'Stanotte un giocatore non riesce a usare la sua abilità.'},
 traccia:{n:'Falsa traccia',d:'Lasci prove false su un giocatore: chi indaga su di lui stanotte lo crederà colpevole.'},
 oscura:{n:'Oscuramento',d:'Domattina il giornale tace su salvataggi, furti, blocchi, benedizioni, ipnosi e sulla Fonte anonima.',free:1}
};
/* ---- la Risonanza: ognuno ha la sua, da 0 a 100. A 100 Tesla prende il corpo: il giocatore diventa un impostore ---- */
const TELEMAX=40, TCMAX=120;
const RIS={start:10,night:5,death:5,onda:10,fuoco:35,bless:30,max:100};
const RMODE={onda:{n:'Onda'},fuoco:{n:'Fuoco'}};
/* più Tesla ci sono, meno vale la Risonanza di ognuno: il valore scende con la radice quadrata del loro numero
   (1 Tesla: 10/35 · 2: 7/25 · 3: 6/20 · 4: 5/18). Insieme restano più forti, ma non il doppio o il triplo */
const rVal=n=>{ n=Math.max(1,n|0); return {onda:Math.round(RIS.onda/Math.sqrt(n)),fuoco:Math.round(RIS.fuoco/Math.sqrt(n))}; };
const rDesc=(m,v)=>m==='onda'?'+'+v.onda+' di Risonanza a tutti i giocatori vivi.':'+'+v.fuoco+' di Risonanza a un giocatore solo.';
/* quanta Risonanza riceve davvero un giocatore: gli impostori sono la sorgente, il Reverendo resiste */
function risAdd(x,v){ const p=G.pl[x]; if(!p||!p.alive)return 0; const d=p.c==='Reverendo'&&v>0?Math.ceil(v/2):v;
 /* la lastra di un impostore è truccata: mostra il numero che avrebbe se fosse innocente */
 if(p.imp){ p.fris=Math.max(0,Math.min(95,(p.fris==null?RIS.start:p.fris)+d)); return 0; }
 p.ris=Math.max(0,Math.min(RIS.max,(p.ris||0)+d)); return d; }
/* chi diventa Tesla: la sua lastra, da lì in poi, parte da un numero alto ma credibile */
function toTesla(x){ const p=G.pl[x]; p.fris=80+rnd(15); p.imp=true; p.cor=null; p.conv=false; p.tras=G.day; }
const risAll=v=>alive().forEach(x=>risAdd(x,v));
/* la barra pubblica: il Motore Primo, la media della Risonanza di chi è ancora vivo e umano */
/* Motore Primo = media della Risonanza dei vivi + la spinta del Motore stesso
   (ogni notte e ogni morte lo caricano, senza toccare le cifre personali) */
const motAdd=v=>{ G.mot=Math.min(RIS.max,(G.mot||0)+v); };
function risAvg(){ const a=alive().filter(x=>!G.pl[x].imp); G.ris=Math.min(RIS.max,(a.length?Math.round(a.reduce((s,x)=>s+(G.pl[x].ris||0),0)/a.length):0)+(G.mot||0)); return G.ris; }

/* ---- il Corrotto: qualcuno che ha respirato troppo Nerofondo. Non è un impostore e non uccide; gioca per sé o per Tesla ---- */
const CORR={
 devoto:{n:'Il Devoto',d:'Le Voci ti hanno promesso un posto accanto a Tesla. **Vinci se vincono i Tesla**, anche se esci prima della fine. Non sai chi sono, e loro non sanno di te. Chi indaga su di te ti crede innocente: accusa gli altri e confondi le acque.'},
 fumatore:{n:'Il Fumatore',d:'Il fumo ti ha tolto il senno: vuoi che ti condannino. **Vinci da solo se il gruppo ti elimina di giorno**, e la partita finisce lì. Se muori di notte, hai perso. Fatti sospettare, ma senza esagerare.'},
 profeta:{n:'Il Profeta del Nerofondo',d:'Ogni notte converti un giocatore, che non se ne accorge. **Vinci anche tu**, chiunque vinca la partita, se alla fine sei vivo e i tuoi convertiti sono **più della metà** degli altri giocatori ancora vivi.'}
};
const COR_KEYS=['devoto','fumatore','profeta'];

/* ---- le frasi del mattino ----
   Una sola per ogni fatto, sempre la stessa: un po' di atmosfera, ma deve essere chiaro cosa è successo */
const TX={
 morto:n=>`All'alba trovate **${n}** senza vita. È fuori dalla partita, e nessuno sa da che parte stesse.`,
 vivi:'All\'alba siete ancora tutti vivi.',
 pace:'All\'alba siete ancora tutti vivi: stanotte i Tesla non hanno colpito nessuno.',
 buio:'Una **nebbia nera** ha coperto la notte: il giornale ha perso una parte delle notizie.',
 contro:'I Tesla hanno colpito, ma nel letto della vittima c\'era la sua **controfigura**.',
 prot:'I Tesla hanno colpito, ma **qualcuno vegliava sulla vittima**: è ancora viva.',
 red:'I Tesla hanno scelto la vittima sbagliata: **si è svegliata in tempo e si è difesa da sola**.',
 furto:'Un **ladro** ha frugato nelle tasche di uno di voi mentre dormiva.',
 rubata:'Stanotte qualcuno ha usato un\'**abilità rubata**.',
 blocco:'Uno di voi ha provato a usare la sua abilità, ma **qualcuno l\'ha bloccato**.',
 blocchi:'Più di uno di voi ha provato a usare la sua abilità, ma **è stato bloccato**.',
 onda:'Un\'**onda di Risonanza** ha attraversato il rifugio: stanotte è salita a tutti.',
 fuoco:'Le Voci hanno tormentato **una persona sola** fino all\'alba: la sua Risonanza è salita di colpo.',
 prof:y=>'Uno di voi è stato esaminato a fondo: nella sua mente **'+(y?'c\'è traccia di Tesla':'non c\'è traccia di Tesla')+'**.',
 det:y=>'Uno di voi è stato pedinato per tutta la notte: **'+(y?'si è mosso nel buio':'non si è mai mosso')+'**.',
 cron:n=>'Una fonte anonima ha sorvegliato la porta di uno di voi: stanotte '+(n===0?'**non è entrato nessuno**':n===1?'è entrata **una persona**':'sono entrate **'+n+' persone**')+'.',
 cronBuio:'Una fonte anonima ha sorvegliato una porta, ma la nebbia nera ha nascosto tutto.',
 jazz:n=>'Una tromba ha suonato piano e le Voci hanno risposto: tra i vivi '+(n===1?'c\'è ancora **un Tesla**':'ci sono ancora **'+n+' Tesla**')+'.',
 bless:'Una **preghiera** ha calmato le Voci nella testa di uno di voi: la sua Risonanza è scesa.',
 ipn:'Un pendolo d\'oro ha oscillato nel buio: uno di voi è finito **sotto ipnosi**.',
 ricatto:'Una busta sigillata è scivolata sotto una porta: **uno di voi è sotto ricatto e oggi non può votare**.',
 salvo:'Nella notte è stato firmato un accordo: **oggi uno di voi non può essere eliminato**, né con il voto né con il duello.',
 foto:n=>'Una foto scattata al buio mostra un alone intorno a una testa: uno di voi ha **'+n+' di Risonanza**.',
 tras:'La Risonanza di **uno di voi** è arrivata a 100: Tesla ha preso il suo corpo, e ora siede in mezzo a voi.',
 trasP:'La Risonanza di **più di uno di voi** è arrivata a 100: Tesla ha preso i loro corpi, e ora siedono in mezzo a voi.'
};

/* ---- stato ---- */
let G=null;
const rnd=n=>Math.floor(Math.random()*n);
const shuffle=a=>{ for(let i=a.length-1;i>0;i--){ const j=rnd(i+1); const t=a[i]; a[i]=a[j]; a[j]=t; } return a; };
const pick=a=>a[rnd(a.length)];

function newMatch(names,nImp,opt){
 const n=names.length;
 if(n<MINP||n>MAXP)throw new Error('giocatori');
 nImp=Math.max(1,Math.min(maxImp(n),nImp|0));
 /* sorteggio: i Gemelli occupano due posti; l'Ipnotista gioca da solo e compare da 6 giocatori in su */
 const chars=[];
 shuffle(CHAR_ORDER.slice()).forEach(c=>{
  if(chars.length>=n)return;
  if(c==='Ipnotista'&&n<6)return;
  if(c==='Gemelli'){ if(n-chars.length>=2)chars.push(c,c); return; }
  chars.push(c);
 });
 /* con 16 giocatori servono anche i Gemelli: se il sorteggio li ha lasciati fuori, prendono il posto di un altro */
 if(chars.length<n&&chars.indexOf('Gemelli')<0){ chars.pop(); chars.push('Gemelli','Gemelli'); }
 shuffle(chars);
 const imp=shuffle(names.map((x,i)=>i).filter(i=>!CHARS[chars[i]].solo)).slice(0,nImp);
 G={v:1,day:0,phase:'deal',k:0,
  pl:names.map((nm,i)=>({name:nm,c:chars[i],imp:imp.indexOf(i)>=0,alive:true,out:null,used:{},self:0,n:0,cor:null,conv:false,ris:RIS.start,tras:null,hyp:false,steal:0})),
  vote:(opt&&opt.vote)||'segreto',timer:(opt&&opt.timer)||180,
  night:null,last:null,log:[],winner:null,nurseLast:{},ris:RIS.start,rt:null,voices:[],hist:[],blk:null,safe:null,mid:Math.random().toString(36).slice(2,8),nImp0:imp.length,
  mot:0,vasOn:!(opt&&opt.vas===false),vasUsed:false,duel:null,wk:null,wkDone:false};
 /* il Corrotto compare a caso (o sempre, o mai), da 5 giocatori in su */
 const cm=(opt&&opt.cor)||'caso';
 if(n>=5&&(cm==='sempre'||(cm==='caso'&&Math.random()<.6))){ const inn=G.pl.map((p,i)=>i).filter(i=>!G.pl[i].imp&&!CHARS[G.pl[i].c].solo); G.pl[pick(inn)].cor=pick(COR_KEYS); }
 return G;
}
const alive=()=>G.pl.map((p,i)=>i).filter(i=>G.pl[i].alive);
const impAlive=()=>alive().filter(i=>G.pl[i].imp);
const innAlive=()=>alive().filter(i=>!G.pl[i].imp);
const nm=i=>G.pl[i]?G.pl[i].name:'?';
const nmList=a=>{ const n=a.map(nm); return n.length<2?n.join(''):n.slice(0,-1).join(', ')+' e '+n[n.length-1]; };

/* l'Ipnotista vince da solo quando tutti gli altri vivi sono ipnotizzati */
function ipnWin(){ return alive().some(x=>G.pl[x].c==='Ipnotista'&&!G.pl[x].imp&&alive().filter(y=>y!==x).every(y=>G.pl[y].hyp)); }
const twinOf=i=>G.pl.findIndex((p,x)=>x!==i&&p.c==='Gemelli');
function winCheck(){
 if(G.winner)return G.winner;
 if(ipnWin()){ G.winner='ipn'; return 'ipn'; }
 if(!impAlive().length){ G.winner='inn'; return 'inn'; }
 if(impAlive().length>=innAlive().length){ G.winner='imp'; return 'imp'; }
 return null;
}

/* ---- la notte ---- */
function nightStart(){
 G.day++;
 G.night={ord:alive(),k:0,ab:{},kv:{},sp:null,rsv:{},nImp:impAlive().length,eord:ecoOrd(),ek:0,eco:{}};
 G.phase='night'; G.k=0;
}
/* cosa può fare il giocatore i con la sua abilità stanotte */
function abAvail(i){
 const p=G.pl[i], C=CHARS[p.c];
 if(p.imp)return false; /* chi è Tesla ha perso il potere del suo personaggio */
 if(C.kind==='passive')return false;
 if(C.kind==='twin'){ const t=twinOf(i); return !p.used.tele&&t>=0&&G.pl[t].alive; }
 if((C.once||C.trig)&&p.used.ab)return false;
 if(C.uses&&(p.n||0)>=C.uses)return false;
 if(robbedBy(i)>=0)return false;
 return true;
}
/* il bottino del Ladro vale per la notte dopo il furto */
const lootOf=i=>{ const l=G.pl[i].loot; return l&&l.day===G.day-1&&G.pl[l.v]?l:null; };
const robbedBy=i=>G.pl.findIndex((q,x)=>q.alive&&q.c==='Ladro'&&lootOf(x)&&lootOf(x).v===i&&lootOf(x).ok);
/* i bersagli di un'abilità: c è il personaggio di cui si usa il potere (per il Ladro, quello rubato) */
function abTargets(i,c){
 const p=G.pl[i]; c=c||p.c; const C=CHARS[c];
 if(C.kind!=='target')return [];
 return alive().filter(t=>{
  if(t===i)return !!C.self&&!(c==='Infermiera'&&p.self>=1);
  if(c==='Infermiera'&&G.nurseLast[i]===t)return false;
  if(c==='Ipnotista'&&G.pl[t].hyp)return false;
  return true;
 });
}
/* il Ladro deruba alla cieca: qualunque altro vivo */
const stealTargets=i=>alive().filter(t=>t!==i);
/* tutto quello che serve per mostrare il passo dell'abilità, uguale sul telefono unico e online */
function abInfo(i){
 const p=G.pl[i], C=CHARS[p.c], P=x=>({i:x,name:nm(x)});
 const o={c:p.c,kind:C.kind,avail:abAvail(i),T:[],note:null};
 if(p.c==='Gemelli'){ const t=twinOf(i); o.twin=t>=0?nm(t):null; o.twinDead=t>=0&&!G.pl[t].alive; o.inbox=(G.tele||[]).filter(m=>m.to===i&&m.day<G.day).map(m=>m.t); o.sent=!!p.used.tele; }
 if(p.c==='Ipnotista')o.hyp=alive().filter(x=>x!==i&&G.pl[x].hyp).map(nm);
 if(C.uses)o.left=Math.max(0,C.uses-(p.n||0));
 if(p.c==='Infermiera'&&G.nurseLast[i]!=null&&G.pl[G.nurseLast[i]])o.nurseLast=nm(G.nurseLast[i]);
 if(robbedBy(i)>=0)o.note='robbed';
 if(!o.avail)return o;
 if(C.kind==='target')o.T=abTargets(i).map(P);
 if(C.kind==='steal'){
  const l=lootOf(i);
  if(l&&l.ok)o.loot={name:nm(l.v),c:l.c,ab:CHARS[l.c].ab,ad:CHARS[l.c].ad,kind:CHARS[l.c].kind,T:abTargets(i,l.c).map(P)};
  else { if(l)o.lootEmpty=nm(l.v); o.steal=stealTargets(i).map(P); }
 }
 return o;
}
const killTargets=i=>alive().filter(t=>!G.pl[t].imp);
const spTargets=i=>alive().filter(t=>t!==i);
/* la scelta di un giocatore: {ab:{t}|null, kill:t|undefined, rs:{m,t}|undefined, sp:{k,t}|undefined}.
   Un impostore sceglie: votare la vittima, oppure usare la Risonanza (una sola per notte, per tutto il gruppo) */
const risTargets=i=>killTargets(i);
function nightAct(i,ch){
 /* la Telepatia dei Gemelli: un messaggio di poche parole, una volta per partita */
 if(ch&&ch.tele!=null&&String(ch.tele).trim()){
  const p=G.pl[i], t=twinOf(i);
  if(p.c!=='Gemelli'||p.imp||p.used.tele||t<0||!G.pl[t].alive)return false;
  ch=Object.assign({},ch); ch._tele=String(ch.tele).replace(/[\u0000-\u001f<>]/g,'').trim().slice(0,TELEMAX);
 }
 const N=G.night; if(!N||N.ord.indexOf(i)<0||N.ab[i]!==undefined)return false;
 const p=G.pl[i];
 let ab=null;
 if(ch.ab){
  if(!abAvail(i))return false;
  const C=CHARS[p.c];
  if(C.kind==='target'){ if(abTargets(i).indexOf(+ch.ab.t)<0)return false; ab={t:+ch.ab.t}; }
  else if(C.kind==='steal'){
   const l=lootOf(i);
   if(l&&l.ok){ const K=CHARS[l.c].kind;
    if(K==='target'){ if(abTargets(i,l.c).indexOf(+ch.ab.t)<0)return false; ab={t:+ch.ab.t,use:1}; } else ab={t:null,use:1}; }
   else { if(stealTargets(i).indexOf(+ch.ab.t)<0)return false; ab={t:+ch.ab.t}; }
  }
  else ab={t:null};
 }
 if(p.imp){
  if(ab)return false; /* niente potere del personaggio per chi è Tesla */
  /* un Tesla da solo può uccidere E usare la Risonanza; con più Tesla ognuno sceglie una delle due */
  const solo=N.nImp===1, hasK=ch.kill!=null&&+ch.kill>=0, hasR=!!ch.rs;
  if(hasR){ if(!RMODE[ch.rs.m])return false; if(ch.rs.m==='fuoco'&&risTargets(i).indexOf(+ch.rs.t)<0)return false; }
  if(hasK&&killTargets(i).indexOf(+ch.kill)<0)return false;
  if(!hasK&&!hasR)return false;
  if(hasK&&hasR&&!solo)return false;
  /* prima si controlla tutto, poi si scrive: una scelta non valida non deve lasciare tracce */
  let sp=null;
  if(ch.sp&&!N.sp&&TACT[ch.sp.k]){
   const free=TACT[ch.sp.k].free;
   if(!free&&(ch.sp.t==null||spTargets(i).indexOf(+ch.sp.t)<0))return false;
   sp={k:ch.sp.k,t:free?null:+ch.sp.t,by:i};
  }
  if(hasR)N.rsv[i]={m:ch.rs.m,t:ch.rs.m==='fuoco'?+ch.rs.t:null};
  if(hasK)N.kv[i]=+ch.kill;
  if(sp)N.sp=sp;
 }
 if(p.cor==='profeta'){ if(ch.conv==null||convTargets(i).indexOf(+ch.conv)<0)return false; N.cv=+ch.conv; }
 N.ab[i]=ab;
 if(ch._tele){ (G.tele=G.tele||[]).push({from:i,to:twinOf(i),t:ch._tele,day:G.day}); p.used.tele=1; }
 return true;
}
const convTargets=i=>alive().filter(t=>t!==i);
/* chi non sceglie in tempo: il gioco decide a caso per lui. Le abilità che si usano poche volte per partita non vengono sprecate */
function nightAuto(i){
 const N=G.night, p=G.pl[i], ch={ab:null}; if(!N||N.ord.indexOf(i)<0||N.ab[i]!==undefined)return false;
 if(p.imp){
  /* se un altro Tesla ha già scelto la vittima lo segue, altrimenti sceglie a caso */
  const mate=Object.keys(N.kv).map(x=>N.kv[x]), K=killTargets(i);
  ch.kill=mate.length?pick(mate):pick(K);
 } else {
  if(p.cor==='profeta'){ const C=convTargets(i), F=C.filter(x=>!G.pl[x].conv); ch.conv=pick(F.length?F:C); }
  const C=CHARS[p.c];
  if(abAvail(i)&&!C.once&&!C.uses&&!C.trig){
   if(C.kind==='target'){ const T=abTargets(i); if(T.length)ch.ab={t:pick(T)}; }
   else if(C.kind==='steal'){ const l=lootOf(i);
    if(l&&l.ok){ if(CHARS[l.c].kind==='target'){ const T=abTargets(i,l.c); if(T.length)ch.ab={t:pick(T)}; } else ch.ab={t:null}; }
    else { const T=stealTargets(i); if(T.length)ch.ab={t:pick(T)}; } }
  }
 }
 return nightAct(i,ch)||nightAct(i,{ab:null,kill:ch.kill,conv:ch.conv});
}
function killChoice(){
 const N=G.night, c={};
 Object.keys(N.kv).forEach(i=>{ const t=N.kv[i]; c[t]=(c[t]||0)+1; });
 const ks=Object.keys(c); if(!ks.length)return -1;
 const mx=Math.max(...ks.map(k=>c[k]));
 return +pick(ks.filter(k=>c[k]===mx));
}
/* risoluzione: Interferenza, furto del Ladro, blocchi del Fuochista, registri e falsa traccia, Risonanza, protezione, attacco,
   indagini, Benedizione, ipnosi, ricatto, Trasmigrazione.
   Il riepilogo è uno solo, per tutti: dice cosa è successo, mai chi l'ha fatto. */
function nightResolve(){
 const N=G.night, P=G.pl, rep=[];
 const blocked={}, sab={}, inv={}, fake={}, prot={}, eff={}, X={};
 const sp=N.sp, dark=!!(sp&&sp.k==='oscura');
 let nBlock=0, nSab=0;
 Object.keys(N.ab).forEach(i=>{ X[i]=N.ab[i]; });
 /* 1. l'Interferenza di Tesla */
 if(sp&&sp.k==='interf'){ blocked[sp.t]=1; }
 /* 2. il Ladro che usa il bottino della notte prima lavora con il personaggio derubato */
 N.ord.filter(i=>P[i].c==='Ladro'&&N.ab[i]&&N.ab[i].use).forEach(i=>{ eff[i]=lootOf(i).c; });
 const role=i=>eff[i]||P[i].c;
 const used=i=>!!X[i];
 const by=c=>N.ord.filter(i=>role(i)===c&&used(i));
 /* 3. i blocchi del Fuochista (anche quello rubato) */
 by('Fuochista').forEach(i=>{ if(blocked[i])return; blocked[X[i].t]=1; });
 const ok=i=>used(i)&&!blocked[i];
 nBlock=N.ord.filter(i=>used(i)&&blocked[i]).length;
 /* il furto di stanotte: se il Ladro non è bloccato, si porta via l'abilità per la notte dopo */
 const thefts=[];
 N.ord.filter(i=>P[i].c==='Ladro'&&N.ab[i]&&!N.ab[i].use).forEach(i=>{
  if(blocked[i])return;
  const v=N.ab[i].t, c=P[v].c, good=STEALABLE.indexOf(c)>=0&&abAvail(v);
  P[i].loot={v:v,c:c,day:G.day,ok:good}; thefts.push({by:i,v:v,ok:good});
 });
 /* 4. registri e falsa traccia */
 by('Dirigente').forEach(i=>{ if(!ok(i))return; inv[X[i].t]=i; });
 if(sp&&sp.k==='traccia')fake[sp.t]=1;
 /* 5. la Risonanza: il Motore la alza a tutti ogni notte; gli impostori possono spingerla con l'Onda o con il Fuoco */
 G.rt=null; motAdd(RIS.night);
 /* ogni Tesla che usa la Risonanza la spinge con il valore scalato sul numero di Tesla vivi a inizio notte */
 /* i fantasmi: nebbia (+) e calma (-) */
 const eco=N.eco||{};
 Object.keys(eco).forEach(e=>{ const c=eco[e]; if(P[c.t]&&P[c.t].alive&&(c.k==='nebbia'||c.k==='calma'))risAdd(c.t,c.k==='nebbia'?ECO.ris:-ECO.ris); });
 const RV=rVal(N.nImp||impAlive().length), rsv=N.rsv||{}, rsl=Object.keys(rsv).map(Number).filter(i=>P[i].imp);
 const onda=rsl.some(i=>rsv[i].m==='onda');
 rsl.forEach(i=>{ const r=rsv[i]; if(r.m==='onda')risAll(RV.onda); else { risAdd(r.t,RV.fuoco); G.rt=r.t; } });
 const rs=rsl.length?{m:onda?'onda':'fuoco'}:null;
 /* 6. l'Infermiera (i suoi usi si consumano solo se è lei a proteggere) */
 by('Infermiera').forEach(i=>{ if(!ok(i))return; const t=X[i].t; prot[t]=i; G.nurseLast[i]=t; if(t===i)P[i].self++; });
 N.ord.filter(i=>role(i)==='Infermiera'&&!ok(i)).forEach(i=>{ G.nurseLast[i]=null; });
 /* 7. l'attacco */
 const k0=killChoice(); let k=k0, dead=-1, saved=null, swap=-1;
 /* la controfigura della Diva: se i Tesla attaccano lei (e nessuno la protegge), il colpo va su chi ha scelto */
 if(k>=0&&prot[k]==null&&role(k)==='Diva'&&ok(k)){ swap=k; k=X[k].t; if(!eff[swap])P[swap].used.ab=1; }
 if(k>=0){
  if(prot[k]!=null)saved='prot';
  else if(P[k].c==='Reduce'&&!P[k].imp&&!P[k].used.ab){ saved='red'; P[k].used.ab=1; }
  else { dead=k; P[k].alive=false; P[k].out={how:'notte',day:G.day}; }
 }
 /* il Profeta segna un convertito */
 if(N.cv!=null)P[N.cv].conv=true;
 /* la prima riga, sul giornale, è l'unica con un nome: quello di chi è morto */
 rep.push(dead>=0?TX.morto(nm(dead)):k>=0?TX.vivi:TX.pace);
 /* il riepilogo: mai nomi, solo cosa è successo. Chi ha agito si riconosce, gli altri devono indovinare */
 if(dark)rep.push(TX.buio);
 else {
  if(swap>=0)rep.push(TX.contro);
  if(saved==='prot')rep.push(TX.prot);
  if(saved==='red')rep.push(TX.red);
  if(thefts.length)rep.push(TX.furto);
  if(Object.keys(eff).some(i=>ok(+i)))rep.push(TX.rubata);
  if(nBlock)rep.push(nBlock>1?TX.blocchi:TX.blocco);
 }
 if(onda)rep.push(TX.onda);
 if(G.rt!=null)rep.push(TX.fuoco);
 /* indagini (dopo l'attacco: chi muore stanotte viene comunque esaminato) */
 const look=(t,truth)=>{ let r=truth||!!fake[t]; if(inv[t]!=null)r=!r; return r; };
 by('Professore').forEach(i=>{ if(!ok(i))return; const t=X[i].t; rep.push(TX.prof(look(t,P[t].imp))); });
 by('Detective').forEach(i=>{ if(!ok(i))return; const t=X[i].t; const acted=!!(N.ab[t]||(P[t].imp&&(N.kv[t]!=null||rsv[t]))||(P[t].cor==='profeta'&&N.cv!=null)); rep.push(TX.det(look(t,acted))); });
 by('Cronista').forEach(i=>{ if(!ok(i))return; const t=X[i].t; const v=new Set();
  N.ord.forEach(x=>{ if(x===i||x===t)return; if((N.ab[x]&&N.ab[x].t===t)||(X[x]&&X[x].t===t))v.add(x); if(P[x].imp&&N.kv[x]===t)v.add(x); if(sp&&sp.by===x&&sp.t===t)v.add(x); if(rsv[x]&&rsv[x].t===t)v.add(x); if(P[x].cor==='profeta'&&N.cv===t)v.add(x); });
  rep.push(dark?TX.cronBuio:TX.cron(v.size)); });
 by('Jazzista').forEach(i=>{ if(!ok(i))return; rep.push(TX.jazz(impAlive().length)); });
 if(dead>=0)motAdd(RIS.death); /* ogni morto è una coscienza in più per il Motore */
 /* la Benedizione del Reverendo abbassa la Risonanza */
 const blessed=[];
 by('Reverendo').forEach(i=>{ if(!ok(i))return; const t=X[i].t; if(!P[t].alive)return; if(P[t].imp)P[t].fris=Math.max(0,(P[t].fris==null?RIS.start:P[t].fris)-RIS.bless); else P[t].ris=Math.max(0,(P[t].ris||0)-RIS.bless); blessed.push(t); });
 if(blessed.length&&!dark)rep.push(TX.bless);
 /* l'Ipnotista */
 const hyps=[];
 by('Ipnotista').forEach(i=>{ if(!ok(i))return; const t=X[i].t; if(!P[t].alive)return; P[t].hyp=true; hyps.push(t); });
 if(hyps.length&&!dark)rep.push(TX.ipn);
 /* il Ricattatore: il giorno dopo il bersaglio non vota */
 G.blk=null;
 by('Ricattatore').forEach(i=>{ if(!ok(i))return; const t=X[i].t; if(P[t].alive)G.blk={t:t,day:G.day}; });
 if(G.blk)rep.push(TX.ricatto);
 G.safe=null;
 /* il Mediatore: il giorno dopo il bersaglio non può essere eliminato */
 by('Mediatore').forEach(i=>{ if(!ok(i))return; const t=X[i].t; if(P[t].alive)G.safe={t:t,day:G.day,by:i}; });
 if(G.safe)rep.push(TX.salvo);
 /* il Fotografo legge la Risonanza, a fine notte: quella di un impostore è truccata */
 by('Fotografo').forEach(i=>{ if(!ok(i))return; const t=X[i].t; const r=P[t].imp?(P[t].fris==null?RIS.start:P[t].fris):(P[t].ris||0);
  rep.push(TX.foto(r)); });
 /* il falso indizio di un Eco si mescola alle righe vere */
 if(Object.keys(eco).some(e=>eco[e].k==='falso')){ const f=ecoFake(); const at=1+Math.floor(Math.random()*rep.length); rep.splice(Math.max(1,at),0,f); }
 /* le abilità «una volta per partita» si consumano se hanno funzionato (quelle rubate non consumano nulla) */
 /* se il bersaglio di un potere «del giorno dopo» è morto nella notte, il potere non va sprecato */
 N.ord.forEach(i=>{ if(!ok(i)||eff[i])return; const C=CHARS[P[i].c]; if(['Mediatore','Ricattatore'].indexOf(P[i].c)>=0&&!P[X[i].t].alive)return;
  if(C.once)P[i].used.ab=1; if(C.uses)P[i].n=(P[i].n||0)+1; });
 /* a 100 Tesla prende il corpo: il giocatore diventa un impostore */
 const tras=alive().filter(x=>!P[x].imp&&(P[x].ris||0)>=RIS.max);
 const trasCor={}; tras.forEach(x=>{ trasCor[x]=P[x].cor; toTesla(x); });
 if(tras.length)rep.push(tras.length>1?TX.trasP:TX.tras);
 risAvg();
 G.last={pub:rep,dead:dead};
 histNight({blocked,k,swap,dead,saved,rsv,RV,tras,trasCor,eff,X,thefts,eco});
 G.log.push({day:G.day,dead:dead,saved:saved,sp:sp?sp.k:null,rs:rs?rs.m:null,tras:tras.length});
 G.night=null;
 return G.last;
}
const impOf=()=>G.pl.map((p,i)=>i).filter(i=>G.pl[i].imp&&G.pl[i].alive);

/* ---- il voto ---- */
/* chi è sotto ricatto oggi non vota (ma può essere votato) */
const blkToday=()=>G.blk&&G.blk.day===G.day&&G.pl[G.blk.t]&&G.pl[G.blk.t].alive?G.blk.t:-1;
function voteStart(cands){
 const b=blkToday();
 G.vt={cands:cands||null,ord:alive().filter(x=>x!==b),k:0,v:{},blk:b};
}
const voteOpts=i=>alive().filter(t=>t!==i&&(!G.vt.cands||G.vt.cands.indexOf(t)>=0));
/* chi oggi non può essere eliminato (Mediatore) */
const safeToday=()=>G.safe&&G.safe.day===G.day&&G.pl[G.safe.t]&&G.pl[G.safe.t].alive?G.safe.t:-1;
function voteCast(i,t){
 const V=G.vt; if(V.ord.indexOf(i)<0||V.v[i]!==undefined)return false; t=+t; if(t!==-1&&voteOpts(i).indexOf(t)<0)return false;
 V.v[i]=t; return true;
}
/* conteggio: chi ha più voti esce; «nessuno» con altrettanti voti vince; pari tra due o più giocatori = duello */
function voteTally(){
 const V=G.vt, c={};
 Object.keys(V.v).forEach(i=>{ const t=V.v[i]; c[t]=(c[t]||0)+1; });
 const ppl=Object.keys(c).map(Number).filter(t=>t>=0);
 const top=ppl.length?Math.max(...ppl.map(t=>c[t])):0, none=c[-1]||0;
 const res={c:c,out:-1,tie:null};
 if(!top||none>=top){ res.kind='none'; return res; }
 const lead=ppl.filter(t=>c[t]===top);
 if(lead.length>1){ if(!V.cands){ res.kind='tie'; res.tie=lead; } else res.kind='tie2'; return res; }
 res.kind='out'; res.out=lead[0];
 return res;
}
function voteApply(res){
 /* il salvacondotto del Mediatore: oggi questo giocatore non può uscire */
 if(res.kind==='out'&&safeToday()===res.out){ res.kind='saved'; res.saved=res.out; res.out=-1; res.medBy=G.safe.by; }
 histVote(res,G.vt);
 if(res.kind==='out'){ const p=G.pl[res.out]; p.alive=false; p.out={how:res.duel?'duello':'voto',day:G.day}; motAdd(RIS.death); res.vas=vasJump(res.out); risAvg(); if(p.cor==='fumatore')G.winner='fum'; }
 G.vres=res;
}

/* chi ha vinto davvero, Corrotto compreso */
/* il Profeta vince se i suoi convertiti vivi sono più della metà degli altri vivi */
const profOk=i=>{ const o=G.pl.filter((q,x)=>x!==i&&q.alive); return o.length>0&&o.filter(q=>q.conv).length*2>o.length; };
function winners(){
 const W=G.winner, out={main:W,extra:[]};
 G.pl.forEach((p,i)=>{
  if(p.cor==='devoto'&&W==='imp')out.extra.push(i);
  if(p.cor==='profeta'&&W!=='fum'&&W!=='ipn'&&p.alive&&profOk(i))out.extra.push(i);
 });
 /* i Gemelli vivi entrambi alla fine vincono insieme, qualunque squadra vinca */
 const tw=G.pl.map((p,i)=>i).filter(i=>G.pl[i].c==='Gemelli');
 if(W&&tw.length===2&&tw.every(i=>G.pl[i].alive))out.twins=tw;
 return out;
}

/* chi ha vinto, giocatore per giocatore: '' = ha perso, altrimenti il motivo */
function winList(){
 const W=G.winner, w=winners(), R=G.pl.map(()=>'');
 G.pl.forEach((p,i)=>{ if(p.out&&p.out.how==='abbandono')return;
  if(W==='inn'&&!p.imp&&!p.cor&&!CHARS[p.c].solo)R[i]='inn';
  if(W==='imp'&&p.imp)R[i]='imp';
  if(W==='fum'&&p.cor==='fumatore')R[i]='fum';
  if(W==='ipn'&&p.c==='Ipnotista'&&!p.imp)R[i]='ipn'; });
 w.extra.forEach(i=>{ if(!R[i])R[i]=G.pl[i].cor; }); (w.twins||[]).forEach(i=>{ if(!R[i])R[i]='gem'; });
 return R;
}
/* tutto quello che serve alle schermate finali, uguale sul telefono unico e online */
function endInfo(){
 const W=winners(), L=winList(), N=x=>G.pl[x].name;
 return {winner:G.winner,ris:G.ris||0,wk:!!G.wkDone,extra:W.extra.map(x=>({name:N(x),cor:G.pl[x].cor})),twins:W.twins?W.twins.map(N):null,
  pl:G.pl.map((p,i)=>({name:p.name,c:p.c,imp:p.imp,cor:p.cor,conv:p.conv,alive:p.alive,out:p.out,won:L[i]})),
  hist:G.hist,voices:(G.voices||[]).map(x=>({t:x.t,day:x.day,name:N(x.i)})),
  fum:G.winner==='fum'?(G.pl.find(p=>p.cor==='fumatore')||{}).name:null,ipn:(G.pl.find(p=>p.c==='Ipnotista')||{}).name||null};
}

/* ---- la cronologia: chi ha fatto cosa, svelata solo a fine partita ---- */
const whoG=i=>nm(i)+' ('+G.pl[i].c+(G.pl[i].imp?', Tesla':G.pl[i].cor?', '+CORR[G.pl[i].cor].n.replace(/^Il /,'').toLowerCase():'')+')';
const who=whoG;
function histDay(){ let h=G.hist.find(x=>x.day===G.day); if(!h){ h={day:G.day,n:[],d:[]}; G.hist.push(h); } return h; }
function histNight(o){
 /* chi è diventato Tesla all'alba, durante la notte era ancora se stesso */
 const was=o.tras||[], who=i=>was.indexOf(i)<0?whoG(i):nm(i)+' ('+G.pl[i].c+(o.trasCor[i]?', '+CORR[o.trasCor[i]].n.replace(/^Il /,'').toLowerCase():'')+')';
 const N=G.night, P=G.pl, H=histDay().n, bl=i=>o.blocked[i]?' — ma è stato bloccato':'';
 N.ord.forEach(i=>{
  const p=P[i], a=N.ab[i];
  if(p.imp&&N.kv[i]!=null)H.push(`${who(i)} ha votato di uccidere ${nm(N.kv[i])}.`);
  if(p.imp&&o.rsv&&o.rsv[i])H.push(`${who(i)} ha usato la Risonanza: ${o.rsv[i].m==='onda'?'Onda su tutti (+'+o.RV.onda+')':'Fuoco su '+nm(o.rsv[i].t)+' (+'+o.RV.fuoco+')'}.`);
  if(N.sp&&N.sp.by===i)H.push(`${who(i)} ha usato ${TACT[N.sp.k].n}${N.sp.t!=null?' su '+nm(N.sp.t):''}.`);
  if(p.cor==='profeta'&&N.cv!=null)H.push(`${who(i)} ha convertito ${nm(N.cv)}.`);
  if(!a)return;
  const verb=(c,t)=>{ const T=t!=null&&t>=0?nm(t):''; return {Professore:`ha esaminato ${T}`,Fuochista:`ha bloccato l'abilità di ${T}`,Dirigente:`ha falsificato i documenti di ${T}`,Cronista:`ha fatto sorvegliare ${T}`,Detective:`ha pedinato ${T}`,Infermiera:`ha protetto ${T}`,Reverendo:`ha benedetto ${T}`,Jazzista:`ha ascoltato le Voci`,Ipnotista:`ha ipnotizzato ${T}`,Fotografo:`ha fotografato ${T}`,Ricattatore:`ha ricattato ${T}`,Diva:`ha scelto ${T} come controfigura`,Mediatore:`ha dato un salvacondotto a ${T}`}[c]||'ha usato la sua abilità'; };
  if(o.eff&&o.eff[i]){ H.push(`${who(i)} ha usato l'abilità rubata (${CHARS[o.eff[i]].ab}): ${verb(o.eff[i],a.t)}${bl(i)}.`); return; }
  if(p.c==='Ladro'){ const th=(o.thefts||[]).find(x=>x.by===i); H.push(`${who(i)} ha derubato ${nm(a.t)}${th?(th.ok?' e si è preso «'+CHARS[P[a.t].c].ab+'»':', ma nelle sue tasche non c\'era niente da usare'):''}${bl(i)}.`); return; }
  H.push(`${who(i)} ${verb(p.c,a.t)}${bl(i)}.`);
 });
 Object.keys(o.eco||{}).forEach(e=>{ const c=o.eco[e], F=`👻 ${nm(+e)}, da fantasma, `, z=c.t!=null&&G.pl[c.t].imp&&was.indexOf(c.t)<0;
  if(c.k==='nebbia'||c.k==='calma')H.push(F+(c.k==='nebbia'?'ha annebbiato ':'ha calmato ')+nm(c.t)+(z?' (nessun effetto: era un Tesla)':` (${c.k==='nebbia'?'+':'−'}${ECO.ris} di Risonanza)`)+'.'); if(c.k==='falso')H.push(F+'ha infilato un falso indizio nel giornale.'); });
 (G.tele||[]).filter(m=>m.day===G.day).forEach(m=>H.push(`${who(m.from)} ha mandato un messaggio al gemello: «${m.t}».`));
 (o.tras||[]).forEach(x=>H.push(`⟁ ${nm(x)} ha raggiunto 100 di Risonanza: Tesla ha preso il suo corpo.`));
 if(o.swap>=0)H.push(`🎭 I Tesla hanno attaccato ${nm(o.swap)}, ma al suo posto c'era ${nm(o.k)}.`);
 if(o.k>=0)H.push(o.dead>=0?`☠ ${nm(o.dead)} è stato ucciso.`:`${nm(o.k)} è stato attaccato ma si è salvato (${o.saved==='prot'?'protetto':o.saved==='sab'?'sabotaggio':'istinto'}).`);
}
function histVote(res,V){
 const H=histDay().d;
 /* dopo un duello i voti sono già stati scritti con il pareggio */
 if(!res.duel&&res.kind!=='left'){
  if(V&&V.blk>=0&&!V.cands)H.push(`${who(V.blk)} era sotto ricatto e non ha votato.`);
  if(V&&V.v&&Object.keys(V.v).length)Object.keys(V.v).forEach(i=>{ const t=V.v[i]; H.push(`${who(+i)} ha votato ${t<0?'nessuno':nm(t)}.`); });
  else if(V&&V.voice||G.vote==='a voce')H.push('Voto a voce.');
 }
 H.push(res.kind==='out'?(res.duel?`⚔ ${nm(res.out)} ha perso il duello ed è uscito.`:`⚖ ${nm(res.out)} è stato votato fuori.`):res.kind==='saved'?`⚖ ${nm(res.saved)} doveva uscire, ma aveva il salvacondotto di ${who(res.medBy)}.`:res.kind==='tie'?`Pareggio tra ${nmList(res.tie)}: si va al duello.`:res.kind==='left'?`⚔ ${nm(res.who)} ha lasciato la partita: il duello è annullato.`:'Nessuno è stato votato fuori.');
}


/* ===================== IL VASCELLO =====================
   Quando un Tesla viene eliminato (voto o duello) e un innocente vivo ha PIÙ di 75 di Risonanza,
   Tesla salta nel suo corpo: diventa un impostore. Se nessuno supera 75, il salto non riesce.
   Succede una volta sola per partita. */
const VAS={min:75};
function vasJump(x){
 const p=G.pl[x]; if(!p||!p.imp||!G.vasOn||G.vasUsed)return null;
 const C=alive().filter(i=>!G.pl[i].imp&&(G.pl[i].ris||0)>VAS.min); if(!C.length)return null;
 G.vasUsed=true;
 const mx=Math.max(...C.map(i=>G.pl[i].ris||0)), to=pick(C.filter(i=>(G.pl[i].ris||0)===mx));
 toTesla(to); G.pl[to].tv=1; /* è entrato con il Vascello, non a 100 */
 histDay().d.push(`⟁ ${nm(x)} era Tesla. Prima di spegnersi è saltato nel corpo di ${nm(to)}, che aveva ${mx} di Risonanza: ora è un Tesla.`);
 return {from:x,to:to};
}

/* ===================== IL DUELLO =====================
   Pareggio al voto: i giocatori in parità affrontano una prova di abilità.
   Chi fa il punteggio peggiore esce subito. Punteggio: più basso = meglio. */
const MG={
 stallo:{n:'Stallo alla messicana',d:'Lo schermo resta rosso. Quando compare **FUOCO!**, tocca il più in fretta possibile. Se tocchi prima del segnale, perdi.',on:1},
 scrivi:{n:'La macchina da scrivere',d:'Compare una frase: scrivila il più in fretta possibile. Maiuscole, accenti e punteggiatura non contano.',on:1},
 valvole:{n:'Le valvole',d:'Sullo schermo ci sono 12 valvole numerate: toccale in ordine, da **1** a **12**. Ogni valvola sbagliata costa un secondo in più.',on:1},
 pressione:{n:'La pressione',d:'Tieni premuto il pulsante: la lancetta sale. Lascia quando arriva a **100**. A metà strada la lancetta sparisce: dovrai contare a occhio. Superare 100 costa il doppio.',on:1},
 colore:{n:'Caccia al colore',d:'Il telefono mostrerà un colore. Alzatevi e toccate un oggetto vero di quel colore: chi arriva **ultimo** esce. Decidono gli altri giocatori.',on:0}
};
const MG_FR=['il fumo nero ricorda ogni nome','nessuno scende dal convoglio','la lanterna si spegne a mezzanotte','tesla ascolta dietro le pareti','il motore primo non dorme mai','chi tace ha qualcosa da nascondere','ogni voce lascia una traccia','la nebbia sale dalle rotaie','il vapore copre le bugie','stanotte qualcuno mentirà'];
const MG_COL=[['ROSSO','#d0342c'],['BLU','#2f6ec0'],['VERDE','#2f9a4e'],['GIALLO','#e6c229'],['BIANCO','#f2f2f2'],['NERO','#111111'],['MARRONE','#7a4a24']];
const MG_LIM={scrivi:45000,valvole:40000};
function mgData(game){
 if(game==='scrivi')return {fr:pick(MG_FR)};
 if(game==='valvole'){ const sl=shuffle(Array.from({length:20},(_,k)=>k)).slice(0,12); return {pos:sl.map(k=>[k%4,Math.floor(k/4),Math.round(Math.random()*30-15),Math.round(Math.random()*30-15)])}; }
 if(game==='pressione')return {ms:2200+Math.floor(Math.random()*1200)};
 if(game==='stallo')return {wait:1800+Math.floor(Math.random()*3500)};
 if(game==='colore'){ const c=pick(MG_COL); return {col:c[0],hex:c[1]}; }
 return {};
}
function duelStart(ids,online){
 const pool=Object.keys(MG).filter(k=>!online||MG[k].on);
 const L=ids.filter(x=>G.pl[x].alive), prev=G.duel&&G.duel.game;
 const game=pick(pool.length>1&&prev?pool.filter(k=>k!==prev):pool);
 G.duel={ids:L,game,data:mgData(game),rd:G.duel?G.duel.rd+1:1,rdy:{},sc:{},fs:{},er:{},vl:{},pg:{},st:'rules',k:0,t0:0,res:null,online:!!online};
 G.phase='duel';
}
const duelLive=()=>G.duel?G.duel.ids.filter(x=>G.pl[x].alive):[];
/* online: ognuno preme "Sono pronto"; quando ci sono tutti parte il conto alla rovescia */
function duelReady(i){ const D=G.duel; if(!D||D.st!=='rules'||D.ids.indexOf(i)<0)return false; D.rdy[i]=1; if(D.ids.every(x=>D.rdy[x])){ D.st='play'; D.t0=Date.now()+3500; } return true; }
function duelScore(i,v,extra){
 const D=G.duel; if(!D||D.res||D.ids.indexOf(i)<0||(i in D.sc))return false;
 v=Number(v); if(!isFinite(v)||v<0)v=1e9;
 D.sc[i]=Math.min(1e9,Math.round(v)); if(extra&&extra.fs)D.fs[i]=1; if(extra&&extra.err)D.er[i]=extra.err|0; if(extra&&extra.val!=null)D.vl[i]=extra.val|0;
 if(D.ids.every(x=>x in D.sc))duelResolve();
 return true;
}
/* caccia al colore: gli altri indicano chi è arrivato ultimo */
function duelJudge(x){ const D=G.duel; if(!D||D.game!=='colore'||D.ids.indexOf(x)<0)return false; D.ids.forEach(k=>{ D.sc[k]=k===x?1:0; }); duelResolve(); return true; }
function duelResolve(){
 const D=G.duel, sc=D.ids.map(x=>D.sc[x]), worst=Math.max.apply(null,sc), last=D.ids.filter(x=>D.sc[x]===worst);
 D.st='res';
 if(last.length===1){ D.res={kind:'out',out:last[0],duel:true,game:D.game,c:{}}; }
 else if(D.rd>=3)D.res={kind:'none',duel:true,smoke:true,c:{}};
 else D.again=last;
 histDay().d.push(`⚔ Duello (${MG[D.game].n}) tra ${D.ids.map(x=>nm(x)).join(', ')}: `+D.ids.map(x=>nm(x)+' '+(D.fs[x]?'partito prima':D.game==='pressione'?'lancetta a '+((D.vl[x]||0)/10).toFixed(1):D.game==='colore'?(D.sc[x]?'ultimo':'in tempo'):(D.sc[x]/1000).toFixed(2)+'s')).join(' · ')+(D.res&&D.res.kind==='out'?` → esce ${nm(D.res.out)}.`:D.res?' → nessuno esce.':' → pari, si rifà.'));
}
/* un duellante lascia la partita: se restano in due o più si continua, altrimenti il duello è annullato */
function duelLeave(i){
 const D=G.duel; if(!D||D.ids.indexOf(i)<0)return;
 const off=()=>{ D.st='res'; D.again=null; D.res={kind:'left',who:i,c:{}}; };
 if(D.st==='res'){
  if(D.again&&D.again.indexOf(i)>=0){ D.again=D.again.filter(x=>x!==i); if(D.again.length<2)off(); }
  else if(D.res&&D.res.out===i)off();
  return;
 }
 D.ids=D.ids.filter(x=>x!==i); ['rdy','sc','fs','er','vl','pg'].forEach(k=>{ delete D[k][i]; });
 if(D.ids.length<2){ off(); return; }
 if(D.st==='rules'){ if(D.ids.every(x=>D.rdy[x])){ D.st='play'; D.t0=Date.now()+3500; } }
 else if(D.ids.every(x=>x in D.sc))duelResolve();
}
/* in caso di parità per l'ultimo posto, si rifà tra loro con un'altra prova */
function duelNext(){ const D=G.duel; if(D&&D.again){ const a=D.again; duelStart(a,D.online); } }

/* ===================== IL RISVEGLIO =====================
   Se il Motore Primo (la media della Risonanza) arriva a 100, Tesla si sveglia: niente più giorno.
   Nell'Ultima Notte tutti i vivi tagliano in segreto un cavo. Ogni round un solo cavo è quello giusto.
   Ogni innocente conosce un cavo sbagliato; gli impostori sanno qual è quello giusto, ma il loro taglio
   carica sempre il Motore. Tra un round e l'altro potete allontanare qualcuno dal Motore. */
const WAKE={at:100,start:50,good:10,bad:5,sab:10,rounds:3};
const CABLES=['rosso','blu','verde'];
const wakeDue=()=>!G.winner&&!G.wk&&!G.wkDone&&(G.ris||0)>=WAKE.at;
function wakeStart(){ G.wk={r:1,charge:WAKE.start,ex:[],ch:{},log:[],k:0,show:false}; wakeRound(); G.phase='wake'; histDay().d.push('⚙ Il Motore Primo ha superato '+WAKE.at+': Tesla si è svegliato. Comincia l\'Ultima Notte.'); }
function wakeRound(){ const W=G.wk; W.cab=Math.floor(Math.random()*3); W.clue={}; alive().forEach(x=>{ W.clue[x]=G.pl[x].imp?W.cab:pick([0,1,2].filter(c=>c!==W.cab)); }); W.ch={}; W.xv={}; W.k=0; W.show=false; }
const wakeOrd=()=>G.wk?alive().filter(x=>G.wk.ex.indexOf(x)<0):[];
function wakeAct(i,c){ const W=G.wk; if(!W||W.show||wakeOrd().indexOf(i)<0||W.ch[i]!=null)return false; c=+c; if(!(c>=0&&c<=2))return false; W.ch[i]=c; return true; }
const wakeReady=()=>!!G.wk&&!G.wk.show&&wakeOrd().every(x=>G.wk.ch[x]!=null);
function wakeResolve(){
 const W=G.wk; let good=0,bad=0,sab=0;
 wakeOrd().forEach(x=>{ if(G.pl[x].imp)sab++; else if(W.ch[x]===W.cab)good++; else bad++; });
 const delta=-good*WAKE.good+bad*WAKE.bad+sab*WAKE.sab;
 W.charge=Math.max(0,Math.min(100,W.charge+delta));
 const rec={r:W.r,good:good,wrong:bad+sab,delta:delta,cab:W.cab,charge:W.charge};
 W.log.push(rec); W.show=true;
 const H=histDay().d; wakeOrd().forEach(x=>H.push(`⚙ ${who(x)} ha tagliato il cavo ${CABLES[W.ch[x]]}${G.pl[x].imp?' (sabotaggio)':W.ch[x]===W.cab?' (giusto)':' (sbagliato)'}.`));
 if(W.charge<=0)G.winner='inn';
 else if(W.charge>=100)G.winner='imp';
 else if(W.r>=WAKE.rounds)G.winner=W.charge<WAKE.start?'inn':'imp';
 if(G.winner){ G.wkDone=true; H.push(G.winner==='inn'?'⚙ Il Motore Primo si spegne.':'⚙ Il Motore Primo completa la carica.'); }
 return rec;
}
/* online: ognuno vota chi allontanare; vince il più votato, con la parità (o con «nessuno» in testa) non si allontana nessuno */
function wakeXv(i,x){ const W=G.wk; if(!W||!W.show||G.winner||wakeOrd().indexOf(i)<0)return false; x=+x; if(x!==-1&&wakeOrd().indexOf(x)<0)return false; W.xv=W.xv||{}; if(W.xv[i]!=null)return false; W.xv[i]=x; return true; }
function wakeXend(){ const W=G.wk, v=W.xv||{}, c={}; Object.keys(v).forEach(i=>{ c[v[i]]=(c[v[i]]||0)+1; });
 const P=Object.keys(c).map(Number).filter(x=>x>=0), mx=P.length?Math.max(...P.map(x=>c[x])):0, L=P.filter(x=>c[x]===mx);
 const x=mx&&L.length===1&&mx>(c[-1]||0)?L[0]:-1; W.lastEx=x; return wakeExile(x); }
/* dopo il resoconto: allontanare qualcuno dal Motore (o nessuno), poi il round dopo */
function wakeExile(x){ const W=G.wk; if(!W||!W.show||G.winner)return false; x=+x; if(x>=0){ if(wakeOrd().indexOf(x)<0)return false; W.ex.push(x); histDay().d.push(`⚙ ${nm(x)} è stato allontanato dal Motore.`); } W.r++; wakeRound(); return true; }

/* ===================== I FANTASMI =====================
   Chi muore continua ad aiutare la propria squadra, di notte. I Tesla (e il Devoto) possono annebbiare un vivo
   o infilare un falso indizio nel giornale; tutti gli altri possono calmare un vivo.
   In tutto, tra tutti i fantasmi: una nebbia, un falso indizio e una calma per notte. */
const ECO={ris:8};
const ecoOrd=()=>G.pl.map((p,i)=>i).filter(i=>!G.pl[i].alive&&!(G.pl[i].out&&G.pl[i].out.how==='abbandono'));
const ecoDone=k=>{ const N=G.night; return !!(N&&N.eco&&Object.keys(N.eco).some(e=>N.eco[e].k===k)); };
const ecoDark=i=>G.pl[i].imp||G.pl[i].cor==='devoto';
const ecoKinds=i=>(ecoDark(i)?['nebbia','falso']:['calma']).concat('nulla');
function ecoAct(i,c){
 const N=G.night; if(!N||!N.eord||N.eord.indexOf(i)<0||N.eco[i])return false;
 if(!c||ecoKinds(i).indexOf(c.k)<0)return false;
 if(c.k==='nebbia'||c.k==='calma'){ if(c.t==null||ecoDone(c.k)||alive().indexOf(+c.t)<0)return false; N.eco[i]={k:c.k,t:+c.t}; }
 else if(c.k==='falso'){ if(ecoDone('falso'))return false; N.eco[i]={k:'falso'}; }
 else N.eco[i]={k:'nulla'};
 return true;
}
const ecoInfo=i=>{ const N=G.night; return {can:!!(N&&N.eord&&N.eord.indexOf(i)>=0&&!N.eco[i]),done:!!(N&&N.eco&&N.eco[i]),dark:ecoDark(i),K:ecoKinds(i),off:['nebbia','falso','calma'].filter(ecoDone),T:alive().map(x=>({i:x,name:nm(x)})),ris:ECO.ris}; };
/* il falso indizio: identico alle righe vere */
const ecoFake=()=>pick([()=>TX.det(true),()=>TX.det(false),()=>TX.prof(true),()=>TX.prof(false),()=>TX.cron(rnd(4)),()=>TX.foto(10+rnd(80))])();
