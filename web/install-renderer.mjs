// Workers Builds checks out the whole repo and runs npm in web/.
import {existsSync,readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const lock=JSON.parse(readFileSync('../package-lock.json','utf8'));
const three='../node_modules/three/package.json';
if(!existsSync(three)){
 execFileSync(process.execPath,[process.env.npm_execpath,'ci','--omit=dev','--ignore-scripts','--no-audit','--no-fund'],{cwd:'..',stdio:'inherit'});
}
if(JSON.parse(readFileSync(three,'utf8')).version!==lock.packages['node_modules/three'].version)throw Error('Three.js differs from the WW Mini Games lockfile. Install root dependencies first.');
