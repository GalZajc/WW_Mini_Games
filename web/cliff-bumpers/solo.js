import CliffBumpers,{HOLD} from '../../renderer/games/cliff-bumpers/game.js';
import {PLACES} from '../../renderer/games/cliff-bumpers/places.js';
import {web} from './duel.js';
const graphics={key:'graphics',label:'Graphics',type:'select',default:'light',options:[{value:'potato',label:'Low (Potato PC)'},{value:'light',label:'Standard'},{value:'high',label:'High'}]};
// The game of WW Mini Games as the web page plays it: another arena after every round, a fall repeats the level, three kinds of graphics.
export default class Solo extends CliffBumpers{
 look(){return this.settings.graphics}
 again(){return this.arena.level}
 begin(level){this._level(level)}
 _go(level){
  if(this.leaving)return;
  this.settings.scenery=PLACES[(PLACES.indexOf(this.arena.place)+1)%PLACES.length].key;super._go(level);
 }
 _level(level){super._level(level);this.hold=HOLD;this.onArena?.(this.arena.place)}
 static getSettingsSchema(){return super.getSettingsSchema().map(f=>f.key==='better'?graphics:f.key in web?{...f,default:web[f.key]}:f)}
}
