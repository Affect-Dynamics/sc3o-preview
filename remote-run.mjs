import fs from 'node:fs/promises';
import {executeProject,loadRuntime,validateProject} from './core.mjs';
const [uid,id,revision]=(await fs.readFile('/home/node/sc3o-server-identity','utf8')).trim().split(/\r?\n/);
if(!/^[A-Z][0-9]{3,}$/.test(uid)||!/^[a-f0-9-]{36}$/.test(id)||!/^[a-f0-9]{40}$/.test(revision))throw Error('Invalid server identity');
const runtime=await loadRuntime('/home/node/sc3o-runtime');
const [action,file]=process.argv.slice(2);
function receipt(data){process.stdout.write('SC3O_RESULT '+JSON.stringify(data)+'\n');}
if(action==='health')receipt({ok:true,uid,id,revision});
else{
 if(!['run','inspect'].includes(action)||!/^\/home\/node\/sc3o-job-[a-f0-9-]{36}\.json$/.test(file||''))throw Error('Invalid remote job');
 try{if((await fs.stat(file)).size>512*1024)throw Error('Project too large');const project=validateProject(JSON.parse(await fs.readFile(file,'utf8')));receipt({...await executeProject(project,{action,live:false,runtime,env:{SC3O_LIVE_ENABLED:'0'}}),serverUid:uid,serverId:id});}finally{await fs.rm(file,{force:true});}
}
