import Game from './solo.js';
import {settings,setup,clean,remember,nextPlace,tr,placeName,localizeSolo} from './options.js';
import {map,key,hint,setupKeys} from './keys.js';
setup();
let rules,impact=0,lastImpact=0;
import {BumperView} from '../../renderer/games/cliff-bumpers/view.js';
import {AudioManager} from '../../renderer/core/AudioManager.js';
import {RoomClient} from '../room-client.js';
import {Duel,match,drive} from './duel.js';
const $=s=>document.querySelector(s), canvas=$('canvas'),info=$('#info'),center=$('#center'),hud=$('#hud');
const audio=new AudioManager(),keys=new Set(),pressed=new Set(),params=new URLSearchParams(location.hash.slice(1));
let duel=new Duel(),view=new BumperView(canvas,duel.arena,settings.graphics==='potato'?'potato':'light'),solo,room,mode='',side=0,last=0;
let sent=0,received=0,lastPeer=0,seq=0,remote={t:0,s:0,b:false,l:0},lift=[0,0],target,started=false;
const bindings={};
function updateKeys(){
 for(const [a,codes] of Object.entries(map))bindings['bump_'+a]=(a==='lift'?codes.slice(0,1):codes).map(code=>({type:'keyboard',code}));
 if(!params.has('room'))info.textContent=hint();
}
updateKeys();setupKeys(updateKeys);
const input={_bindings:bindings,isActionDown:a=>bindings[a].some(b=>keys.has(b.code)),isActionJustDown:a=>bindings[a].some(b=>pressed.has(b.code))};
function down(code){
 if(!keys.has(code)){pressed.add(code);if(code===map.lift[0])lift[0]++;if(code===map.lift[1])lift[1]++}
 keys.add(code);
}
addEventListener('keydown',e=>{
 if(e.code==='Escape'&&(mode||room))return menu();
 if(!mode)return;
 if(Object.values(map).some(codes=>codes.includes(e.code)))e.preventDefault();
 down(e.code);
});
addEventListener('keyup',e=>keys.delete(e.code));
addEventListener('blur',()=>keys.clear());
for(const el of document.querySelectorAll('[data-key]')){
 const touch=()=>map[({KeyA:'left',KeyD:'right',KeyW:'forward',KeyS:'back',ShiftLeft:'turbo',Space:'lift'})[el.dataset.key]][0];
 el.onpointerdown=e=>{el.setPointerCapture(e.pointerId);down(touch())};
 el.onlostpointercapture=()=>keys.delete(touch());
}
function read(i){
 const on=a=>Number(mode==='local'?keys.has(map[a][i]):map[a].some(code=>keys.has(code)));
 return {t:on('forward')-on('back'),s:on('right')-on('left'),b:!!on('turbo'),l:lift[i]};
}
function menu(){history.replaceState(null,'',location.pathname);location.reload()}
$('#back').onclick=menu;
addEventListener('pagehide',()=>room?.close());
function start(type){
 mode=type;$('#menu').hidden=true;$('#back').hidden=false;$('#touch').hidden=type==='local';
 document.activeElement?.blur();last=lastPeer=performance.now();
 view.dispose();const fresh=document.createElement('canvas');canvas.replaceWith(fresh);
 if(type==='solo'){
  solo=Object.assign(new Game(),{canvas:fresh,audio,input,settings:{...settings,scenery:nextPlace(settings)},onArena:remember,submitScore:({score})=>localStorage.cbBest=Math.max(Number(localStorage.cbBest)||0,score)});
  solo.init();localizeSolo(solo,key);solo.best=Number(localStorage.cbBest)||0;solo.phase='playing';view=solo.view;return;
 }
 duel=new Duel(rules||{...settings,scenery:nextPlace(settings)});
 view=new BumperView(fresh,duel.arena,settings.graphics);
 enterArena();
 view.above=type==='local'||settings.camera==='above';view.look=null;
 $('#hint').textContent=type==='local'?hint(true):(side?tr('Rdeči','Red'):tr('Beli','White'))+' · '+hint();
}
function enterArena(){
 remember(duel.arena.place);
 if(side)Object.defineProperty(duel.arena,'player',{get(){return this.cars[1]}});
}
$('#local').onclick=()=>start('local');$('#solo').onclick=()=>start('solo');
function receive(m){
 if(m.type==='closed'){center.textContent=tr('Dvoboj je končan','Match ended');mode='closed';$('#menu').hidden=true;return}
 if(m.type==='rules'&&side&&!mode){try{rules=clean(m.options)}catch{info.textContent=tr('Neveljavne nastavitve','Invalid settings')}return}
 if(m.type==='room'&&rules&&m.characters.every(Boolean)&&!mode)start('online');
 if(m.type!=='input'||!Number.isSafeInteger(m.seq)||m.seq<=received)return;
 received=m.seq;lastPeer=performance.now();
 if(!side){
  if(![0,1,-1].includes(m.t)||![0,1,-1].includes(m.s)||!Number.isSafeInteger(m.l))return;
  remote={t:m.t,s:m.s,l:m.l,b:!!m.b};started=true;
 }else if(m.cars?.length===2&&m.score?.length===2){
  started=true;
  if(!mode||!Number.isSafeInteger(m.round)||m.round<duel.round)return;
  if(m.round!==duel.round){duel.reset(m.round);enterArena();view.reset(duel.arena);target=null}
  const a=duel.arena;
  if(a.guards&&m.guards){a.guards.list=m.guards;a.middle=m.middle}
  if(a.giant&&m.giant)for(const k of Object.keys(a.giant))if(typeof m.giant[k]==='number'||typeof m.giant[k]==='string')a.giant[k]=m.giant[k];
  for(const k of ['score','round','result','finished','delay'])duel[k]=m[k];
  a.now=m.now;
  if(Number.isFinite(m.impact)&&m.impact>2&&lastPeer-lastImpact>65){lastImpact=lastPeer;audio.playCrash(settings.sfxVolume*2*Math.min(.35,m.impact/30),.5)}
  m.cars.forEach((c,i)=>{
   const car=a.cars[i],{x,z,a:angle,y}=car;
   for(const k of Object.keys(car))if(Object.hasOwn(c,k))car[k]=c[k];
   car.edge=c.edge;car.sunk=c.sunk;
   if(target&&c.state==='drive')Object.assign(car,{x,z,a:angle,y});
  });
  target=m.cars;
 }
}
async function connect(join){
 $('#keyOpen').hidden=$('#options').hidden=$('#flags').hidden=$('#actions').hidden=$('#join').hidden=true;$('#back').hidden=false;info.textContent=tr('Povezujem …','Connecting …');
 try{
  room=join?await RoomClient.join(params.get('room'),params.get('key')):await RoomClient.create();
  side=room.side;await room.ready(side?'red':'white');
  if(!join){
   rules={...settings,scenery:nextPlace(settings)};
   room.send({type:'rules',options:rules});
   $('#invite').hidden=false;$('input').value=room.invitation();
   info.textContent=tr('Pošlji povezavo soigralcu. Čakam na pridružitev …','Send the link to your opponent. Waiting for them to join …');
  }
  room.onMessage(receive);room.start();
 }catch(e){info.textContent=e.status===409?tr('Soba je že zasedena.','Room is full.'):e.status===404?tr('Povabilo je poteklo.','Invitation expired.'):tr('Povezava ni uspela.','Connection failed.')}
}
$('#online').onclick=()=>connect(false);$('#join').onclick=()=>connect(true);
$('#copy').onclick=async()=>{try{await navigator.clipboard.writeText($('input').value);$('#copy').textContent=tr('Kopirano','Copied')}catch{$('input').select();info.textContent=tr('Pritisni Ctrl+C za kopiranje.','Press Ctrl+C to copy.')}};
function play(dt,time){
 const mine=read(0),online=mode==='online';
 if(online&&time-lastPeer>match.timeout*1000){center.textContent=tr('Čakam na soigralca …','Waiting for opponent …');if(time-lastPeer>60000){room.close();mode='closed';center.textContent=tr('Povezava prekinjena','Disconnected')} }
 else if(!online||started){
  if(!side){
   const before=duel.round;
   duel.step(dt,[mine,online?remote:read(1)]);
   if(before!==duel.round){enterArena();view.reset(duel.arena)}
   for(const h of duel.arena.hits){view.hit(h);if(h.power>2){impact=Math.max(impact,h.power);audio.playCrash(settings.sfxVolume*2*Math.min(0.35,h.power/30),0.5)}}
  }else if(target){
   const f=1-Math.exp(-dt*24);
   duel.arena.cars.forEach((c,i)=>{for(const k of ['x','z','y','a'])c[k]+=(target[i][k]-c[k])*f});
  }
  const result=duel.result==='draw'?tr('Neodločeno','Draw'):(duel.result==='red'?tr('Rdeči','Red'):tr('Beli','White'))+(duel.finished?tr(' je zmagal!',' wins!'):' +1');
  center.textContent=duel.result?result:duel.delay>0?placeName(duel.arena.place)+' · '+Math.ceil(duel.delay):'';
 }else center.textContent=tr('Povezujem …','Connecting …');
 if(online&&time-sent>=match.sendMs){
  if(side||started)room.send({type:'input',seq:++seq,...(side?mine:{...duel.snapshot(),impact})});
  impact=0;sent=time;
 }
 if(pressed.has(map.camera[0])&&online){view.above=!view.above;view.look=null}
 const air=duel.arena.cars.map(c=>Math.round(c.air*100)+'%');
 hud.textContent=tr('Beli ','White ')+air[0]+'　 '+duel.score.join(' : ')+'　 '+air[1]+tr(' Rdeči',' Red');
 if(duel.finished)$('#hint').textContent=tr('Konec dvoboja · Meni za novo igro','Match over · Open the menu to play again');
}
function frame(time){
 const dt=Math.max(0,Math.min(match.dtMax,(time-last)/1000));last=time;
 if(solo){solo.update(dt);solo.render()}
 else{
  if(mode==='online'||mode==='local')play(dt,time);
  view.update(duel.arena,dt);view.render();
 }
 pressed.clear();requestAnimationFrame(frame);
}
addEventListener('resize',()=>view.resize(innerWidth,innerHeight));
addEventListener('pointerdown',()=>audio._ensureCtx().resume(),{once:true});
view.update(duel.arena,0);view.render();
if(params.has('room')&&params.has('key')){$('#join').hidden=false;$('#join').after($('#options'),$('#keyOpen'));$('#options').style.marginTop='8px';$('#back').hidden=false;info.textContent=tr('Voziš rdeči avtomobil. Prvi do treh zmag dobi dvoboj.','You drive the red car. First to three wins.')}
else{$('#actions').hidden=false;info.textContent=hint()}
requestAnimationFrame(frame);
