import fs from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
export const initialTypes=[['primary','P','Primary'],['data','D','Data'],['generative','G','Generative'],['transform','T','Transform'],['routing','R','Routing'],['compute','C','Compute'],['custom','X','Custom']].map(([id,prefix,label])=>({id,prefix,label}));
export function initialInfrastructure(){
 return {deploymentId:randomUUID(),nextNumber:2,types:structuredClone(initialTypes),servers:[{id:randomUUID(),uid:'P001',number:1,type:'primary',provider:'local',status:'ready',createdAt:new Date().toISOString()}]};
}
export function formatUID(prefix,n){if(!/^[A-Z]$/.test(prefix)||!Number.isSafeInteger(n)||n<1)throw Error('Invalid UID');return prefix+String(n).padStart(3,'0');}
export async function openInfrastructure(file,{provider}={}){
 let state;try{state=JSON.parse(await fs.readFile(file,'utf8'));}catch(e){if(e.code!=='ENOENT')throw e;state=initialInfrastructure();}
 if(!Number.isSafeInteger(state.nextNumber)||state.nextNumber<2||!Array.isArray(state.types)||!Array.isArray(state.servers)||state.servers.some(s=>!Number.isSafeInteger(s.number)||s.number>=state.nextNumber)||new Set(state.servers.map(s=>s.number)).size!==state.servers.length||!state.servers.some(s=>s.uid==='P001'&&s.number===1&&s.type==='primary'))throw Error('Invalid infrastructure registry');
 for(const s of state.servers)if(s.uid!=='P001'&&['ready','provisioning','checking','stopping'].includes(s.status))s.status='unknown';
 async function persist(next){const tmp=file+'.'+randomUUID();try{await fs.writeFile(tmp,JSON.stringify(next,null,2),{mode:0o600,flag:'wx'});await fs.rename(tmp,file);}finally{await fs.rm(tmp,{force:true}).catch(()=>{});}}
 await persist(state);
 let tail=Promise.resolve();const pending=new Set(),executing=new Set();
 function change(fn){const op=tail.then(async()=>{const next=structuredClone(state),result=fn(next);await persist(next);state=next;return structuredClone(result);});tail=op.catch(()=>{});return op;}
 const snapshot=()=>({...structuredClone(state),connected:!!provider?.connected});
 function lookup(uid){const s=state.servers.find(x=>x.uid===uid);if(!s)throw Error('Unknown server UID');return structuredClone(s);}
 function requireProvider(){if(!provider?.connected)throw Error('Connect BoxLite Cloud on P001 first');}
 async function addType({id,prefix,label}){if(typeof id!=='string'||!/^[a-z][a-z0-9-]{1,23}$/.test(id)||typeof prefix!=='string'||!/^[A-Z]$/.test(prefix)||typeof label!=='string'||!label.trim()||label.length>40)throw Error('Type requires a short ID, one uppercase prefix and a label');return change(s=>{if(s.types.some(t=>t.id===id||t.prefix===prefix))throw Error('Type or prefix already exists');const t={id,prefix,label:label.trim()};s.types.push(t);return t;});}
 function transition(uid,status,error=null){return change(s=>{const target=s.servers.find(x=>x.uid===uid);Object.assign(target,{status,error,updatedAt:new Date().toISOString()});return target;});}
 function launch(uid,work,success,failure){pending.add(uid);void (async()=>{try{await work();await transition(uid,success);}catch(e){await transition(uid,failure,String(e.message||e).slice(0,200)).catch(()=>{});}finally{pending.delete(uid);}})();}
 async function provision({type,cpus=0.5,memory=512}){
  requireProvider();if(![0.125,0.25,0.5,1,2,4].includes(cpus)||![256,512,1024,2048,4096].includes(memory))throw Error('Unsupported resource size');
  const record=await change(s=>{const t=s.types.find(x=>x.id===type&&x.id!=='primary');if(!t)throw Error('Choose a registered non-primary type');if(s.servers.filter(x=>x.uid!=='P001'&&x.status!=='retired').length>=8)throw Error('Preview limit: eight non-retired servers');if(s.nextNumber>=Number.MAX_SAFE_INTEGER)throw Error('UID sequence exhausted');const number=s.nextNumber++,uid=formatUID(t.prefix,number);const rec={id:randomUUID(),uid,number,type:t.id,parent:'P001',provider:'boxlite',box:'sc3o-'+s.deploymentId.replaceAll('-','').slice(0,16)+'-'+uid.toLowerCase(),cpus,memory,status:'provisioning',createdAt:new Date().toISOString()};s.servers.push(rec);return rec;});
  launch(record.uid,()=>provider.provision(record),'ready','failed');return record;
 }
 async function operation(uid,action){requireProvider();const s=lookup(uid);if(uid==='P001'||s.status==='retired'||pending.has(uid)||executing.has(uid)||['provisioning','checking','stopping'].includes(s.status))throw Error('Server cannot be modified in its current state');pending.add(uid);try{await transition(uid,action==='check'?'checking':'stopping');launch(uid,()=>action==='check'?provider.health(s):provider.stop(s),action==='check'?'ready':'retired','unknown');return lookup(uid);}catch(e){pending.delete(uid);throw e;}}
 async function execute(uid,project,options){requireProvider();const s=lookup(uid);if(uid==='P001'||s.status!=='ready'||pending.has(uid)||executing.has(uid))throw Error('Selected server is not ready or busy');if(options.live)throw Error('Live adapters are not supported on additional servers');executing.add(uid);try{return await provider.execute(s,project,options);}finally{executing.delete(uid);}}
 return {snapshot,lookup,addType,provision,refresh:uid=>operation(uid,'check'),retire:uid=>operation(uid,'retire'),execute};
}
