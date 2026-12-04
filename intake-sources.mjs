import {DatabaseSync} from 'node:sqlite';
import fs from 'node:fs/promises';
import {intakeFields,accepts,selectValue,parseCSV,convert} from './public/intake-model.mjs';
const MAX=1024*1024,ID=/^[A-Za-z][A-Za-z0-9_-]{0,39}$/;
export function hostSources(env=process.env){const raw=JSON.parse(env.SC3O_INTAKE_SOURCES||'{}');if(!raw||typeof raw!=='object'||Array.isArray(raw)||Object.keys(raw).length>30)throw Error('Invalid host source configuration');for(const [id,s] of Object.entries(raw)){if(!ID.test(id)||!s||!['http-json','http-csv','file-json','file-csv','env-json','sqlite','mcp'].includes(s.kind))throw Error('Invalid configured source');}return raw;}
export function sourceCatalog(env=process.env){if(env.SC3O_LIVE_ENABLED==='0')return [];return Object.entries(hostSources(env)).map(([id,s])=>({id,kind:s.kind}));}
export function validateSources(p){const bindings=p.intakeBindings??{},sources=p.intakeSources??{};for(const x of [bindings,sources])if(!x||typeof x!=='object'||Array.isArray(x)||Object.keys(x).length>40)throw Error('Invalid Intake source configuration');
 if(Buffer.byteLength(JSON.stringify({bindings,sources}))>128*1024)throw Error('Inline source configuration too large');
 if(p.kind!=='native'&&(Object.keys(bindings).length||Object.keys(sources).length))throw Error('Typed source bindings are supported by native projects only');
 for(const [id,s] of Object.entries(sources))if(!ID.test(id)||!s||!['json','csv'].includes(s.kind)||typeof s.text!=='string')throw Error('Invalid inline source');
 for(const [field,b] of Object.entries(bindings))if(!ID.test(field)||!b||!['inline','host'].includes(b.kind)||!ID.test(b.source)||typeof b.pointer!=='string'||b.pointer.length>512||!['strict','number','boolean'].includes(b.convert||'strict'))throw Error('Invalid binding for '+field);
}
async function readBounded(response){if(!response.ok)throw Error('HTTP '+response.status);const reader=response.body?.getReader();if(!reader)throw Error('Missing response body');let size=0;const chunks=[];try{for(;;){const {value,done}=await reader.read();if(done)break;size+=value.length;if(size>MAX)throw Error('Source exceeds 1 MiB');chunks.push(Buffer.from(value));}}finally{await reader.cancel().catch(()=>{});}return Buffer.concat(chunks).toString('utf8');}
async function loadHost(s,env,fetcher){
 if(s.kind==='sqlite'){
  if(typeof s.path!=='string'||typeof s.query!=='string'||!/^\s*SELECT\b/i.test(s.query)||s.query.length>8000)throw Error('Configure a fixed SELECT statement');
  const db=new DatabaseSync(s.path,{readOnly:true,allowExtension:false});try{const rows=[];for(const r of db.prepare(s.query).iterate(...(s.params||[]))){if(rows.length>=1000)throw Error('Source exceeds 1000 rows');rows.push(r);}if(Buffer.byteLength(JSON.stringify(rows))>MAX)throw Error('Source exceeds 1 MiB');return rows;}finally{db.close();}
 }
 if(s.kind==='mcp'){
  const u=new URL(s.url);if(u.protocol!=='https:'||u.username||u.password||u.hash||u.search)throw Error('MCP requires a fixed HTTPS endpoint');
  if(typeof s.tool!=='string'||!s.tool||s.tool.length>128)throw Error('Configure a fixed MCP tool');
  const headers={'Content-Type':'application/json',Accept:'application/json, text/event-stream'};if(s.tokenEnv){if(!/^SC3O_SOURCE_TOKEN_[A-Z0-9_]+$/.test(s.tokenEnv)||!env[s.tokenEnv])throw Error('Missing source credential');headers.Authorization='Bearer '+env[s.tokenEnv];}
  const response=await fetcher(u,{method:'POST',headers,redirect:'error',signal:AbortSignal.timeout(15000),body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name:s.tool,arguments:s.arguments||{}}})});
  const j=JSON.parse(await readBounded(response));if(j.id!==1||j.error||j.result?.isError)throw Error('MCP tool failed');if(j.result?.structuredContent!==undefined)return j.result.structuredContent;return JSON.parse(j.result.content[0].text);
 }
