// Declarative operation discovery. Availability is not authority or a claim of live access.
const planned=(id,name,category,operations)=>({id,name,category,operations:operations.map(name=>({name,status:'planned',description:'Adapter not implemented in this preview.'}))});
export const integrations=[
 {id:'azure',name:'Azure Blob Storage',category:'Storage',operations:[{name:'Read object',status:'template',template:'transfer',description:'Host intake adapter: bounded read and SHA-256; live requires host configuration.'},{name:'List objects',status:'planned'},{name:'Write object',status:'planned'}]},
 {id:'boxlite',name:'BoxLite',category:'Infrastructure',operations:[{name:'Deliver verified bytes',status:'template',template:'transfer',ref:'boxlite-delivery.capability',description:'Deferred delivery in transfer template; simulated by default.'},{name:'Provision server',status:'workspace',page:'environments',description:'Existing authenticated infrastructure controls.'},{name:'Check server',status:'workspace',page:'environments'}]},
 {id:'mcp',name:'MCP / Collective',category:'Communication',operations:[{name:'Inspect establishment',status:'workspace',page:'collective',description:'Read-only host-configured Collective connection.'},{name:'Read fixed MCP tool response',status:'source',kind:'host',filter:'mcp'}]},
 planned('s3','Amazon S3','Storage',['Read object','List objects','Write object']),
 {id:'fs',name:'Filesystem',category:'Storage',operations:[{name:'Upload JSON file',status:'source',kind:'json'},{name:'Upload CSV file',status:'source',kind:'csv'},{name:'Read configured host file',status:'source',kind:'host',filter:'file-'}]},
 {id:'http',name:'HTTP / REST',category:'Communication',operations:[{name:'Read JSON / CSV endpoint',status:'source',kind:'host',filter:'http-'},{name:'POST request',status:'planned'}]},
 planned('webhook','Webhooks','Communication',['Receive event','Publish event']),
 planned('sftp','SFTP','Storage',['Download file','Upload file']),
 planned('docker','Docker','Infrastructure',['Run container','Inspect container']),
 planned('ssh','SSH','Infrastructure',['Execute command']),
 {id:'sqlite',name:'SQLite',category:'Data',operations:[{name:'Select rows',status:'source',kind:'host',filter:'sqlite'},{name:'Insert rows',status:'planned'}]},
 planned('postgres','PostgreSQL','Data',['Query','Execute transaction']),
 {id:'csv',name:'CSV / JSON',category:'Data',operations:[{name:'Add CSV source',status:'source',kind:'csv'},{name:'Add JSON source',status:'source',kind:'json'},{name:'Try multi-source application',status:'template',template:'multi'}]},
 planned('github','GitHub','Development',['Read repository','Read issue','Publish status']),
 planned('gitlab','GitLab','Development',['Read merge request','Read pipeline']),
 planned('sheets','Google Sheets','Business',['Read range','Append rows']),
 planned('trello','Trello','Business',['List cards','Create card']),
 planned('slack','Slack','Business',['Read channel','Send message']),
 planned('discord','Discord','Business',['Read channel','Send message']),
 planned('drive','Google Drive','Business',['Read file','List files']),
 planned('openai','OpenAI','Intelligence',['Generate response','Extract structured data']),
 planned('anthropic','Anthropic','Intelligence',['Generate response']),
 planned('jev','Jev','Intelligence',['Resolve context','Rank candidates'])
];
export function resolveTools({items=[],query='',sourceType=null,fromPort=false,connections={}}={}){
 const specs=new Map(items.map(s=>[s.ref,s])),q=query.trim().toLowerCase(),match=(...parts)=>!q||parts.join(' ').toLowerCase().includes(q);
 const compatible=s=>!fromPort||s.inputs.some(f=>f.type===sourceType);
 const native=items.filter(s=>!integrations.some(p=>p.operations.some(o=>o.ref===s.ref))).filter(s=>compatible(s)&&match('Native IC3O',s.ref)).map(s=>({name:s.ref,ref:s.ref,status:'insert',description:s.effect?'Deferred effect':'Typed native operation',signature:s.inputs.map(f=>f.name+': '+f.type).join(', ')+' → '+(s.effect?'effect':s.output.type)}));
 const result=native.length?[{id:'native',name:'Native IC3O',category:'Computation',operations:native}]:[];
 for(const p of integrations){const ops=p.operations.flatMap(o=>{const s=specs.get(o.ref);let next=s&&compatible(s)?{...o,status:'insert',signature:s.inputs.map(f=>f.name+': '+f.type).join(', ')+' → effect'}:o;if(fromPort&&next.status!=='insert')return [];return match(p.name,p.category,o.name,o.description||'')?[next]:[];});if(ops.length)result.push({...p,operations:ops,configured:p.id==='azure'?connections.azure?.configured:p.id==='boxlite'?connections.boxlite?.configured:undefined});}
 return result;
}
export function renderToolbox(container,{groups,onInsert,onOpenTemplate,onNavigate,onSource=()=>{}}){
 const el=(tag,t,cls)=>{const e=document.createElement(tag);if(t!==undefined)e.textContent=t;if(cls)e.className=cls;return e;};
 const open=new Set([...container.querySelectorAll('details[open]')].map(e=>e.dataset.provider));container.replaceChildren();const categories=new Map();
 for(const g of groups){if(!categories.has(g.category))categories.set(g.category,[]);categories.get(g.category).push(g);}
 for(const [category,providers] of categories){container.append(el('div',category.toUpperCase(),'tool-category'));for(const p of providers){const d=el('details',undefined,'tool-provider');d.dataset.provider=p.id;d.open=p.id==='native'||open.has(p.id)||groups.length===1;const summary=el('summary',p.name);summary.append(el('span',String(p.operations.length),'tool-count'));d.append(summary);if(p.configured!==undefined)d.append(el('p',p.configured?'Host configured (not verified)':'Host not configured','tool-description'));for(const o of p.operations){const row=el('div',undefined,'tool-operation');const b=el('button',o.name);b.type='button';b.disabled=o.status==='planned';b.dataset.toolAction=o.status;b.onclick=()=>{if(o.status==='insert')onInsert(o.ref);if(o.status==='template')onOpenTemplate(o.template);if(o.status==='workspace')onNavigate(o.page);if(o.status==='source')onSource(o);};const label={insert:'Add node',template:'Open example',workspace:'Open controls',source:'Add Intake source',planned:'Not implemented'}[o.status];row.append(b,el('span',label,'tool-state'));if(o.signature)row.append(el('p',o.signature,'tool-signature'));if(o.description)row.append(el('p',o.description,'tool-description'));d.append(row);}container.append(d);}}
 if(!groups.length)container.append(el('p','No matching tools.','empty'));
}
