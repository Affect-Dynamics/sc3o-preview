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