if(s.kind==='env-json'){if(typeof s.variable!=='string'||!/^SC3O_DATA_[A-Z0-9_]+$/.test(s.variable))throw Error('Invalid source variable');const value=env[s.variable];if(typeof value!=='string'||Buffer.byteLength(value)>MAX)throw Error('Missing or oversized data variable');return JSON.parse(value);}
 let text;if(s.kind.startsWith('http-')){const u=new URL(s.url);if(u.protocol!=='https:'||u.username||u.password||u.hash)throw Error('Host source requires HTTPS');const headers={Accept:s.kind.endsWith('csv')?'text/csv':'application/json'};if(s.tokenEnv){if(!/^SC3O_SOURCE_TOKEN_[A-Z0-9_]+$/.test(s.tokenEnv)||!env[s.tokenEnv])throw Error('Missing source credential');headers.Authorization='Bearer '+env[s.tokenEnv];}text=await readBounded(await fetcher(u,{headers,redirect:'error',signal:AbortSignal.timeout(15000)}));}
 else{if(typeof s.path!=='string')throw Error('Invalid host path');const f=await fs.open(s.path,'r');try{const stat=await f.stat();if(!stat.isFile()||stat.size>MAX)throw Error('Source must be a bounded regular file');const b=Buffer.alloc(MAX+1);let offset=0;while(offset<b.length){const {bytesRead}=await f.read(b,offset,b.length-offset,null);if(!bytesRead)break;offset+=bytesRead;}if(offset>MAX)throw Error('Source exceeds 1 MiB');text=b.subarray(0,offset).toString('utf8');}finally{await f.close();}}
 return s.kind.endsWith('csv')?parseCSV(text):JSON.parse(text);
}
export async function resolveIntake(p,{env=process.env,fetcher=fetch,trace=[]}={}){
 validateSources(p);const fields=intakeFields(p),bindings=p.intakeBindings||{},sources=p.intakeSources||{},cache=new Map(),input=Object.create(null);
 for(const name of Object.keys(bindings))if(!fields.some(f=>f.name===name))throw Error('Binding targets unknown Intake field: '+name);
 for(const f of fields){const b=Object.hasOwn(bindings,f.name)?bindings[f.name]:null;let v,source='Manual invocation';try{
 if(!b)v=Object.hasOwn(p.input,f.name)?p.input[f.name]:undefined;else{source=b.kind+':'+b.source;const key=source;if(!cache.has(key)){if(b.kind==='inline'){if(!Object.hasOwn(sources,b.source))throw Error('Unknown inline source');const s=sources[b.source];cache.set(key,s.kind==='csv'?parseCSV(s.text):JSON.parse(s.text));}else{if(env.SC3O_LIVE_ENABLED==='0')throw Error('Host sources disabled in this deployment');const host=hostSources(env);if(!Object.hasOwn(host,b.source))throw Error('Unknown host source');cache.set(key,await loadHost(host[b.source],env,fetcher));}}v=convert(selectValue(cache.get(key),b.pointer),b.convert);}
 if(!accepts(f.type,v))throw Error('Expected '+f.type);input[f.name]=v;trace.push({kind:'Intake adapter',service:source,field:f.name,type:f.type,passed:true});
 }catch(e){trace.push({kind:'Intake adapter',service:source,field:f.name,type:f.type,passed:false});throw Error('Intake '+f.name+' from '+source+': '+(b?.kind==='host'?'source unavailable or value incompatible':e.message));}}
 return input;
}

export async function previewSource(id,{env=process.env,fetcher=fetch}={}){
 if(env.SC3O_LIVE_ENABLED==='0')throw Error('Host sources disabled');
 const sources=hostSources(env);if(!Object.hasOwn(sources,id))throw Error('Unknown host source');
 const data=await loadHost(sources[id],env,fetcher);return data;
}
