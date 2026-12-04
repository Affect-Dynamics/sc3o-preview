// Anonymous preview: private in-memory editor state, no server writes.
export function createDemoAPI(initial,{runOrder}={}){
 const state=structuredClone(initial), original=structuredClone(initial.projects);
 const examples=structuredClone(initial.examples);
 delete state.examples;
 const blank={name:'New pipeline',kind:'native',entry:'pep/main.pep',input:{value:1},files:{'pep/main.pep':'New pipeline\\n\\nIntake\\n    value: integer\\n\\nCapability\\n\\nOuttake\\n    value: integer\\n'}};
 // Convert literal escapes in the source above into native newlines.
 blank.files['pep/main.pep']=blank.files['pep/main.pep'].replaceAll('\\n','\n');
 const sameSource=(a,b)=>a.kind===b.kind&&a.entry===b.entry&&Object.keys(a.files).length===Object.keys(b.files).length&&Object.entries(a.files).every(([k,v])=>b.files[k]===v);
 const same=(a,b)=>sameSource(a,b)&&JSON.stringify(a.input)===JSON.stringify(b.input);
 return async function api(url,method='GET',data){
  if(method==='GET'&&url==='/api/workspace')return structuredClone(state);
  if(method==='POST'&&url==='/api/projects'){
   if(state.projects.length>=50)throw Error('Demo project limit reached');
   const src=data.template==='blank'?blank:original.find(p=>p.kind===(data.template==='order'?'native':'transfer'));
   if(!src||!['blank','order','transfer'].includes(data.template))throw Error('Unknown template');
   const p={...structuredClone(src),id:crypto.randomUUID()};state.projects.push(p);return structuredClone(p);
  }
  const m=url.match(/^\/api\/projects\/([a-f0-9-]+)(?:\/(inspect|run))?$/);
  if(!m)throw Error('Unsupported demo operation');
  const p=state.projects.find(x=>x.id===m[1]);if(!p)throw Error('Unknown project');
  if(method==='PUT'&&!m[2]){const next={...structuredClone(data),id:p.id};state.projects=state.projects.map(x=>x.id===p.id?next:x);return structuredClone(next);}
  if(method==='POST'&&m[2]){
   if(data?.live)throw Error('Live effects disabled in demo');
   const fixedOrder=original.find(x=>x.kind==='native'&&x.entry==='pep/order.pep'&&sameSource(p,x));
   const sample=original.find(x=>same(p,x));
   let result;
   if(fixedOrder&&runOrder&&m[2]==='run')result=await runOrder(structuredClone(p.input));
   else if(fixedOrder&&runOrder&&m[2]==='inspect')result=structuredClone(examples[fixedOrder.id].inspect);
   else if(sample){result=structuredClone(examples[sample.id][m[2]]);if(m[2]==='run')result.mode='demo replay · '+(result.mode||'native');}
   else throw Error('This public demo only replays or runs the included fixed examples. Export your edited pipeline to execute it in a trusted workspace.');
   if(m[2]==='run'){const run={...result,id:crypto.randomUUID(),projectId:p.id,projectName:p.name,at:new Date().toISOString()};state.runs.unshift(run);state.runs=state.runs.slice(0,20);return run;}
   return result;
  }
  throw Error('Unsupported demo operation');
 };
}
