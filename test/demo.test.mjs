import test from 'node:test';
import assert from 'node:assert/strict';
import {createDemoAPI} from '../public/demo-api.mjs';
import {fresh} from '../templates.mjs';
test('demo edits are isolated and only original examples replay',async()=>{
 const p={id:'abc123',...fresh('order')};
 const seed={demo:true,projects:[p],runs:[],examples:{[p.id]:{inspect:{ok:true},run:{ok:true,mode:'native',output:{allocation:5,total:1250,remaining:0}}}}};
 const a=createDemoAPI(seed),b=createDemoAPI(seed);
 assert.equal((await a('/api/projects/abc123/run','POST',{live:false})).output.total,1250);
 const changed=structuredClone(p);changed.input.requested=1;
 await a('/api/projects/abc123','PUT',changed);
 await assert.rejects(a('/api/projects/abc123/run','POST',{}),/only replays/);
 await assert.rejects(b('/api/projects/abc123/run','POST',{live:true}),/disabled/);
 assert.equal((await b('/api/workspace')).projects[0].input.requested,8);
 assert.equal((await b('/api/workspace')).runs.length,0);
 const blank=await b('/api/projects','POST',{template:'blank'});assert.match(blank.files[blank.entry],/\nIntake\n/);
});

test('fixed order supports a real bounded-input transport, but edited source never reaches it',async()=>{
 const p={id:'abc123',...fresh('order')},seed={demo:true,projects:[p],runs:[],examples:{[p.id]:{inspect:{ok:true},run:{ok:true,mode:'native'}}}};
 let calls=0;const api=createDemoAPI(seed,{runOrder:async input=>{calls++;assert.deepEqual(Object.keys(input).sort(),['available','requested','unit_price']);return {ok:true,mode:'demo native · fixed order',output:{allocation:Math.min(input.requested,input.available)}};}});
 const q=structuredClone(p);q.input.requested=2;
 await api('/api/projects/abc123','PUT',q);
 const run=await api('/api/projects/abc123/run','POST',{live:false});assert.equal(run.output.allocation,2);assert.equal(run.mode,'demo native · fixed order');
 q.files[q.entry]+='\n';await api('/api/projects/abc123','PUT',q);await assert.rejects(api('/api/projects/abc123/run','POST',{}),/fixed examples/);assert.equal(calls,1);
});
