import {RoomClient} from './room-client.js';
import {CHARACTER_ART} from './renderer/games/eggo-mania/assets/characters.js';
import {HumanMatch} from './renderer/games/eggo-mania/human-match.js';
import {waitForPixelAssets} from './renderer/games/eggo-mania/pixel-renderer.js';

export async function online(app){
 const game=app.currentGame;
 game.onlineButton?.remove();
 app._isPaused=true;
 const lobby=document.createElement('dialog'),result=document.createElement('output');
 lobby.style.cssText='margin:auto;padding:20px;max-width:min(95vw,460px);border:0;border-radius:12px;color:#351709;background:#fff8ed';
 lobby.innerHTML='<h2>Eggo Mania · Two players</h2><p></p><input readonly aria-label="Invitation" style="width:100%" hidden><button id="copy" hidden>Copy invitation</button><label>Character <select></select></label> <button id="ready">Ready</button> <a href="/">Leave</a>';
 result.style.cssText='position:fixed;top:8px;left:50%;transform:translateX(-50%);color:white;background:#211816cc;padding:5px 12px;z-index:800';
 document.body.append(lobby,result);
 const el=s=>lobby.querySelector(s),select=el('select'),status=el('p');
 for(const [id,c] of Object.entries(CHARACTER_ART))select.add(new Option(c.label,id));
 lobby.oncancel=()=>location.assign('/');
 lobby.showModal();status.textContent='Connecting…';
 const q=new URLSearchParams(location.hash.slice(1));
 try{
  await waitForPixelAssets();
  const client=await (q.has('room')?RoomClient.join(q.get('room'),q.get('key')):RoomClient.create());
  addEventListener('pagehide',()=>client.close());
  if(!client.side){
   el('input').hidden=el('#copy').hidden=false;
   el('input').value=client.invitation();
   el('#copy').onclick=async()=>{try{await navigator.clipboard.writeText(client.invitation());el('#copy').textContent='Copied'}catch{el('input').select()}};
  }
  el('#ready').onclick=()=>{client.ready(select.value);select.disabled=el('#ready').disabled=true};
  let match;
  client.onMessage(m=>{
   if(m.type==='closed'){status.textContent=result.textContent=m.message;if(match)match.error=m.message;return}
   if(m.type!=='room')return;
   status.textContent=m.joined?'Choose a character and select Ready.':'Send the invitation to your opponent.';
   if(!match&&m.characters.every(c=>Object.hasOwn(CHARACTER_ART,c))){
    match=new HumanMatch(game,client,app.input,info=>{
     result.textContent=info.error||('Round '+info.round+' · '+info.scores.join(' : ')+' · '+(info.side?'Right':'Left')+(info.done?' · Match over':''));
    });
    game.webMatch=match;
    match.start(m.seed,m.characters);lobby.close();app._isPaused=false;
   }
  });client.start();
 }catch(e){status.textContent=e.message}
}
