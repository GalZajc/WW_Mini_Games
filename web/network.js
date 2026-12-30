export const newCode=()=>crypto.randomUUID().replaceAll('-','');
export function connect(code,maxPeers,receive){
 return new Promise((resolve,reject)=>{
  const u=new URL('/room/'+code,location.origin);
  u.protocol=location.protocol==='https:'?'wss:':'ws:';
  if(maxPeers)u.searchParams.set('host',maxPeers);
  const ws=new WebSocket(u);
  const fail=()=>reject(new Error('Room unavailable or full'));
  ws.onerror=fail;
  ws.onopen=()=>resolve({
   code,
   send(data,peerId=null){if(ws.readyState===1)ws.send(JSON.stringify({data,peerId}))},
   close(){ws.onclose=null;ws.close()}
  });
  ws.onmessage=e=>receive(JSON.parse(e.data));
  ws.onclose=()=>{fail();receive({type:'disconnected',peerCount:0})};
 });
}
export function bridge(){
 let network,phone,onNet=()=>{},onMobile=()=>{};
 async function open(code,max){
  network?.close();
  try{
   if(!/^[a-f0-9]{32}$/.test(code))throw Error('Invalid room code');
   network=await connect(code,max,e=>onNet(e));
   return {success:true,code};
  }catch(e){return {success:false,error:e.message}}
 }
 return {
  onNetEvent:cb=>onNet=cb,netHost:({maxPeers})=>open(newCode(),maxPeers||1),netJoin:code=>open(code.trim(),0),
  netSend:async(data,peer)=>network?.send(data,peer),netClose:async()=>{network?.close();network=null},
  onMobileEvent:cb=>onMobile=cb,
  async mobileHost(){
   const code=newCode();phone?.close();
   try{
    phone=await connect(code,1,e=>{
     if(e.type==='connected')return;
     if(e.data?.type==='hello')onMobile({type:'connected',data:e.data.payload});else onMobile(e);
    });
    return {success:true,code,url:location.origin+'/controller?token='+code};
   }catch(e){return {success:false,error:e.message}}
  },
  mobileSend:async data=>phone?.send(data),mobileClose:async()=>{phone?.close();phone=null}
 };
}
