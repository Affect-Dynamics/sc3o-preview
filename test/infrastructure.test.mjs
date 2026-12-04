import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {openInfrastructure,formatUID} from '../infrastructure.mjs';
import {createBoxliteProvider} from '../boxlite-provider.mjs';
async function until(fn){for(let i=0;i<100;i++){if(fn())return;await new Promise(r=>setTimeout(r,20));}throw Error('Job did not settle');}
test('one sequence spans types, failures, retirement and restart',async t=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'sc3o-infra-'));t.after(()=>fs.rm(dir,{recursive:true,force:true}));const file=path.join(dir,'infra.json');
 const provider={connected:true,async provision(s){if(s.type==='generative')throw Error('test failure');},async health(){},async stop(){},async execute(s,p){return {ok:true,serverUid:s.uid,output:p.input};}};
 let reg=await openInfrastructure(file,{provider});assert.equal(reg.lookup('P001').number,1);
 const [d,g,tr]=await Promise.all([reg.provision({type:'data'}),reg.provision({type:'generative'}),reg.provision({type:'transform'})]);assert.deepEqual([d.uid,g.uid,tr.uid],['D002','G003','T004']);
 await until(()=>reg.lookup(tr.uid).status==='ready'&&reg.lookup(g.uid).status==='failed'&&reg.lookup(d.uid).status==='ready');
 assert.equal((await reg.execute(d.uid,{input:{x:1}},{action:'run'})).serverUid,'D002');
 await assert.rejects(reg.execute(g.uid,{},{action:'run'}),/not ready/);
 await reg.retire(d.uid);await until(()=>reg.lookup(d.uid).status==='retired');
 await reg.addType({id:'analytics',prefix:'A',label:'Analytics'});await assert.rejects(reg.addType({id:'another',prefix:'A',label:'Another'}),/already exists/);
 reg=await openInfrastructure(file,{provider});assert.equal(reg.lookup(tr.uid).status,'unknown');
 const a=await reg.provision({type:'analytics'});assert.equal(a.uid,'A005');await until(()=>reg.lookup(a.uid).status==='ready');
 assert.equal(reg.snapshot().nextNumber,6);assert.equal(formatUID('D',1000),'D1000');
 await reg.refresh(tr.uid);await until(()=>reg.lookup(tr.uid).status==='ready');await assert.rejects(reg.retire('P001'),/cannot be modified/);
});
test('cloud adapter verifies identity and never passes API key in guest argv',async()=>{
 const calls=[],key='blk_live_example12345678',revision='a'.repeat(40),id='b'.repeat(36);
 const runner=async(bin,args,opts)=>{calls.push({args,env:opts.env});if(args[0]==='exec'&&args.at(-1)==='health')return {stdout:'SC3O_RESULT '+JSON.stringify({ok:true,uid:'D002',id,revision})+'\n'};if(args[0]==='exec'&&args.includes('run'))return {stdout:'SC3O_RESULT '+JSON.stringify({ok:true,serverUid:'D002',serverId:id,output:{value:2}})+'\n'};return {stdout:''};};
 const p=createBoxliteProvider({revision,runner,env:{PATH:'/bin',AZURE_BLOB_URL:'private-secret',BOXLITE_CONTEXT:'unrelated'}});await p.connect(key);
 const s={id,uid:'D002',box:'sc3o-test-d002',cpus:0.5,memory:512};await p.provision(s);assert.equal((await p.execute(s,{input:{value:2}},{action:'run'})).output.value,2);
 assert.ok(calls.every(c=>!c.args.join(' ').includes(key)&&!c.env.AZURE_BLOB_URL&&c.env.BOXLITE_REST_URL==='https://api.boxlite.ai'));assert.ok(calls.some(c=>c.args.includes('--inbound')&&c.args.includes('disabled')));await p.stop(s);
});
