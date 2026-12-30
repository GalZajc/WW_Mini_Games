import {PLACES} from '../../renderer/games/cliff-bumpers/places.js';
import {Arena,DEFAULTS,toggleLift} from '../../renderer/games/cliff-bumpers/rules.js';
// Where the web page starts from other values than the game itself.
export const web={radius:20};
export const config={...DEFAULTS,...web,cars:2,scenery:'volcano'};
export const match={target:3,countdown:3,interval:2.5,sendMs:33,timeout:15,dtMax:0.06};
export function drive(car,control){
 car.throttle=control.t;car.steer=control.s;car.boost=control.b;
 if(control.l!==car.lastLift){if(control.l)toggleLift(car);car.lastLift=control.l}
}
export class Duel{
 constructor(options=config){this.options={...options,cars:2};this.first=Math.max(0,PLACES.findIndex(p=>p.key===options.scenery));this.score=[0,0];this.round=0;this.reset()}
 reset(round=this.round+1){
  this.round=round;this.arena=new Arena({...this.options,scenery:PLACES[(this.first+round-1)%PLACES.length].key});this.delay=match.countdown;this.result='';this.finished=false;
 }
 step(dt,controls){
  const a=this.arena;
  if(this.delay>0){
   this.delay-=dt;a.hits.length=0;
   if(this.result){a.step(dt);if(this.delay<=0&&!this.finished)this.reset()}
   else a.cars.forEach((c,i)=>c.lastLift=controls[i].l);
   return;
  }
  if(this.finished){a.hits.length=0;return}
  a.cars.forEach((c,i)=>drive(c,controls[i]));a.step(dt);
  if(!a.dead&&!a.won)return;
  const winner=a.dead?1:0;
  if(a.cars.every(c=>c.state==='fall'))this.result='draw';
  else{
   this.finished=++this.score[winner]>=match.target;
   this.result=winner?'red':'white';
  }
  this.delay=match.interval;
 }
 snapshot(){
  const {score,round,delay,result,finished,arena}=this;
  const cars=arena.cars.map(({touched,by,prey,...c})=>c);
  const giant=arena.giant && Object.fromEntries(Object.entries(arena.giant).filter(([k,v])=>typeof v==='string'||typeof v==='number'));
  return {score,round,delay,result,finished,cars,now:arena.now,giant,guards:arena.guards?.list,middle:arena.middle};
 }
}
