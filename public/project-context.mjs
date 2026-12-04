// Resolve the application surface from the selected project, not its navigation route.
export function projectContext(project,workspace,placement){
 const c=workspace.connections,transfer=project.kind==='transfer',uid=placement||project.serverUid||'P001',server=workspace.infrastructure?.servers?.find(s=>s.uid===uid);
 const resources=[{id:'runtime',symbol:'IC',title:'IC3O runtime',description:'Native execution',status:c.runtime.configured?'Configured':'Not configured'}];
 if(transfer)resources.push({id:'azure',symbol:'AZ',title:'Azure Blob Storage',description:'Source · '+c.azure.mode,status:c.azure.configured?'Configured':'Simulation only'},{id:'boxlite',symbol:'BL',title:'BoxLite',description:'Destination · '+(c.boxlite.box||c.boxlite.context),status:c.boxlite.configured?'Configured':'Simulation only'});
 return {transfer,resources,uid,serverStatus:server?.status||'Unknown',runs:(workspace.runs||[]).filter(r=>r.projectId===project.id),liveAvailable:transfer&&uid==='P001'&&c.liveEnabled!==false&&c.azure.configured&&c.boxlite.configured&&!workspace.demo};
}
export function receiptContext(result){return {fields:Object.entries(result?.output||{}).map(([label,value])=>({label,value:typeof value==='object'?JSON.stringify(value):String(value)})),events:[...(result?.hostTrace||[]).filter(x=>x.kind==='Intake adapter'),...(result?.trace||[]),...(result?.hostTrace||[]).filter(x=>x.kind!=='Intake adapter')],status:!result?'Not executed':result.ok?'Passed':'Rejected'};}
