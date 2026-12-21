'use strict';
/* Salvataggio delle stanze su disco (JSON, scrittura atomica). Il file resta sul server: i client non lo vedono mai.
   Così un riavvio del server non fa perdere le partite in corso. */
const fs=require('fs'), path=require('path');
const DIR=process.env.DATA_DIR||path.join(__dirname,'data');
const FILE=path.join(DIR,'rooms.json');
let tm=null;
function load(rooms){
 try{
  const a=JSON.parse(fs.readFileSync(FILE,'utf8'));
  a.forEach(r=>{ r.players.forEach(p=>{ p.conn=false; p.sid=null; }); rooms.set(r.code,r); });
  return a.length;
 }catch(e){ return 0; }
}
function saveSoon(rooms){
 clearTimeout(tm);
 tm=setTimeout(()=>saveNow(rooms),400);
}
function saveNow(rooms){
 try{
  fs.mkdirSync(DIR,{recursive:true});
  const a=[...rooms.values()].filter(r=>!r.closed);
  const tmp=FILE+'.tmp';
  fs.writeFileSync(tmp,JSON.stringify(a));
  fs.renameSync(tmp,FILE);
 }catch(e){ console.error('salvataggio non riuscito:',e.message); }
}
module.exports={load,saveSoon,saveNow,FILE};
