import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import http from 'node:http';
import {spawn,spawnSync} from 'node:child_process';
import {once} from 'node:events';
import {loadRuntime,executeProject,connectionStatus} from '../core.mjs';
import {fresh} from '../templates.mjs';
async function freePort(){const s=net.createServer();s.listen(0,'127.0.0.1');await once(s,'listening');const p=s.address().port;await new Promise(r=>s.close(r));return p;}
const delay=ms=>new Promise(r=>setTimeout(r,ms));
function req(port,pathname,opts={}){return new Promise((resolve,reject)=>{const r=http.request({hostname:'127.0.0.1',port,path:pathname,method:opts.method||'GET',headers:opts.headers||{},timeout:3000},res=>{let body='';res.setEncoding('utf8');res.on('data',d=>body+=d);res.on('end',()=>resolve({status:res.statusCode,body:JSON.parse(body)}));});r.on('timeout',()=>r.destroy(Error('request timeout')));r.on('error',reject);r.end(opts.body);});}
async function stop(child){if(child.exitCode===null&&child.signalCode===null){const exited=once(child,'exit');child.kill();await exited;}}
test('deployment guard rejects malformed runtime path and prevents live effects',async()=>{await assert.rejects(loadRuntime('IC3O_ROOT=/mnt/c/example npm test'),/absolute IC3O checkout/);let invoked=false;await assert.rejects(executeProject(fresh('transfer'),{live:true,env:{SC3O_LIVE_ENABLED:'0'},fetcher:()=>{invoked=true;throw Error('unexpected fetch');}}),/disabled/);assert.equal(invoked,false);assert.equal(connectionStatus({SC3O_LIVE_ENABLED:'0',AZURE_BLOB_URL:'secret',BOXLITE_BOX:'box'}).boxlite.configured,false);});
test('private deployment bind requires explicit guards and a valid runtime',async()=>{const port=await freePort();const env={...process.env,SC3O_PORT:String(port),SC3O_BIND:'0.0.0.0',SC3O_PRIVATE_DEPLOY:'0',SC3O_REQUIRE_RUNTIME:'0',SC3O_LIVE_ENABLED:'0'};const r=spawnSync(process.execPath,['server.mjs'],{env,encoding:'utf8',timeout:5000});assert.notEqual(r.status,0);assert.match(r.stderr,/Non-loopback bind is restricted/);const s=spawnSync(process.execPath,['server.mjs'],{env:{...env,SC3O_PRIVATE_DEPLOY:'1',SC3O_REQUIRE_RUNTIME:'1',IC3O_ROOT:'bad path'},encoding:'utf8',timeout:5000});assert.notEqual(s.status,0);assert.match(s.stderr,/absolute IC3O checkout/);});
test('private server health, origin guard, disabled live execution and persistent workspace',async t=>{const dir=await fs.mkdtemp(path.join(os.tmpdir(),'sc3o-deploy-test-'));t.after(()=>fs.rm(dir,{recursive:true,force:true}));const runtime=path.join(dir,'runtime');await fs.mkdir(runtime);await fs.writeFile(path.join(runtime,'runtime.mjs'),'export const load=()=>({});export const inspect=()=>({});export const run=()=>({output:{}});');const data=path.join(dir,'state'),port=await freePort(),origin=`http://127.0.0.1:${port}`;const env={...process.env,IC3O_ROOT:runtime,SC3O_DATA:data,SC3O_PORT:String(port),SC3O_BIND:'0.0.0.0',SC3O_PRIVATE_DEPLOY:'1',SC3O_REQUIRE_RUNTIME:'1',SC3O_LIVE_ENABLED:'0'};let child;
async function start(){child=spawn(process.execPath,['server.mjs'],{env,stdio:['ignore','ignore','pipe']});let err='';child.stderr.on('data',d=>err+=d);for(let i=0;i<100;i++){if(child.exitCode!==null)throw Error(err);try{const h=await req(port,'/healthz');if(h.status===200)return h.body;}catch{}await delay(30);}throw Error('server failed readiness '+err);}
try{const health=await start();assert.deepEqual(health,{ok:true,runtime:true,liveEnabled:false});assert.equal((await req(port,'/healthz',{headers:{Host:'evil.example'}})).status,403);const headers={'Content-Type':'application/json',Origin:origin};assert.equal((await req(port,'/api/projects',{method:'POST',headers:{...headers,Origin:'https://evil.example'},body:'{"template":"blank"}'})).status,403);const w=(await req(port,'/api/workspace')).body;const transfer=w.projects.find(p=>p.kind==='transfer');const live=await req(port,`/api/projects/${transfer.id}/run`,{method:'POST',headers,body:'{"live":true}'});assert.equal(live.status,400);assert.match(live.body.error,/disabled/);const created=await req(port,'/api/projects',{method:'POST',headers,body:'{"template":"blank"}'});assert.equal(created.status,201);await stop(child);await start();const persisted=(await req(port,'/api/workspace')).body;assert.ok(persisted.projects.some(p=>p.id===created.body.id));}finally{if(child)await stop(child);}});

