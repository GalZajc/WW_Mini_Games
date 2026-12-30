import {readdirSync,readFileSync,writeFileSync,mkdirSync,cpSync,rmSync,existsSync,statSync} from 'node:fs';
import {resolve,dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
const web=dirname(fileURLToPath(import.meta.url)),root=dirname(web),out=join(web,'dist');
process.chdir(root);
if(existsSync(out)&&!existsSync(join(out,'_ww-build.txt')))throw Error('Not a generated web/dist directory');
rmSync(out,{force:true,recursive:true});
function write(name,content){
 const path=join(out,name);mkdirSync(dirname(path),{recursive:true});writeFileSync(path,content);
}
const read=p=>readFileSync(p,'utf8');
let version='local';
try{version=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim()}catch{}
write('_ww-build.txt',version);
function copy(src,dst=src){
 const target=join(out,dst);mkdirSync(dirname(target),{recursive:true});cpSync(src,target);
}
const games=[];
for(const id of readdirSync('renderer/games')){
 const folder='renderer/games/'+id, config=folder+'/config.json';
 if(!existsSync(config))continue;
 const game={...JSON.parse(read(config).replace(/^\uFEFF/,'')),_id:id,_path:'/'+folder};
 if(!existsSync(folder+'/game.js')||!/^[a-z0-9-]+$/.test(id))throw Error(folder);
 games.push(game);
}
for(const path of readdirSync('renderer',{recursive:true})){
 const name=path.replaceAll('\\','/');
 if(/(^|\/)(tests?|tools|OUTPUT|scratch|vendor-tests)\//i.test(name))continue;
 if(/prompt\.json$|icon-generation-|package\.json$/.test(name))continue;
 if(/benchmark\.mjs$/.test(name))continue;
 if(name.startsWith('games/eggo-mania/assets/')&&name.endsWith('.json')&&!name.endsWith('/manifest.json'))continue;
 if(/\/(audio-hardware|program)-source\.zip$/.test(name)){copy('renderer/'+name);continue}
 if(!/\.(js|mjs|css|png|jpg|webp|svg|json|wasm|bin|wav|dic|txt)$/i.test(name))continue;
 copy('renderer/'+name);
}
for(const file of ['build/three.module.js','examples/jsm/controls/TrackballControls.js','examples/jsm/geometries/RoundedBoxGeometry.js','examples/jsm/utils/BufferGeometryUtils.js','LICENSE'])copy('node_modules/three/'+file);
copy('icon.ico');
write('catalog.json',JSON.stringify(games));
const shell=read('renderer/index.html').replace('<head>','<head><base href="/renderer/">').replace('src="core/App.js"','src="/platform.js"');
write('index.html',shell);
for(const game of games)write(game._id+'.html',shell);
for(const file of ['platform.js','network.js','room-client.js','eggo-online.js'])copy('web/'+file,file);
for(const file of readdirSync('web/cliff-bumpers').filter(f=>f.endsWith('.js')))write('cliff/'+file,read('web/cliff-bumpers/'+file).replaceAll('../../renderer/', '../renderer/'));
const cliff=read('web/cliff-bumpers/index.html').replace('<html lang="sl">','<html lang="sl"><base href="/cliff/"><script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js"}}</script>').replace('<canvas>', '<a href="/" style="position:fixed;right:12px;bottom:10px;color:white;background:#301a10df;padding:6px 10px;border-radius:6px;font:14px system-ui;z-index:5" id="gallery">WW Mini Games</a><canvas>').replace('</style>','#menu[hidden]~#gallery,body:has(#menu[hidden]) #gallery{display:none}</style>');
write('cliff-bumpers.html',cliff);
copy('renderer/mobile-controller/index.html','controller.html');
for(const f of ['controller.js','controller.css'])copy('renderer/mobile-controller/'+f,f);
write('_headers','/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: same-origin\n  Cache-Control: no-cache\n');
let count=0;
for(const name of readdirSync(out,{recursive:true})){
 const f=join(out,name),info=statSync(f);if(!info.isFile())continue;
 if(++count>20000||info.size>25*1024*1024)throw Error('Cloudflare asset limit: '+name);
 if(!name.endsWith('.js'))continue;
 for(const [,spec] of read(f).matchAll(/(?:^|\n)\s*(?:import|export)\s*(?:[^;'"]*?\bfrom\s*)?['"](\.[^'"]+)['"]/g)){
  if(!existsSync(resolve(dirname(f),spec)))throw Error(name+' missing '+spec);
 }
}
console.log(games.length+' game routes, '+games.filter(g=>!g.hidden).length+' cards, '+count+' assets, '+version);
