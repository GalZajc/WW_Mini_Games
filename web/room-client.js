import {connect,newCode} from '/network.js';
// Shared two-player transport. The WebSocket remains available when a direct connection fails.
export class RoomClient{
 static create(){return this.open(newCode(),0)}
 static join(id,key){
  if(!/^[a-f0-9]{16}$/.test(id)||!/^[a-f0-9]{16}$/.test(key))throw Error('Invalid invitation');
  return this.open(id+key,1);
 }
 static async open(code,side){
  const c=new RoomClient();
  Object.assign(c,{code,side,characters:[null,null],queue:[],listeners:new Set(),seed:parseInt(code.slice(0,4),16)||1,connected:!!side});
  c.socket=await connect(code,side?0:1,e=>c.receive(e));
  return c;
 }
 invitation(){return location.origin+location.pathname+'#room='+this.code.slice(0,16)+'&key='+this.code.slice(16)}
 onMessage(cb){this.listeners.add(cb);return()=>this.listeners.delete(cb)}
 emit(m){if(!this.running)this.queue.push(m);else for(const cb of this.listeners)cb(m)}
 start(){this.running=true;for(const m of this.queue.splice(0))this.emit(m);this.status()}
 status(){this.emit({type:'room',joined:this.connected,characters:[...this.characters],seed:this.seed})}
 async ready(character){this.characters[this.side]=character;this.sync()}
 sync(){if(this.connected)this.socket.send({kind:'ready',character:this.characters[this.side],options:this.rules});this.status()}
 send(data){
  if(data.type==='rules'){this.rules=data.options;this.sync();return}
  if(data.type==='input'&&this.channel?.readyState==='open'&&this.channel.bufferedAmount<65536){
   try{this.channel.send(JSON.stringify(data));return}catch{}
  }
  this.socket.send({kind:'game',data});
 }
 receive(e){
  if(e.type==='disconnected'){this.emit({type:'closed',message:'Opponent left'});this.close();return}
  if(e.type==='connected'){this.connected=true;this.sync();this.signal();return}
  const m=e.data;
  if(m?.kind==='ready'){
   if(this.side&&m.options)this.emit({type:'rules',options:m.options});
   this.characters[1-this.side]=m.character;this.status();
  }else if(m?.kind==='game'&&['input','check'].includes(m.data?.type))this.emit(m.data);
  else if(m?.kind==='signal')this.signal(m);
 }
 bind(channel){
  this.channel=channel;
  channel.onmessage=e=>{try{const m=JSON.parse(e.data);if(m.type==='input')this.emit(m)}catch{}};
 }
 async signal(msg){
  if(!globalThis.RTCPeerConnection)return;
  try{
   if(!this.peer){
    const p=this.peer=new RTCPeerConnection({iceServers:[{urls:'stun:stun.l.google.com:19302'}]});
    this.ice=[];p.onicecandidate=e=>{if(e.candidate)this.socket.send({kind:'signal',ice:e.candidate})};
    p.ondatachannel=e=>this.bind(e.channel);
   }
   const p=this.peer;
   if(msg?.ice){if(p.remoteDescription)await p.addIceCandidate(msg.ice);else this.ice.push(msg.ice);return}
   if(msg?.description){
    await p.setRemoteDescription(msg.description);
    for(const ice of this.ice.splice(0))await p.addIceCandidate(ice);
    if(msg.description.type!=='offer')return;
   }else if(!msg)this.bind(p.createDataChannel('controls'));else return;
   await p.setLocalDescription();
   this.socket.send({kind:'signal',description:p.localDescription});
  }catch{this.peer?.close()}
 }
 close(){this.running=false;this.peer?.close();this.socket?.close()}
}
