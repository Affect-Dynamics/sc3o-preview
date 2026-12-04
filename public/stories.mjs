import {createContextStack} from './network-context.mjs';
import {renderNetwork,renderProperties,renderTrail,renderActions} from './network-view.mjs';
const $=id=>document.getElementById(id),NS='http://www.w3.org/2000/svg';
const svg=(tag,a={},text)=>{const e=document.createElementNS(NS,tag);for(const [k,v] of Object.entries(a))e.setAttribute(k,v);if(text!==undefined)e.textContent=text;return e;};
const node=(id,x,y,title,sub,kind='capability')=>({id,x,y,title,sub,kind});
const step=(title,body,active,edges=[],values={},evidence='',reject=[])=>({title,body,active,edges,values,evidence,reject});
const orderNodes=[node('input',55,205,'Customer order','INTAKE','intake'),node('require',325,65,'Admission','REQUIRE','effect'),node('allocate',325,205,'Allocation','NESTED PEP','nested'),node('stock',325,345,'Available stock','CONTEXT','intake'),node('total',620,115,'Total','MULTIPLY'),node('remaining',620,275,'Remaining','SUBTRACT'),node('guarantee',620,415,'Result checks','GUARANTEE','effect')];
const orderEdges=[['input','require'],['require','allocate'],['stock','allocate'],['allocate','total'],['allocate','remaining'],['total','guarantee'],['remaining','guarantee']];
const stories=[
 {name:'01 / A useful computation',mode:'LIVE NATIVE EXECUTION',input:{requested:8,available:5,unit_price:250},nodes:orderNodes,edges:orderEdges,steps:[
 step('A customer wants eight items','Only five are available. The request and stock count become explicit inputs, rather than something an AI has to infer.',['input','stock'],[],{input:'8 requested',stock:'5 available'}),
 step('Check before computing','The requirements reject negative quantities and prices before the computation proceeds.',['input','require','stock'],[0],{require:'Nonnegative inputs'}),
 step('A network inside a network','Allocation is itself a PEP. It selects the smaller of requested quantity and available stock, with its own contract.',['require','allocate','stock'],[1,2],{allocate:'5 allocated'}),
 step('Reuse ordinary capabilities','Multiplication calculates the cost. Subtraction calculates remaining stock. No language model is needed.',['allocate','total','remaining'],[3,4],{allocate:'5',total:'1,250 cents',remaining:'0 items'}),
 step('Check the result','Guarantees constrain the result before it is returned. The actual runtime receipt is displayed here.',['total','remaining','guarantee'],[5,6],{guarantee:'Check receipt'},'runtime')]},
 {name:'02 / Reject invalid work',mode:'LIVE NATIVE EXECUTION',input:{requested:-1,available:5,unit_price:250},nodes:orderNodes,edges:orderEdges,steps:[
 step('A request arrives with invalid data','A negative requested quantity enters the same network. Nothing about the computation has been redesigned.',['input','stock'],[],{input:'−1 requested',stock:'5 available'}),
 step('The contract stops it','The requirement is evaluated before allocation. Watch the downstream computation remain inactive.',['input','require'],[0],{require:'requested ≥ 0'},'runtime',['require']),
 step('No result is established','The rejected request produces no successful allocation or cost. The runtime error is the evidence, not a guessed answer.',['require'],[],{require:'Rejected'},'runtime',['require'])]},
 {name:'03 / Intelligence is optional',mode:'ILLUSTRATED EXPERIMENT REPLAY',nodes:[node('cli',55,85,'Infrastructure CLI','NON-GENERATIVE','intake'),node('codex',65,320,'Codex / chaz','GENERATIVE','nested'),node('probe',345,35,'Deployment probe','KNOWLEDGE'),node('mcp',395,210,'MCP execution','CAPABILITY'),node('node',620,355,'Node.js','DETERMINISTIC','intake'),node('digest',640,95,'Digest verification','CAPABILITY','nested')],edges:[['cli','probe'],['codex','mcp'],['probe','mcp'],['node','mcp'],['node','digest'],['mcp','digest']],steps:[
 step('Infrastructure establishes a record','A synthetic deployment probe is published into the Collective. The record is stored independently of any conversation.',['cli','probe'],[0],{probe:'0ced0e61'},'Observed probe ID: 0ced0e61-af27-4d13-b135-7f0560a82925'),
 step('An AI agent contributes','Codex retrieves the earlier probe and publishes a related capability record under the chaz credential.',['probe','codex','mcp'],[1,2],{mcp:'37559ac7'},'Observed capability ID: 37559ac7-a761-4dcd-a9e1-b2dd121e6271'),
 step('A participant with no model','A Node.js process retrieves Codex’s record and compares its local SHA-256 with the IC3O digest capability.',['node','mcp'],[3],{node:'Zero LLM calls'},'Computational agreement does not establish the truth of the assertion.'),
 step('The result becomes shared evidence','The deterministic process publishes a related record using its own credential. The relationship survives independently of either participant.',['node','mcp','digest'],[4,5],{digest:'fca717d3'},'Observed result ID: fca717d3-ee81-485a-ab8b-8b93691af1e0\nStatus: unreviewed')]},
 {name:'04 / Govern a physical effect',mode:'ILLUSTRATIVE SIMULATION',nodes:[node('azure',65,100,'Azure blob','SOURCE','intake'),node('digest',330,50,'Acquire + hash','INTAKE ADAPTER'),node('contract',355,225,'Size boundary','CONTRACT','effect'),node('box',650,155,'BoxLite','DELIVERY EFFECT','effect'),node('receipt',620,365,'Verified receipt','OUTTAKE','outtake')],edges:[['azure','digest'],['digest','contract'],['contract','box'],['box','receipt']],steps:[
 step('Acquire information','The source provides bytes. The intake adapter computes their digest and size. This example uses simulated data.',['azure','digest'],[0],{digest:'17 bytes'}),
 step('A contract guards delivery','The size must be nonnegative and within the requested limit. Guarantees must pass before the deferred delivery effect.',['digest','contract'],[1],{contract:'17 ≤ 1,048,576'}),
 step('Perform the effect','Only after the checks pass does the host delivery adapter send the bytes to the destination.',['contract','box'],[2],{box:'Simulated delivery'}),
 step('Verify what arrived','The receiving adapter reports a matching digest and byte count. This simulation makes no claim that a cloud transfer occurred.',['box','receipt'],[3],{receipt:'Digest matches'},'Simulated receipt · no external services contacted')]}
];
export function createStories({runOrder,openOrder}){
 let selected=0,at=0,timer=null,result=null,request=0,loaded=false,currentInput=null;
 const context=createContextStack({id:'story',title:'Example'});let selectedNode=null;
 const select=$('story-select');stories.forEach((s,i)=>{const o=document.createElement('option');o.value=i;o.textContent=s.name;select.append(o);});
 const stop=()=>{clearInterval(timer);timer=null;$('story-play').textContent='Play ▶';};
 function render(){
  const s=stories[selected],t=s.steps[at],c=$('story-canvas');
 $('story-inputs').hidden=!s.input;
 $('story-live-result').textContent=s.input?(result?(result.ok?'Actual result: '+JSON.stringify(result.output):'Rejected / unavailable: '+result.error):'Executing native network…'):'';c.replaceChildren();
  $('story-mode').textContent=s.mode+(s.input?' · guided sequence uses original sample inputs':'');$('story-step').textContent='STEP '+(at+1)+' / '+s.steps.length;$('story-title').textContent=t.title;$('story-body').textContent=t.body;
  $('story-evidence').textContent=t.evidence==='runtime'?(result?result.error?('Runtime rejected: '+result.error+'\n'+JSON.stringify(result.trace||[],null,2)):('Native output\n'+JSON.stringify(result.output,null,2)+'\n'+(result.trace||[]).length+' trace events'): 'Waiting for actual runtime receipt…'):t.evidence;
  $('story-editor').hidden=!s.input;$('story-prev').disabled=at===0;$('story-next').disabled=at===s.steps.length-1;
  const nested=context.current().id==='allocation';
  renderTrail($('story-trail'),context.trail(),i=>{context.jump(i);selectedNode=null;render();});
  if(nested){
   const nodes=[node('requested',85,105,'Requested','INTAKE','intake'),node('available',85,310,'Available','INTAKE','intake'),node('minimum',350,210,'Minimum','CAPABILITY'),node('allocation',640,210,'Allocation','OUTTAKE','outtake')];
   renderNetwork(c,{width:900,height:520,markerId:'story-arrow',nodes:nodes.map(n=>({...n,subtitle:n.sub,width:190,height:76,value:({requested:String(s.input.requested),available:String(s.input.available),minimum:'min(a, b)',allocation:s.input.requested<0?'Not executed':String(Math.min(s.input.requested,s.input.available))})[n.id]})),edges:[{from:'requested',to:'minimum'},{from:'available',to:'minimum'},{from:'minimum',to:'allocation'}]});
   $('story-title').textContent='Inside allocation';$('story-body').textContent='The nested PEP has its own Intake, capability and Outtake. Its requirements reject invalid quantities, and its guarantee constrains allocation to the minimum of the two inputs.';
   $('story-evidence').textContent='Illustrative decomposition of the native allocation PEP. Return to the parent to continue playback.';
  }else renderNetwork(c,{width:900,height:520,markerId:'story-arrow',nodes:s.nodes.map(n=>({...n,width:190,height:76,subtitle:n.sub,value:t.values[n.id],state:(t.active.includes(n.id)?'hot':'dim')+(t.reject.includes(n.id)?' reject':'')})),edges:s.edges.map(([from,to],i)=>({from,to,className:'story-wire'+(t.edges.includes(i)?' hot':''),directed:false})),onSelect:id=>{selectedNode=id;const n=s.nodes.find(n=>n.id===id);renderProperties($('story-selection'),{title:n.title,subtitle:n.sub,fields:t.values[id]?[{label:'CURRENT VALUE',value:t.values[id]}]:[],actions:id==='allocate'&&s.input?[{label:'Open nested network ↗',run:()=>{stop();context.enter({id:'allocation',title:'Allocation PEP'});render();}}]:[]});}});
  const progress=$('story-progress');progress.replaceChildren();s.steps.forEach((x,i)=>{const b=document.createElement('button');b.textContent=(i+1)+' · '+x.title;b.className=i===at?'active':'';b.onclick=()=>{stop();context.reset();$('story-selection').replaceChildren();at=i;render();};progress.append(b);});
 }
 async function load(){stop();context.reset();$('story-selection').replaceChildren();at=0;result=null;const id=++request,s=stories[selected];currentInput=s.input?{...s.input}:null;if(currentInput)for(const [k,v] of Object.entries(currentInput))$('story-inputs').elements[k].value=v;render();if(s.input){try{const r=await runOrder(currentInput);if(id===request){result=r;render();}}catch(e){if(id===request){result={error:'Execution unavailable: '+e.message};render();}}}}
 function advance(){context.reset();$('story-selection').replaceChildren();if(at<stories[selected].steps.length-1){at++;render();}else stop();}
 select.onchange=()=>{selected=Number(select.value);load();};$('story-restart').onclick=load;$('story-next').onclick=()=>{stop();advance();};$('story-prev').onclick=()=>{stop();context.reset();$('story-selection').replaceChildren();at=Math.max(0,at-1);render();};
 $('story-play').onclick=()=>{if(timer){stop();return;}context.reset();$('story-selection').replaceChildren();if(at===stories[selected].steps.length-1)at=0;render();$('story-play').textContent='Pause';timer=setInterval(advance,4200);};
 $('story-inputs').onsubmit=async e=>{e.preventDefault();stop();context.reset();currentInput=Object.fromEntries([...new FormData(e.target)].map(([k,v])=>[k,Number(v)]));const id=++request;result=null;$('story-live-result').textContent='Executing native network…';try{const r=await runOrder(currentInput);if(id===request){result=r;$('story-live-result').textContent=r.ok?'Actual result: '+JSON.stringify(r.output):'Rejected: '+r.error;}}catch(e){if(id===request){result={error:e.message};$('story-live-result').textContent='Execution unavailable: '+e.message;}}};
 $('story-editor').onclick=()=>{stop();openOrder(currentInput||stories[selected].input);};
 return {open(){if(!loaded){loaded=true;load();}else render();},leave:stop};
}
