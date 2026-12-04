// Host boundaries are presentation context, not fabricated executable PEP nodes.
export function hostProjection({project,entry,graph,positions,nodeWidth=210,live=false,connections={}}){
 if(!graph||!positions['@intake'])return {nodes:[],edges:[]};
 const transfer=project.kind==='transfer'&&entry===project.entry;
 const intake=positions['@intake'],nodes=[],edges=[];
 const W=190,H=82;
 const add=(id,x,y,title,subtitle,detail,kind,action)=>{const n={id,x,y,width:W,height:H,title,subtitle,detail,kind,action};nodes.push(n);return n;};
 const edge=(from,to,label)=>edges.push({from,to,label});
 if(transfer){
  add('host:source',intake.x,intake.y-126,live?'Azure Blob Storage':'Simulated Azure blob',live?'HOST READ':'SAMPLE BYTES',live?'Configured source':'No cloud read','intake','connections');
  const effect=graph.steps.find(s=>s.ref==='boxlite-delivery.capability');
  const p=effect&&positions[effect.id];
  if(p){add('host:destination',p.x,p.y+156,live?'BoxLite':'Simulated BoxLite','DEFERRED DELIVERY',live?(connections.boxlite?.box||'Configured box'):'No cloud write','effect','connections');edge(effect.id,'host:destination','After guarantees');}
  edge('host:source','@intake','digest · size');
 }
 const bindings=project.intakeBindings||{},groups=new Map();if(!transfer)for(const f of graph.inputs){const b=bindings[f.name];if(!b)continue;const key=b.kind+':'+b.source;if(!groups.has(key))groups.set(key,[]);groups.get(key).push(f.name);}
 let i=0;for(const [key,names] of groups){add('host:binding:'+key,intake.x-236,intake.y-116*(++i),key.split(':')[1],key.startsWith('host:')?'HOST SOURCE':'INLINE SOURCE',names.join(' · '),'intake','invocation');edge('host:binding:'+key,'@intake',names.join(' · '));}
 const fields=graph.inputs.filter(f=>(!transfer||!['digest','size'].includes(f.name))&&!Object.hasOwn(bindings,f.name));
 if(fields.length){add('host:input',intake.x-236,intake.y+10,'Invocation','USER INPUT',fields.map(f=>f.name).join(' · '),'intake','invocation');edge('host:input','@intake',fields.map(f=>f.name).join(' · '));}
 return {nodes,edges};
}
