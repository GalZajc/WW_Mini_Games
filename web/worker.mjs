// A room exists only while its creator is connected. No player data is persisted.
export default {
 async fetch(request,env){
  const u=new URL(request.url);
  const mobile=u.pathname==='/ws';
  if(mobile||u.pathname.startsWith('/room/')){
   if(request.headers.get('Upgrade')?.toLowerCase()!=='websocket'||request.headers.get('Origin')!==u.origin)return new Response('Forbidden',{status:403});
   const id=mobile?u.searchParams.get('token'):u.pathname.slice(6);
   if(!/^[a-f0-9]{32}$/.test(id||''))return new Response('Invalid room',{status:400});
   return env.ROOMS.get(env.ROOMS.idFromName(id)).fetch(request);
  }
  const route=u.pathname.match(/^\/([a-z0-9-]+)\/[a-zA-Z0-9_.-]+(?:\/[a-zA-Z0-9_.-]+)?\/?$/);
  if(route&&request.method==='GET'&&request.headers.get('Accept')?.includes('text/html')){
   const catalog=await env.ASSETS.fetch(new URL('/catalog.json',u));
   if((await catalog.json()).some(g=>g._id===route[1]))return env.ASSETS.fetch(new URL('/'+route[1],u));
  }
  return new Response('Game not found',{status:404});
 }
};
export class Room {
 constructor(ctx){this.ctx=ctx}
 fetch(req){
  const u=new URL(req.url),host=u.pathname!=='/ws'&&u.searchParams.has('host');
  const owner=this.ctx.getWebSockets('host')[0],peers=this.ctx.getWebSockets('peer');
  if(host?owner:!owner||peers.length>=owner.deserializeAttachment().max)return new Response('Room unavailable',{status:409});
  const [client,socket]=Object.values(new WebSocketPair());
  const id=host?'host':crypto.randomUUID();
  this.ctx.acceptWebSocket(socket,[host?'host':'peer',id==='host'?'owner':id]);
  socket.serializeAttachment({id,max:Math.min(16,Math.max(1,Number(u.searchParams.get('host'))||1)),mobile:u.pathname==='/ws'});
  if(!host)owner.send(JSON.stringify({type:'connected',peerId:id,peerCount:peers.length+1}));
  return new Response(null,{status:101,webSocket:client});
 }
 webSocketMessage(ws,raw){
  if(typeof raw!=='string'||raw.length>262144)return ws.close(1009,'Message too big');
  let packet;try{packet=JSON.parse(raw)}catch{return ws.close(1003,'Invalid JSON')}
  const {id,mobile}=ws.deserializeAttachment();
  if(id==='host'){
   const targets=packet?.peerId?this.ctx.getWebSockets(String(packet.peerId)):this.ctx.getWebSockets('peer');
   for(const p of targets)if(p!==ws)p.send(JSON.stringify(p.deserializeAttachment().mobile?packet.data:{type:'message',data:packet.data}));
  }else{
   const host=this.ctx.getWebSockets('host')[0];
   host?.send(JSON.stringify({type:'message',peerId:id,data:mobile?packet:packet?.data}));
  }
 }
 webSocketClose(ws){
  const {id}=ws.deserializeAttachment();
  if(id==='host')for(const p of this.ctx.getWebSockets('peer'))p.close(1000,'Host left');
  else this.ctx.getWebSockets('host')[0]?.send(JSON.stringify({type:'disconnected',peerId:id,peerCount:this.ctx.getWebSockets('peer').filter(p=>p!==ws).length}));
  ws.close();
 }
 webSocketError(ws){this.webSocketClose(ws)}
}
