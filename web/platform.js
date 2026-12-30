import {bridge} from './network.js';
import './renderer/core/App.js';
const db=new Promise((resolve,reject)=>{
 const req=indexedDB.open('ww-mini-games',1);
 req.onupgradeneeded=()=>req.result.createObjectStore('state');
 req.onsuccess=()=>resolve(req.result);
 req.onerror=()=>reject(req.error);
});
const memory=new Map();
async function access(key,value){
 const write=value!==undefined;
 try{
  const store=(await db).transaction('state',write?'readwrite':'readonly').objectStore('state');
  return await new Promise((resolve,reject)=>{
   const req=write?store.put(value,key):store.get(key);
   req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
  });
 }catch(e){
  console.warn('Browser storage unavailable',e);
  if(write)memory.set(key,structuredClone(value));return memory.get(key);
 }
}
const catalog=fetch('/catalog.json').then(r=>r.json());
const parts=location.pathname.split('/').filter(Boolean);
const target=parts[0],modes=parts.slice(1).map(decodeURIComponent);
let routing=true;
const api=window.api={
 ...bridge(),
 scanGames:async()=> (await catalog).filter(g=>!g.hidden),
 readSettings:id=>access('settings/'+id),writeSettings:(id,v)=>access('settings/'+id,v),
 readReRoMoProjectionCache:key=>access('cache/'+key),writeReRoMoProjectionCache:(key,v)=>access('cache/'+key,v),
 openEggoOnline:()=>location.assign('/eggo-mania/online'),
 async webReady(app){
  if(!target)return;
  const game=(await catalog).find(g=>g._id===target);
  if(!game)return;
  document.title=game.name+' · WW Mini Games';
  document.activeElement?.blur();
  await app.launchGame(game);
  if(!app.currentGame)return;
  if(target==='eggo-mania'&&modes[0]==='online'){
   const {online}=await import('./eggo-online.js');online(app);return;
  }
  for(const mode of modes){
   const card=await findMode(mode);
   if(!card)break;
   card.click();
  }
  routing=false;
 },
 webMenu(){if(location.pathname!=='/')location.assign('/')},
 webGallery(second){
  if(routing)return;
  const path='/'+target+(second?'/'+window.app.currentGame.settings.ruleMode:'');
  if(location.pathname!==path)history.replaceState(null,'',path);
 },
 webMode(key,second){
  if(routing)return;
  const prefix=second?'/'+window.app.currentGame.settings.ruleMode:'';
  const path='/'+target+prefix+'/'+encodeURIComponent(key);
  if(location.pathname!==path)history.pushState(null,'',path);
 }
};
function findMode(mode){
 const find=()=>[...document.querySelectorAll('[data-mode]')].find(el=>el.dataset.mode===mode);
 if(find())return find();
 return new Promise(resolve=>{
  function finish(){observer.disconnect();clearTimeout(timer);resolve(find())}
  const observer=new MutationObserver(()=>{if(find())finish()});
  const timer=setTimeout(finish,5000);
  observer.observe(document.body,{childList:true,subtree:true});
 });
}
for(const name of ['Records','GlobalSettings','Keybindings']){
 api['read'+name]=async()=>await access(name)??{};
 api['write'+name]=value=>access(name,value);
}
addEventListener('popstate',()=>location.reload());
addEventListener('pointerdown',()=>window.app?.audio.warmUp?.(),{once:true});
addEventListener('keydown',()=>window.app?.audio.warmUp?.(),{once:true});
addEventListener('keydown',e=>{if(e.key==='F11'&&!document.fullscreenElement){e.preventDefault();document.documentElement.requestFullscreen().catch(()=>{})}});
