import Game from './solo.js';
import {validateBumpers} from '../../renderer/games/cliff-bumpers/rules.js';
import {PLACES} from '../../renderer/games/cliff-bumpers/places.js';
export const en=localStorage.cbLanguage==='en';
export const tr=(sl,english)=>en?english:sl;
const names=['Vulkanski stadion','Nebotičnik','Podvodni stadion','Puščavska piramida','Podzemno mesto','Reka v džungli','Piratska ladja','Antarktika','Vesoljska postaja','Božična tovarna'];
export const placeName=p=>tr(names[PLACES.indexOf(p)],p.name);
const schema=Game.getSettingsSchema(),defaults=Object.fromEntries(schema.map(f=>[f.key,f.default]));
const labels={radius:'Polmer arene (m)',carLength:'Dolžina avta (m)',carWidth:'Širina avta (m)',cars:'Število avtov s tabo',skill:'Začetna spretnost',skillStep:'Prirastek na stopnjo',friction:'Trenje pnevmatik',thrust:'Potisk turba (m/s²)',tank:'Zaloga turba (s)',refill:'Čas polnjenja (s)',height:'Višina leta (m)',topSpeed:'Največja hitrost (m/s)',bounce:'Odbojnost',graphics:'Grafika',camera:'Kamera',sfxVolume:'Glasnost učinkov'};
export function clean(raw){
 const s={};
 for(const f of schema){
  const v=raw[f.key]??f.default;
  if(f.type==='select'?!f.options.some(o=>o.value===v):f.type==='toggle'?typeof v!=='boolean':!Number.isFinite(v)||v<f.min||v>f.max)throw Error(f.key);
  s[f.key]=v;
 }
 validateBumpers(s);return s;
}
export let settings={...defaults};
try{
 const saved=JSON.parse(localStorage.cbOptions);
 if(saved.graphics===undefined){
  saved.graphics=saved.better?'high':'light';
  if(saved.radius===14)saved.radius=defaults.radius;
 }
 settings=clean(saved);
}catch{}
export function nextPlace(s){
 const i=PLACES.findIndex(p=>p.key===localStorage.cbLast);
 return PLACES[i<0?Math.max(0,PLACES.findIndex(p=>p.key===s.scenery)):(i+1)%PLACES.length].key;
}
export function remember(p){localStorage.cbLast=p.key}
export function setup(){
 const $=s=>document.querySelector(s),dialog=$('dialog'),form=$('form');
 document.documentElement.lang=en?'en':'sl';
 for(const id of ['sl','en']){
  const b=$('#'+id);b.setAttribute('aria-pressed',String(document.documentElement.lang===id));
  b.onclick=()=>{localStorage.cbLanguage=id;location.reload()};
 }
 for(const el of document.querySelectorAll('[data-en]'))if(en)el.textContent=el.dataset.en;
 $('input[readonly]').ariaLabel=tr('Povezava do dvoboja','Match link');
 const groups=[
 [tr('Arena in pogled','Arena and view'),'scenery','camera','radius','graphics','sfxVolume'],
 [tr('Avtomobil','Car'),'carLength','carWidth','topSpeed','friction','bounce'],
 [tr('Turbo in let','Turbo and flight'),'thrust','tank','refill','height'],
 [tr('En igralec','Single player'),'cars','skill','skillStep']];
 for(const [title,...fields] of groups){
  const box=document.createElement('fieldset');box.innerHTML='<legend>'+title+'</legend>';
  for(const key of fields){
   const f=schema.find(x=>x.key===key),label=document.createElement('label');
   label.textContent=key==='scenery'?tr('Prva arena','First arena'):tr(labels[key],key==='cars'?'Cars including you':key==='friction'?'Tyre friction':key==='skill'?'Initial skill':key==='skillStep'?'Skill per level':f.label);
   const el=document.createElement(f.options?'select':'input');el.name=key;
   if(f.options){
    const choices=key==='graphics'?(en?f.options.map(o=>o.label):['Varčna (šibkejši PC)','Običajna','Visoka']):key==='camera'?[tr('Za avtom','Chase'),tr('Od zgoraj','Overhead')]:[tr('Nadaljuj cikel','Continue cycle'),...PLACES.map(placeName)];
    f.options.forEach((o,i)=>el.add(new Option(choices[i],o.value)));
   }else if(f.type==='toggle')el.type='checkbox';
   else Object.assign(el,{type:'number',min:f.min,max:f.max,step:'any',required:true});
   if(key==='cars')el.step=1;
   if(key==='sfxVolume'){el.type='range';el.step=.05}
   label.append(el);box.append(label);
  }
  $('#fields').append(box);
 }
 function fill(s){for(const [k,v] of Object.entries(s)){const e=form.elements[k];if(e.type==='checkbox')e.checked=v;else e.value=v}$('#error').textContent=''}
 $('#options').onclick=()=>{fill(settings);dialog.showModal()};
 $('#reset').onclick=()=>fill(defaults);
 $('#cancel').onclick=()=>dialog.close();
 form.onsubmit=e=>{
  e.preventDefault();const raw={};
  for(const {key} of schema){const f=form.elements[key];raw[key]=f.type==='checkbox'?f.checked:f.tagName==='SELECT'?f.value:Number(f.value)}
  try{
   const next=clean(raw);
   if(next.scenery!==settings.scenery)localStorage.removeItem('cbLast');
   localStorage.cbOptions=JSON.stringify(next);const refresh=next.graphics!==settings.graphics;settings=next;dialog.close();if(refresh)location.reload();
  }catch{$('#error').textContent=tr('Avti ne gredo v areno. Povečaj polmer ali zmanjšaj velikost oziroma število avtov.','Cars do not fit. Increase the radius or reduce car size or count.')}
 };
}
export function localizeSolo(g,key){
 const score=x=>x.toFixed(2);
 g.rows=()=>{const a=g.arena;return [[tr('Stopnja','Level'),a.level],[tr('Arena','Arena'),placeName(a.place)],[tr('Izrinjeni','Knocked off'),a.knocked+' / '+a.others],[tr('Preostali','Remaining'),a.others-a.cars.slice(1).filter(c=>c.state==='fall').length],[tr('Točke','Score'),score(a.score)],[tr('Rekord','Best'),score(g.best)]]};
 g.note=()=>{
  const a=g.arena;
  if(g.phase==='won')return [tr('Opravljena stopnja ','Level cleared ')+a.level,[tr('Izrinjeni avti: ','Cars knocked off: ')+a.knocked]];
  if(g.phase==='over'&&g.over>.9)return [tr('Točke ','Score ')+score(a.score),[key('start')+tr(' ali ',' or ')+key('lift')+tr(' za ponovitev na naslednji areni',' to retry in the next arena')]];
  if(g.phase==='playing'&&g.shown>0)return [tr('Stopnja ','Level ')+a.level+' · '+placeName(a.place),[tr('Spretnost nasprotnikov ','Opponent skill ')+Number(a.skill.toFixed(1)),...(a.guards?[tr('Ostani blizu drugih, sicer te napade patrulja.','Stay near others to avoid the patrol.')]:[])]];
  return null;
 };
 g.gauge.lastChild.textContent='Turbo '+key('turbo')+' · '+tr('Let ','Fly ')+key('lift');
}
