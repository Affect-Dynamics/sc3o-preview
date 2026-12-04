import {parseCSV} from './intake-model.mjs';
import {renderIntake} from './intake-ui.mjs';
import {projectContext,receiptContext} from './project-context.mjs';
import {createStories} from './stories.mjs';
import {createCollectiveView} from './collective-ui.mjs';
import {createGraphEditor} from './graph-ui.mjs';
import {createDemoAPI} from './demo-api.mjs';
let demoAPI=null;
const $=id=>document.getElementById(id);const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
let workspace,project,file,lastResult,busy=false,dirty=false,activeDock=null;
const invocation=document.querySelector('.invocation');$('project-invocation-slot').append(invocation);invocation.hidden=false;
$('toggle-project-panel').onclick=()=>{const side=document.querySelector('.project-side');side.hidden=!side.hidden;$('toggle-project-panel').setAttribute('aria-expanded',String(!side.hidden));$('graph-fit').click();};
const graph=createGraphEditor({getConnections:()=>workspace?.connections||{},getHostContext:()=>({live:!!$('live').checked,connections:workspace?.connections||{}}),onHostSelect:(action,id)=>{document.querySelector('.project-side').hidden=false;$('toggle-project-panel').setAttribute('aria-expanded','true');const panel=action==='invocation'?$('project-invocation-slot'):$('project-dependencies');panel.scrollIntoView({block:'nearest'});panel.classList.add('context-focus');setTimeout(()=>panel.classList.remove('context-focus'),1400);},onSource:openSourceTool,onOpenTemplate:kind=>{if(kind==='multi'&&workspace.demo)return notice('Multi-source projects require a local workspace.',true);startExample(kind);},onNavigate:page,onApply(scope,src){project.files[scope]=src;if(file===scope)$('source').value=src;mark();notice('Graph compiled to native source. Validate before running.');},onOpen(name,source=true){if(graph.pending()){notice('Apply or discard graph edits first.',true);return;}project.files[file]=$('source').value;showFile(name);if(source)dock('source');},onError(message){notice(message,true);}});
function dock(name){activeDock=name;document.querySelector('.workbench').hidden=name!=='source';document.querySelector('.editor').hidden=name!=='source';document.querySelector('.trace-panel').hidden=name!=='trace';$('close-dock').hidden=!name;document.querySelectorAll('[data-dock]').forEach(b=>b.classList.toggle('active',b.dataset.dock===name));}
for(const b of document.querySelectorAll('[data-dock]'))b.onclick=()=>dock(activeDock===b.dataset.dock?null:b.dataset.dock);$('close-dock').onclick=()=>dock(null);
async function remoteAPI(url,method='GET',data){const r=await fetch(url,{method,...(data!==undefined?{headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}:{})});const result=await r.json();if(!r.ok)throw Error(result.error||`HTTP ${r.status}`);return result;}
async function api(url,method='GET',data){return demoAPI?demoAPI(url,method,data):remoteAPI(url,method,data);}
let noticeTimer;function notice(message,error=false){clearTimeout(noticeTimer);$('notice').hidden=false;$('notice').textContent=message;$('notice').className=error?'error':'';if(!error)noticeTimer=setTimeout(clearNotice,3500);}
function clearNotice(){$('notice').hidden=true;}
function mark(){dirty=true;$('save').textContent='Save *';}
function capture(){if(!project)return;if(graph.pending())graph.apply();project.name=$('project-name').value;project.files[file]=$('source').value;project.input=JSON.parse($('input').value);project.serverUid=$('server-placement').value||'P001';}
const collectiveView=createCollectiveView({api:remoteAPI});
const stories=createStories({runOrder:async input=>{if(workspace.demo)return remoteAPI('/api/demo/order','POST',input);return remoteAPI('/api/examples/order','POST',input);},openOrder:input=>startExample('order',input)});
function page(name){stories.leave();$('projects-menu').open=false;document.querySelectorAll('.page').forEach(p=>p.hidden=p.id!==name);document.querySelectorAll('#nav button').forEach(b=>b.classList.toggle('active',b.dataset.page===name));if(name==='pipelines')$('graph-fit').click();if(name==='collective')collectiveView.open();if(name==='examples')stories.open();}
function projectList(){const list=$('project-list');list.replaceChildren();for(const p of workspace.projects){const b=el('button',p.name,p.id===project?.id?'active':'');b.onclick=()=>{if(busy)return;if((dirty||graph.pending())&&!confirm('Discard unsaved edits?'))return;openProject(p);page('pipelines');};list.append(b);}}
function openProject(p){$('source-preview-panel').hidden=true;project=structuredClone(p);renderPlacement(project.serverUid||'P001');file=project.entry;dirty=false;lastResult=null;$('save').textContent='Save';$('project-name').value=project.name;$('project-meta').textContent=`${project.kind==='transfer'?'Host integration template':'Native IC3O project'} · ${Object.keys(project.files).length} files`;$('input').value=JSON.stringify(project.input,null,2);$('transfer-options').hidden=project.kind!=='transfer';$('live').checked=false;$('live').disabled=workspace.connections?.liveEnabled===false||$('server-placement').value!=='P001';$('transfer-mode-note').textContent=$('live').disabled?(workspace.demo?'Public demo: recorded simulated transfer only.':'Live cloud effects are disabled in this private deployment. Simulated transfer is available.'):'Use configured Azure + BoxLite (live)';showFile(file);renderProjectPanels();renderResult(workspace.runs?.find(r=>r.projectId===p.id)||null);projectList();dock(null);}
function showFile(name){file=name;$('source').value=project.files[file];$('file-name').textContent=file;$('entry-label').textContent='ENTRY: '+project.entry;$('set-entry').hidden=!file.startsWith('pep/')||file===project.entry;$('delete-file').hidden=file===project.entry;const tabs=$('file-tabs');tabs.replaceChildren();for(const f of Object.keys(project.files)){const b=el('button',f.split('/').at(-1),f===file?'active':'');b.title=f;b.onclick=()=>{if(graph.pending())return notice('Apply or discard graph edits first.',true);project.files[file]=$('source').value;showFile(f);};tabs.append(b);}drawFlow();}
function drawFlow(){if(!project)return;const scope=file.startsWith('pep/')?file:project.entry;graph.reset(project,scope===file?$('source').value:project.files[scope],scope);}
async function save(){capture();const p=await api('/api/projects/'+project.id,'PUT',project);workspace.projects=workspace.projects.map(x=>x.id===p.id?p:x);project=structuredClone(p);dirty=false;$('save').textContent='Save';projectList();return p;}
function renderResult(r){lastResult=r;renderProjectOutput(r);$('result').textContent=r?JSON.stringify(r.ok?(r.output??r.inspection):{error:r.error,output:r.output},null,2):'Run a pipeline to see its output.';$('run-status').textContent=r?(r.ok?(r.mode?`PASS · ${r.mode}`:'VALID'):'FAIL'):'Not executed';$('run-status').className=r?(r.ok?'ok':'fail'):'muted';const trace=$('trace');trace.replaceChildren();const records=[...(r?.hostTrace||[]).filter(x=>x.kind==='Intake adapter'),...(r?.trace||[]),...(r?.hostTrace||[]).filter(x=>x.kind!=='Intake adapter')];$('trace-count').textContent=String(records.length);for(const t of records){const row=el('div',undefined,'trace-row');row.append(el('span',t.kind||'Record','type'));const detail=el('details');detail.append(el('summary',t.rule||t.path||t.service||'Details'),el('pre',JSON.stringify(t,null,2)));row.append(detail,el('span',t.passed===false?'FAIL':'PASS',t.passed===false?'fail':'ok'));trace.append(row);}if(!records.length)trace.append(el('p','No execution records. Validate or run a pipeline.','empty'));}
async function perform(action){if(busy)return;const live=action==='run'&&project.kind==='transfer'&&$('live').checked;if(live&&!confirm('Read the configured Azure blob and send its bytes to your configured BoxLite box?'))return;busy=true;for(const id of ['save','inspect','run','new-project'])$(id).disabled=true;try{clearNotice();await save();notice(workspace.demo&&project.kind==='transfer'?'Loading recorded sample result…':action==='run'?'Executing pipeline…':'Validating native definition…');const r=await api(`/api/projects/${project.id}/${action}`,'POST',{live});renderResult(r);if(action==='run'){document.querySelector('.project-side').hidden=false;$('toggle-project-panel').setAttribute('aria-expanded','true');dock(null);}else dock('trace');notice(r.ok?(workspace.demo&&r.mode?.startsWith('demo replay')?'Recorded sample result loaded.':workspace.demo&&action==='inspect'?'Recorded sample inspection loaded.':action==='run'?'Execution completed.':'Native definition validated.'):r.error,!r.ok);if(action==='run'){workspace=await api('/api/workspace');renderResources();renderPlacement(project.serverUid||'P001');renderProjectPanels();}}catch(e){notice(e.message,true);}finally{busy=false;for(const id of ['save','inspect','run','new-project'])$(id).disabled=false;}}
function resource(parent,symbol,title,desc,status,click){const r=el('div',undefined,'resource');r.append(el('div',symbol,'symbol'));const c=el('div',undefined,'content');c.append(el('h3',title),el('p',desc));r.append(c,el('span',status,'muted'));if(click){const b=el('button','Inspect');b.onclick=click;r.append(b);}parent.append(r);}
function renderProjectOutput(r){const model=receiptContext(r),out=$('project-output');out.replaceChildren();for(const f of model.fields){const v=el('div',undefined,'output-value');v.append(el('small',f.label),el('strong',f.value));out.append(v);}}
function renderProjectPanels(){if(!project||!workspace)return;const ctx=projectContext(project,workspace,$('server-placement').value);const deps=$('project-dependencies');deps.replaceChildren();for(const r of ctx.resources)resource(deps,r.symbol,r.title,r.description,r.status);$('project-placement').textContent='Execution: '+ctx.uid+' · '+ctx.serverStatus;$('project-configure').hidden=!!workspace.demo;const history=$('project-runs');history.replaceChildren();for(const r of ctx.runs.slice(0,4)){const b=el('button',(r.ok?'PASS':'FAIL')+' · '+(r.at||'Execution')+' · '+(r.mode||'native'),'project-run');b.onclick=()=>{renderResult(r);dock('trace');};history.append(b);}if(!ctx.runs.length)history.append(el('p','No executions yet.','empty'));renderFields();renderIntakePanel();}
function openSourceTool(op){
 if(workspace.demo||project.kind!=='native')return notice('Select a native project in a local workspace first.',true);
 document.querySelector('.project-side').hidden=false;$('toggle-project-panel').setAttribute('aria-expanded','true');
 const panel=$('source-preview-panel'),controls=$('source-preview-controls'),out=$('source-preview-result');panel.hidden=false;controls.replaceChildren();out.textContent='Select a source to inspect its data.';
 if(op.kind==='host'){
  const options=(workspace.intakeCatalog||[]).filter(s=>s.kind.startsWith(op.filter||''));const pick=el('select');for(const s of options){const o=el('option',s.id+' · '+s.kind);o.value=s.id;pick.append(o);}const b=el('button','Read source');b.disabled=!options.length;b.onclick=async()=>{out.textContent='Reading…';try{const r=await remoteAPI('/api/intake/preview?id='+encodeURIComponent(pick.value));out.textContent=JSON.stringify(r.data,null,2);}catch(e){out.textContent=e.message;}};controls.append(pick,b);if(!options.length)out.textContent='Configure a named '+op.filter+' source in .env, then restart.';
 }else{
  const all=project.intakeSources??={};let i=1;while(Object.hasOwn(all,'source'+i))i++;const id='source'+i;all[id]={kind:op.kind,text:op.kind==='csv'?'value\n250':'{"value":250}'};mark();renderIntakePanel();const b=el('button','Preview '+id);b.onclick=()=>{try{const s=all[id];out.textContent=JSON.stringify(s.kind==='csv'?parseCSV(s.text):JSON.parse(s.text),null,2);}catch(e){out.textContent=e.message;}};controls.append(b);b.click();
 }
 panel.scrollIntoView({block:'nearest'});
}
$('source-preview-close').onclick=()=>$('source-preview-panel').hidden=true;
function renderIntakePanel(){renderIntake($('intake-sources-panel'),{project,catalog:workspace.intakeCatalog||[],demo:workspace.demo,onChange(){mark();renderIntakePanel();renderFields();graph.refreshContext();}});}
function renderFields(){const target=$('project-fields');target.replaceChildren();let input;try{input=JSON.parse($('input').value);}catch{return;}for(const [key,value] of Object.entries(input)){if(Object.hasOwn(project?.intakeBindings||{},key))continue;if(!['number','string','boolean'].includes(typeof value))continue;const l=el('label',key.replaceAll('_',' ')),f=el('input');f.type=typeof value==='number'?'number':typeof value==='boolean'?'checkbox':'text';if(f.type==='checkbox')f.checked=value;else f.value=String(value);f.oninput=()=>{let next;try{next=JSON.parse($('input').value);}catch{return;}next[key]=f.type==='checkbox'?f.checked:f.type==='number'?Number(f.value):f.value;$('input').value=JSON.stringify(next,null,2);mark();};l.append(f);target.append(l);}}
$('project-configure').onclick=()=>page('connections');
function renderResources(){const c=$('connection-list'),e=$('environment-list'),h=$('history');c.replaceChildren();e.replaceChildren();h.replaceChildren();const s=workspace.connections;resource(c,'AZ','Azure Blob Storage',s.azure.mode,s.azure.configured?'Configured':'Not configured');resource(c,'BL','BoxLite CLI',s.boxlite.context,s.boxlite.configured?'Configured':'Not configured');resource(c,'IC','IC3O runtime','External native runtime checkout',s.runtime.configured?'Configured':'Not configured');renderInfrastructure();if(!workspace.runs.length)h.append(el('p','No executions yet.','empty'));for(const r of workspace.runs)resource(h,'≋',r.projectName,`${r.at} · ${r.mode||'native / validation failure'}`,r.ok?'PASS':'FAIL',()=>{$('history-detail').hidden=false;$('history-detail').textContent=JSON.stringify(r,null,2);});}
function renderPlacement(selected=$('server-placement').value||'P001'){
 const select=$('server-placement'),infra=workspace?.infrastructure;
 const servers=infra?.servers||[{uid:'P001',type:'primary',status:'ready'}];
 select.replaceChildren();
 for(const s of servers.filter(s=>s.uid==='P001'||(s.status==='ready'&&infra?.connected)||s.uid===selected)){
  const o=el('option',s.uid+' · '+(infra?.types?.find(t=>t.id===s.type)?.label||s.type)+(s.status==='ready'?'':' ('+s.status+')'));o.value=s.uid;select.append(o);
 }
 if(![...select.options].some(o=>o.value===selected)){const o=el('option',selected+' · unavailable');o.value=selected;select.append(o);}
 select.value=selected;select.disabled=!!workspace?.demo;
 if(project){$('live').disabled=workspace.connections?.liveEnabled===false||selected!=='P001';if($('live').disabled)$('live').checked=false;}
}
function renderInfrastructure(){
 const infra=workspace.infrastructure,container=$('environment-list');container.replaceChildren();if(!infra)return;
 const types=new Map(infra.types.map(t=>[t.id,t.label]));
 for(const s of infra.servers){
  const row=el('div',undefined,'resource'),content=el('div',undefined,'content');
  content.append(el('h3',types.get(s.type)||s.type),el('p',s.uid==='P001'?'Default execution and provisioning environment':s.provider+' · '+s.cpus+' vCPU · '+s.memory+' MiB'+(s.error?' · '+s.error:'')));
  row.append(el('div',s.uid,'server-id'),content,el('span',s.status,'muted'));
  if(!workspace.demo&&s.uid!=='P001'&&s.status!=='retired'&&!['provisioning','checking','stopping'].includes(s.status)){
   const check=el('button','Check'),retire=el('button','Retire');check.disabled=retire.disabled=!infra.connected;
   check.onclick=()=>infraAction('/api/infrastructure/servers/'+s.uid+'/check',{});
   retire.onclick=()=>{if(confirm('Stop '+s.uid+'?'))infraAction('/api/infrastructure/servers/'+s.uid+'/retire',{});};row.append(check,retire);
  }container.append(row);
 }
 $('infra-controls').hidden=!!workspace.demo;if(workspace.demo)return;
 $('infra-status').textContent=infra.connected?'BoxLite Cloud connected':'BoxLite Cloud not connected';
 $('provision-submit').disabled=!infra.connected;const select=$('server-type'),prev=select.value;select.replaceChildren();
 for(const t of infra.types.filter(t=>t.id!=='primary')){const o=el('option',t.label+' ('+t.prefix+')');o.value=t.id;select.append(o);}
 if([...select.options].some(o=>o.value===prev))select.value=prev;
}
let infraLoading=false;
async function refreshInfrastructure(){if(workspace?.demo||!workspace||infraLoading)return;infraLoading=true;try{const next=await api('/api/infrastructure');if(JSON.stringify(next)!==JSON.stringify(workspace.infrastructure)){workspace.infrastructure=next;renderInfrastructure();renderPlacement();}}catch(e){notice(e.message,true);}finally{infraLoading=false;}}
async function infraAction(url,data){try{await api(url,'POST',data);await refreshInfrastructure();notice('Infrastructure request accepted.');}catch(e){notice(e.message,true);}}
$('provider-form').onsubmit=async e=>{e.preventDefault();const key=$('provider-key').value;$('provider-key').value='';await infraAction('/api/infrastructure/connect',{key});};
$('provision-form').onsubmit=e=>{e.preventDefault();if(!confirm('Deploy a billable BoxLite server?'))return;infraAction('/api/infrastructure/servers',{type:$('server-type').value,cpus:Number($('server-cpus').value),memory:Number($('server-memory').value)});};
$('server-type-form').onsubmit=e=>{e.preventDefault();infraAction('/api/infrastructure/types',{id:$('type-id').value.trim(),prefix:$('type-prefix').value.trim().toUpperCase(),label:$('type-label').value.trim()});};
$('infra-refresh').onclick=refreshInfrastructure;
setInterval(()=>{if(workspace&&!workspace.demo&&(!$('environments').hidden||workspace.infrastructure?.servers?.some(s=>['provisioning','checking','stopping'].includes(s.status))))refreshInfrastructure();},3000);
$('source').oninput=()=>{if(graph.pending()){ $('source').value=project.files[file];return notice('Apply or discard graph edits before editing source.',true);}project.files[file]=$('source').value;mark();drawFlow();};$('input').oninput=()=>{mark();renderFields();};$('live').onchange=()=>graph.refreshContext();$('project-name').oninput=mark;$('server-placement').onchange=()=>{mark();$('live').checked=false;renderPlacement($('server-placement').value);renderProjectPanels();};$('save').onclick=async()=>{try{await save();notice(workspace.demo?'Saved in this tab only; export to keep it.':'Saved locally.');}catch(e){notice(e.message,true);}};$('inspect').onclick=()=>perform('inspect');$('run').onclick=()=>perform('run');
$('add-file').onclick=()=>{if(graph.pending())return notice('Apply or discard graph edits first.',true);const name=prompt('Native path (e.g. pep/child.pep)');if(!name)return;if(!/^(pep|context|contract|capability)\/[A-Za-z0-9_-]+\.(pep|context|contract|capability)$/.test(name)||name.split('/')[0]!==name.split('.').at(-1)||Object.hasOwn(project.files,name))return notice('Invalid or duplicate native file path.',true);project.files[file]=$('source').value;project.files[name]=name.split('/').at(-1).split('.')[0]+'\n';mark();showFile(name);};
$('set-entry').onclick=()=>{if(graph.pending())return notice('Apply or discard graph edits first.',true);project.entry=file;mark();showFile(file);};$('delete-file').onclick=()=>{if(graph.pending())return notice('Apply or discard graph edits first.',true);if(file===project.entry||!confirm('Remove '+file+'?'))return;delete project.files[file];mark();showFile(project.entry);};
$('export').onclick=()=>{try{capture();const blob=new Blob([JSON.stringify(project,null,2)],{type:'application/json'});const url=URL.createObjectURL(blob);const a=el('a');a.href=url;a.download=project.name.replace(/[^a-z0-9]+/gi,'-').toLowerCase()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);notice('Exported native project bundle. Use npm run export to unpack its files.');}catch(e){notice(e.message,true);}};
$('new-project').onclick=()=>{if((dirty||graph.pending())&&!confirm('Discard unsaved edits?'))return;$('projects-menu').open=false;$('create-dialog').showModal();};$('cancel-create').onclick=()=>$('create-dialog').close();$('create-form').onsubmit=async e=>{e.preventDefault();try{const p=await api('/api/projects','POST',{template:$('template').value});workspace.projects.push(p);openProject(p);page('pipelines');$('create-dialog').close();}catch(e){notice(e.message,true);}};
for(const b of document.querySelectorAll('#nav button'))b.onclick=()=>page(b.dataset.page);
window.addEventListener('keydown',e=>{if(!project||$('pipelines').hidden||e.defaultPrevented||e.target?.closest?.('dialog'))return;if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'){e.preventDefault();if(!busy)$('save').click();}else if((e.ctrlKey||e.metaKey)&&e.key==='Enter'){e.preventDefault();if(!busy)perform('run');}});
window.addEventListener('beforeunload',e=>{if(dirty||graph.pending()){e.preventDefault();e.returnValue='';}});
function closeWelcome(){if($('welcome-dialog').open)$('welcome-dialog').close();}
function canSwitch(){return !busy&&(!(dirty||graph.pending())||confirm('Discard unsaved edits?'));}
async function startExample(kind,input){
 if(!canSwitch())return;
 try{
  // Use a fresh copy of the stock template, never overwrite someone's edited example.
  const p=await api('/api/projects','POST',{template:kind});workspace.projects.push(p);openProject(p);page('pipelines');closeWelcome();
  if(input){$('input').value=JSON.stringify(input,null,2);mark();renderFields();}
  if(kind!=='blank')await perform('run');
  $('graph-fit').click();
 }catch(e){notice(e.message,true);}
}
function welcomeInput(){return {requested:Number($('welcome-requested').value),available:Number($('welcome-available').value),unit_price:Number($('welcome-price').value)};}
$('start-here').onclick=()=>{if(!busy)$('welcome-dialog').showModal();};
$('welcome-close').onclick=closeWelcome;$('welcome-skip').onclick=closeWelcome;
$('welcome-order').onsubmit=e=>{e.preventDefault();startExample('order',welcomeInput());};
$('welcome-reject').onclick=()=>startExample('order',{requested:-1,available:5,unit_price:250});
$('welcome-transfer').onclick=()=>startExample('transfer');
$('welcome-blank').onclick=()=>startExample('blank');
try{
 workspace=await api('/api/workspace');
 if(workspace.demo){
  demoAPI=createDemoAPI(workspace,{runOrder:input=>remoteAPI('/api/demo/order','POST',input)});
  document.title='sc3o | Public demo';const version=document.querySelector('.version');if(version)version.textContent='PUBLIC DEMO · tab-local edits';
  $('workspace-status').textContent='Hosted demo';$('start-here').hidden=false;
  $('connection-help').replaceChildren(el('h2','No setup required'),el('p','Provider connections are disabled in this anonymous demo. Explore the simulated Azure → BoxLite example from Start here. No credentials or CLI are needed.'));
  $('environment-help').replaceChildren(el('h2','Hosted workspace'),el('p','The fixed order example runs on the hosted IC3O runtime. Custom graphs and provider connections require a trusted workspace.'));
  workspace=await demoAPI('/api/workspace');
 }
 openProject(workspace.projects[0]);renderResources();
 if(workspace.demo)page('examples');
}catch(e){notice(e.message,true);}
