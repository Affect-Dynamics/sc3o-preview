import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
const exec=promisify(execFile),sleep=ms=>new Promise(r=>setTimeout(r,ms));
const REPO='https://github.com/Affect-Dynamics/sc3o-preview.git';
export function createBoxliteProvider({revision=process.env.SC3O_REVISION,root=process.cwd(),binary=process.env.SC3O_BOXLITE_BIN||'boxlite',runner=exec,env=process.env}={}){
 let key=null,connecting=false,active=0;
 async function cli(args,{timeout=30000,credential=key}={}){
  if(!credential)throw Error('BoxLite account is not connected');
  const clean={PATH:env.PATH,HOME:env.HOME,USERPROFILE:env.USERPROFILE,SystemRoot:env.SystemRoot,TEMP:env.TEMP,TMP:env.TMP,BOXLITE_API_KEY:credential,BOXLITE_REST_URL:'https://api.boxlite.ai'};
  for(const k of Object.keys(clean))if(clean[k]===undefined)delete clean[k];
  try{return (await runner(binary,args,{env:clean,timeout,maxBuffer:8*1024*1024,windowsHide:true})).stdout;}catch{throw Error('BoxLite '+args[0]+' failed; check account, box and provider console');}
 }
 async function connect(value){if(connecting||active)throw Error('Provider operations active');if(typeof value!=='string'||!/^blk_live_[A-Za-z0-9_-]{8,200}$/.test(value))throw Error('Enter a BoxLite Cloud API key');if(key&&key!==value)throw Error('Restart P001 to change provider credentials; use the same fleet for registered servers');connecting=true;try{await cli(['ps'],{credential:value});key=value;}finally{connecting=false;}}
 async function currentRevision(){if(revision&&/^[a-f0-9]{40}$/.test(revision))return revision;try{const r=await runner('git',['-C',root,'rev-parse','HEAD'],{timeout:5000});const rev=r.stdout.trim();if(/^[a-f0-9]{40}$/.test(rev))return rev;}catch{}throw Error('Primary needs a published SC3O_REVISION');}
 function parse(stdout){const lines=String(stdout).split(/\r?\n/).filter(l=>l.startsWith('SC3O_RESULT '));if(lines.length!==1)throw Error('Invalid remote receipt');try{return JSON.parse(lines[0].slice(12));}catch{throw Error('Invalid remote receipt');}}
 async function health(s,expected){const r=parse(await cli(['exec',s.box,'--','node','/home/node/sc3o-server/remote-run.mjs','health'],{timeout:10000}));if(r.ok!==true||r.uid!==s.uid||r.id!==s.id||!/^[a-f0-9]{40}$/.test(r.revision)||(expected&&r.revision!==expected))throw Error('Remote identity or runtime check failed');return r;}
 async function provision(s){
  active++;try{
   const rev=await currentRevision();
   const script='set -euo pipefail; umask 077; cd /home/node; git init -q sc3o-server; git -C sc3o-server fetch -q --depth=1 "$1" "$2"; git -C sc3o-server checkout -q --detach FETCH_HEAD; cd sc3o-server; test "$(git rev-parse HEAD)" = "$2"; sh deploy/install-runtime.sh /home/node/sc3o-runtime; printf "%s\\n%s\\n%s\\n" "$3" "$4" "$2" > /home/node/sc3o-server-identity; node remote-run.mjs health; exec sleep infinity';
   await cli(['run','-d','--name',s.box,'--cpus',String(s.cpus),'--memory',String(s.memory),'--inbound','disabled','--user','node','--workdir','/home/node','node:22-bookworm','bash','-c',script,'_',REPO,rev,s.uid,s.id],{timeout:120000});
   for(let i=0;i<30;i++){try{await health(s,rev);return;}catch{}await sleep(3000);}
   throw Error('Box did not pass readiness; check or retire it');
  }finally{active--;}
 }
 async function execute(s,project,{action,live=false}){if(live||!['run','inspect'].includes(action))throw Error('Unsupported remote execution mode');active++;let dir;const remote='/home/node/sc3o-job-'+randomUUID()+'.json';try{await health(s,await currentRevision());dir=await fs.mkdtemp(path.join(os.tmpdir(),'sc3o-remote-'));const local=path.join(dir,'project.json');await fs.writeFile(local,JSON.stringify(project),{mode:0o600});await cli(['cp',local,s.box+':'+remote]);const result=parse(await cli(['exec',s.box,'--','node','/home/node/sc3o-server/remote-run.mjs',action,remote],{timeout:60000}));if(typeof result.ok!=='boolean'||result.serverUid!==s.uid||result.serverId!==s.id)throw Error('Remote receipt identity mismatch');return result;}finally{if(dir){try{await cli(['exec',s.box,'--','node','-e','require("node:fs").rmSync(process.argv[1],{force:true})',remote]);}catch{}await fs.rm(dir,{recursive:true,force:true});}active--;}}
 return {get connected(){return !!key&&!connecting;},connect,provision,health:async s=>{active++;try{return await health(s,await currentRevision());}finally{active--;}},execute,stop:async s=>{active++;try{await health(s);await cli(['stop',s.box]);}finally{active--;}}};
}
