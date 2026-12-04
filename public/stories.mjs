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
 let selected=0,at=0,timer=null,result=null,request=0,loaded=false;
 const select=$('story-select');stories.forEach((s,i)=>{const o=document.createElement('option');o.value=i;o.textContent=s.name;select.append(o);});
 const stop=()=>{clearInterval(timer);timer=null;$('story-play').textContent='Play ▶';};
 function render(){
  const s=stories[selected],t=s.steps[at],c=$('story-canvas');c.replaceChildren();
  $('story-mode').textContent=s.mode;$('story-step').textContent='STEP '+(at+1)+' / '+s.steps.length;$('story-title').textContent=t.title;$('story-body').textContent=t.body;
  $('story-evidence').textContent=t.evidence==='runtime'?(result?result.error?('Runtime rejected: '+result.error+'\n'+JSON.stringify(result.trace||[],null,2)):('Native output\n'+JSON.stringify(result.output,null,2)+'\n'+(result.trace||[]).length+' trace events'): 'Waiting for actual runtime receipt…'):t.evidence;
  $('story-editor').hidden=!s.input;$('story-prev').disabled=at===0;$('story-next').disabled=at===s.steps.length-1;
  const pos=new Map(s.nodes.map(n=>[n.id,n])),W=190,H=76;
  s.edges.forEach(([a,b],i)=>{const p=pos.get(a),q=pos.get(b),dx=q.x-p.x,dy=q.y-p.y,scale=Math.min(W/2/Math.max(.01,Math.abs(dx)),H/2/Math.max(.01,Math.abs(dy)));const x=p.x+W/2+dx*scale,y=p.y+H/2+dy*scale,X=q.x+W/2-dx*scale,Y=q.y+H/2-dy*scale;const hot=t.edges.includes(i);c.append(svg('path',{d:'M'+x+' '+y+' Q'+((x+X)/2-dy*.09)+' '+((y+Y)/2+dx*.09)+' '+X+' '+Y,class:'story-wire'+(hot?' hot':'')}));});
  for(const n of s.nodes){const hot=t.active.includes(n.id),g=svg('g',{class:'graph-node story-node '+n.kind+(hot?' hot':' dim')+(t.reject.includes(n.id)?' reject':''),transform:'translate('+n.x+' '+n.y+')'});g.append(svg('rect',{width:W,height:H,class:'node-body'}),svg('rect',{width:W,height:30,class:'node-head'}),svg('rect',{width:5,height:30,class:'node-accent'}),svg('text',{x:12,y:20,class:'node-title'},n.title),svg('text',{x:12,y:44,class:'node-sub'},n.sub),svg('text',{x:12,y:64,class:'story-value'},t.values[n.id]||''));c.append(g);}
  const progress=$('story-progress');progress.replaceChildren();s.steps.forEach((x,i)=>{const b=document.createElement('button');b.textContent=(i+1)+' · '+x.title;b.className=i===at?'active':'';b.onclick=()=>{stop();at=i;render();};progress.append(b);});
 }
 async function load(){stop();at=0;result=null;const id=++request,s=stories[selected];render();if(s.input){try{const r=await runOrder(s.input);if(id===request){result=r;render();}}catch(e){if(id===request){result={error:'Execution unavailable: '+e.message};render();}}}}
 function advance(){if(at<stories[selected].steps.length-1){at++;render();}else stop();}
 select.onchange=()=>{selected=Number(select.value);load();};$('story-restart').onclick=load;$('story-next').onclick=()=>{stop();advance();};$('story-prev').onclick=()=>{stop();at=Math.max(0,at-1);render();};
 $('story-play').onclick=()=>{if(timer){stop();return;}if(at===stories[selected].steps.length-1)at=0;render();$('story-play').textContent='Pause';timer=setInterval(advance,4200);};
 $('story-editor').onclick=()=>{stop();openOrder(stories[selected].input);};
 return {open(){if(!loaded){loaded=true;load();}else render();},leave:stop};
}
