import assert from 'node:assert/strict';
import {existsSync,readdirSync} from 'node:fs';
import {once} from 'node:events';
import WebSocket from 'ws';
const base=process.env.WW_TEST_URL||'http://127.0.0.1:8895';
const response=await fetch(base+'/catalog.json');
assert.equal(response.status,200);
const catalog=await response.json();
const games=new URL('../renderer/games/',import.meta.url);
const expected=readdirSync(games).filter(id=>existsSync(new URL(id+'/config.json',games)));
assert.deepEqual(catalog.map(game=>game._id).sort(),expected.sort());
if(process.env.WW_EXPECT_COMMIT){
 const revision=await fetch(base+'/_ww-build.txt');
 assert.equal((await revision.text()).trim(),process.env.WW_EXPECT_COMMIT);
}
for(const p of ['/',...catalog.map(g=>'/'+g._id),'/tabletop/chess','/reromo-tetris/survival/mobius','/controller','/eggo-mania/online']){
 const response=await fetch(base+p,{headers:{accept:'text/html'}});
 assert.equal(response.status,200,p);
 assert.match(await response.text(),/platform\.js|play\.js|controller\.js/,p);
}
console.log(catalog.length+' game URLs and nested routes OK');
const code=crypto.randomUUID().replaceAll('-','');
async function open(path){
 const socket=new WebSocket(base.replace(/^http/,'ws')+path,{origin:base,handshakeTimeout:5000});
 await once(socket,'open');return socket;
}
async function packet(ws){
 const [raw]=await once(ws,'message',{signal:AbortSignal.timeout(5000)});return JSON.parse(raw);
}
const host=await open('/room/'+code+'?host=1');
const join=packet(host),peer=await open('/room/'+code);
const event=await join;assert.equal(event.type,'connected');
await assert.rejects(open('/room/'+code));
const input=packet(host);peer.send(JSON.stringify({data:{steer:1}}));
assert.deepEqual((await input).data,{steer:1});
const score=packet(peer);host.send(JSON.stringify({peerId:event.peerId,data:{points:3}}));
assert.equal((await score).data.points,3);
const left=packet(host);peer.close();assert.equal((await left).type,'disconnected');
const ready=packet(host),mobile=await open('/ws?token='+code);await ready;
const frame=packet(host);mobile.send(JSON.stringify({type:'sensor-frame',payload:{beta:17}}));assert.equal((await frame).data.payload.beta,17);
mobile.close();host.close();console.log('Room limit, targeted messaging, disconnect and phone sensor relay OK');