test('public preview fails closed, protects workspace and requires exact HTTPS origin for writes',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'sc3o-public-test-'));
 const runtime=path.join(dir,'runtime');await fs.mkdir(runtime);await fs.writeFile(path.join(runtime,'runtime.mjs'),'export const load=()=>({});export const inspect=()=>({});export const run=()=>({output:{}});');
 const password='a'.repeat(64),passwordFile=path.join(dir,'password'),originFile=path.join(dir,'origin');
 await fs.writeFile(passwordFile,password,{mode:0o600});
 const port=await freePort(),host='preview.example.test',origin='https://'+host,auth='Basic '+Buffer.from('operator:'+password).toString('base64');
 const env={...process.env,IC3O_ROOT:runtime,SC3O_DATA:path.join(dir,'state'),SC3O_PORT:String(port),SC3O_BIND:'0.0.0.0',SC3O_PRIVATE_DEPLOY:'1',SC3O_REQUIRE_RUNTIME:'1',SC3O_LIVE_ENABLED:'0',SC3O_PUBLIC_MODE:'1',SC3O_PUBLIC_ORIGIN_FILE:originFile,SC3O_OPERATOR_PASSWORD_FILE:passwordFile};
 const child=spawn(process.execPath,['server.mjs'],{env,stdio:['ignore','ignore','pipe']});
 try{
  let ready=false;for(let i=0;i<100;i++){try{if((await req(port,'/healthz')).status===200){ready=true;break;}}catch{}await delay(30);}assert.ok(ready);
  assert.equal((await req(port,'/api/workspace',{headers:{Host:host,Authorization:auth}})).status,503);
  await fs.writeFile(originFile,origin);
  assert.equal((await req(port,'/api/workspace',{headers:{Host:host}})).status,401);
  assert.equal((await req(port,'/api/workspace',{headers:{Host:host,Authorization:'Basic '+Buffer.from('operator:wrong').toString('base64')}})).status,401);
  assert.equal((await req(port,'/api/workspace',{headers:{Host:'wrong.example',Authorization:auth}})).status,403);
  assert.equal((await req(port,'/api/workspace',{headers:{Host:host,Authorization:auth}})).status,200);
  const headers={Host:host,Authorization:auth,'Content-Type':'application/json'};
  assert.equal((await req(port,'/api/projects',{method:'POST',headers:{...headers,Origin:'https://wrong.example'},body:'{"template":"blank"}'})).status,403);
  assert.equal((await req(port,'/api/projects',{method:'POST',headers:{...headers,Origin:origin},body:'{"template":"blank"}'})).status,201);
 }finally{await stop(child);await fs.rm(dir,{recursive:true,force:true});}
});

test('anonymous demo serves fresh stock state and denies all server-side mutations',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'sc3o-demo-test-'));
 const runtime=path.join(dir,'runtime');await fs.mkdir(runtime);
 await fs.writeFile(path.join(runtime,'runtime.mjs'),"export const load=file=>({steps:file.endsWith('transfer.pep')?[{effect:true,ref:'boxlite-delivery.capability',native:'deliver'}]:[]});export const inspect=()=>({});export const run=()=>({output:{}});");
 const originFile=path.join(dir,'origin'),data=path.join(dir,'private-state'),port=await freePort(),host='demo.example.test',origin='https://'+host;
 await fs.mkdir(data);await fs.writeFile(path.join(data,'workspace.json'),'private sentinel');await fs.writeFile(originFile,origin);
 const env={...process.env,IC3O_ROOT:runtime,SC3O_DATA:data,SC3O_PORT:String(port),SC3O_BIND:'0.0.0.0',SC3O_PRIVATE_DEPLOY:'1',SC3O_REQUIRE_RUNTIME:'1',SC3O_LIVE_ENABLED:'0',SC3O_DEMO_MODE:'1',SC3O_PUBLIC_ORIGIN_FILE:originFile};
 const child=spawn(process.execPath,['server.mjs'],{env,stdio:['ignore','ignore','pipe']});
 try{
  let ready=false;for(let i=0;i<100;i++){try{if((await req(port,'/healthz')).status===200){ready=true;break;}}catch{}await delay(30);}assert.ok(ready);
  const w=await req(port,'/api/workspace',{headers:{Host:host}});assert.equal(w.status,200);assert.equal(w.body.demo,true);assert.equal(w.body.projects.length,2);
  const headers={Host:host,Origin:origin,'Content-Type':'application/json'};
  assert.equal((await req(port,'/api/projects',{method:'POST',headers,body:'{"template":"blank"}'})).status,405);
  const id=w.body.projects[0].id;
  assert.equal((await req(port,`/api/projects/${id}/run`,{method:'POST',headers,body:'{}'})).status,405);
  const order=await req(port,'/api/demo/order',{method:'POST',headers,body:'{"requested":2,"available":5,"unit_price":250}'});assert.equal(order.status,200);assert.equal(order.body.mode,'demo native · fixed order');
  for(const payload of [{requested:2,available:5,unit_price:250,files:{}},{requested:1000001,available:5,unit_price:250},{requested:2.5,available:5,unit_price:250}])assert.equal((await req(port,'/api/demo/order',{method:'POST',headers,body:JSON.stringify(payload)})).status,400);
  assert.equal((await req(port,'/api/demo/order',{method:'POST',headers:{...headers,Origin:'https://other.example'},body:'{"requested":2,"available":5,"unit_price":250}'})).status,403);
  assert.equal(await fs.readFile(path.join(data,'workspace.json'),'utf8'),'private sentinel');
 }finally{await stop(child);await fs.rm(dir,{recursive:true,force:true});}
});
