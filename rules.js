'use strict';
/* Le regole del gioco sono le stesse del file del client (logic.js): il server le carica una volta sola
   e le usa per ogni stanza, scambiando lo stato della partita prima di ogni chiamata. */
const fs=require('fs'), path=require('path'), vm=require('vm');
const SRC=fs.readFileSync(path.join(__dirname,'logic.js'),'utf8');
const ctx={console,Math,JSON,Object,Array,String,Number,Error,Set,Map};
vm.createContext(ctx);
vm.runInContext(SRC+`
function __set(x){ G=x; }
function __get(){ return G; }
Object.assign(this,{CHARS,TACT,CORR,CHAR_ORDER,STEALABLE,RIS,RMODE,rVal,abInfo,endInfo,maxImp,alive,impAlive,innAlive,impOf,killTargets,spTargets,convTargets,risTargets,risAvg,voteOpts,MG,duelStart,duelLive,duelReady,duelScore,duelJudge,duelResolve,duelNext,WAKE,CABLES,wakeDue,wakeStart,wakeOrd,wakeAct,wakeReady,wakeResolve,wakeExile,wakeXv,wakeXend,VAS,histDay,duelLeave,nightAuto,safeToday,ECO,ecoAct,ecoInfo});
`,ctx,{filename:'logic.js'});
/* esegue fn con lo stato g di una stanza: il codice è sincrono, quindi una stanza alla volta */
function withG(g,fn){ ctx.__set(g); try{ return fn(ctx); } finally{ ctx.__set(null); } }
module.exports={R:ctx,withG};
