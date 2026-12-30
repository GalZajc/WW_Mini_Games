import {tr} from './options.js';
import Game from './solo.js';
const $=s=>document.querySelector(s);
const actions=['forward','back','left','right','turbo','lift','camera','start'];
const labels=tr(['Naprej','Zavora / vzvratno','Levo','Desno','Turbo','Let / pristanek','Kamera','Ponovi'],['Forward','Brake / reverse','Left','Right','Turbo','Fly / land','Camera','Retry']);
const defaults=Object.fromEntries(Game.getControlsSchema().map(a=>[a.action.slice(5),a.defaultBindings.filter(b=>b.type==='keyboard').map(b=>b.code)]));
for(const a of actions.slice(0,4))defaults[a].reverse();
defaults.lift.push('Enter');
const valid=c=>/^(Key[A-Z]|Digit[0-9]|Numpad[0-9]|Arrow(Up|Left|Right|Down)|Shift(Left|Right)|Enter|Space|Comma|Period|Slash|Semicolon|BracketLeft|BracketRight|Minus|Equal|Backspace)$/.test(c);
export const map=structuredClone(defaults);
try{const saved=JSON.parse(localStorage.cbKeys);for(const a of actions)if(saved[a]?.length===map[a].length&&saved[a].every(valid))map[a]=saved[a]}catch{}
const name=c=>({ArrowUp:'↑',ArrowLeft:'←',ArrowRight:'→',ArrowDown:'↓',ShiftLeft:tr('Levi Shift','Left Shift'),ShiftRight:tr('Desni Shift','Right Shift'),Space:tr('Preslednica','Space'),Comma:',',Period:'.',Slash:'/',Semicolon:';',BracketLeft:'[',BracketRight:']',Minus:'-',Equal:'='}[c]||c.replace(/^(Key|Digit)/,''));
export const key=(a,i=0)=>name(map[a][i]);
const drive=i=>['forward','left','back','right'].map(a=>key(a,i)).join(' ');
export const hint=(local=false)=>local?[0,1].map(i=>(i?tr('Rdeči','Red'):tr('Beli','White'))+' · '+drive(i)+' / '+key('turbo',i)+' / '+key('lift',i)).join('  |  '):drive(0)+tr(' ali ',' or ')+drive(1)+' · Turbo '+map.turbo.map(name).join('/')+' · '+tr('Let ','Fly ')+key('lift')+' · '+tr('Kamera ','Camera ')+key('camera');
export function setupKeys(changed){
 const dialog=$('#keyDialog'),grid=$('#keyGrid'),status=$('#keyStatus');
 let draft,active;
 const help=tr('Izberi tipko in pritisni novo. Esc prekliče izbiro.','Select a key and press its replacement. Esc cancels.');
 function draw(){
  grid.replaceChildren();active=null;status.textContent=help;
  for(const text of [tr('Ukaz','Action'),tr('Beli','White'),tr('Rdeči','Red')]){
   const h=document.createElement('strong');h.textContent=text;grid.append(h)
  }
  for(const a of actions){
   const label=document.createElement('span');label.textContent=labels[actions.indexOf(a)];grid.append(label);
   draft[a].forEach((code,i)=>{
    const b=document.createElement('button');b.textContent=name(code);
    if(draft[a].length===1)b.style.gridColumn='span 2';
    b.onclick=()=>{
     if(active)active.button.textContent=name(draft[active.a][active.i]);
     grid.querySelector('.listen')?.classList.remove('listen');
     active={a,i,button:b};b.classList.add('listen');b.textContent=tr('Pritisni …','Press …');b.focus();status.textContent=help;
    };
    grid.append(b);
   });
  }
 }
 $('#keyOpen').onclick=()=>{draft=structuredClone(map);draw();dialog.showModal()};
 $('#keyReset').onclick=()=>{draft=structuredClone(defaults);draw()};
 $('#keyCancel').onclick=()=>dialog.close();
 $('#keySave').onclick=()=>{Object.assign(map,draft);localStorage.cbKeys=JSON.stringify(map);changed();dialog.close()};
 dialog.addEventListener('keydown',e=>{
  if(!active)return;
  e.preventDefault();e.stopPropagation();
  if(e.code==='Escape')return draw();
  if(!valid(e.code)){status.textContent=tr('Izberi črko, številko, puščico, Shift, Enter ali preslednico.','Use a letter, digit, arrow, Shift, Enter or Space.');return}
  const {a,i}=active;
  for(const k of actions)for(const [j,c] of draft[k].entries()){
   if(k===a&&i===j||c!==e.code)continue;
   if((k==='start'||k==='camera')&&(a==='lift'&&i===1)||(a==='start'||a==='camera')&&(k==='lift'&&j===1))continue;
   status.textContent=tr('Tipka je že dodeljena ukazu ','Key already assigned to ')+labels[actions.indexOf(k)];return;
  }
  draft[a][i]=e.code;draw();
 });
}
