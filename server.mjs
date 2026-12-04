import {sourceCatalog,previewSource} from './intake-sources.mjs';
import http from 'node:http';
import {createCollective} from './collective.mjs';
import fs from 'node:fs/promises';
import path from 'node:path';
import {randomUUID,createHash,timingSafeEqual} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {fresh} from './templates.mjs';
import {openInfrastructure,initialInfrastructure} from './infrastructure.mjs';
import {createBoxliteProvider} from './boxlite-provider.mjs';
import {executeProject,validateProject,connectionStatus,loadRuntime} from './core.mjs';
const root=path.dirname(fileURLToPath(import.meta.url));
const port=Number(process.env.SC3O_PORT||8788), origin=`http://127.0.0.1:${port}`;
const bind=process.env.SC3O_BIND||'127.0.0.1';
const demoMode=process.env.SC3O_DEMO_MODE==='1';
const publicMode=process.env.SC3O_PUBLIC_MODE==='1'||demoMode;
let operatorDigest=null;
const digest=value=>createHash('sha256').update(value).digest();
if(publicMode){
 if(bind!=='0.0.0.0'||process.env.SC3O_PRIVATE_DEPLOY!=='1'||process.env.SC3O_REQUIRE_RUNTIME!=='1'||process.env.SC3O_LIVE_ENABLED!=='0')throw Error('Public mode requires deployment guards and disabled live adapters');
 if(!process.env.SC3O_PUBLIC_ORIGIN_FILE||(!demoMode&&!process.env.SC3O_OPERATOR_PASSWORD_FILE))throw Error('Public mode requires origin and operator credentials unless in isolated demo mode');
 if(!demoMode){
 const password=(await fs.readFile(process.env.SC3O_OPERATOR_PASSWORD_FILE,'utf8')).trim();
 if(!/^[a-f0-9]{64}$/.test(password))throw Error('Operator password must be a generated 256-bit hex token');
 operatorDigest=digest('operator:'+password);
 }
}
async function publicOrigin(){
 try{const raw=(await fs.readFile(process.env.SC3O_PUBLIC_ORIGIN_FILE,'utf8')).trim();const u=new URL(raw);
 if(u.protocol!=='https:'||u.username||u.password||u.pathname!=='/'||u.search||u.hash)return null;
 return u;
 }catch{return null;}
}
function authorized(req){
 const header=req.headers.authorization||'';
 if(!/^Basic [A-Za-z0-9+/=]{1,256}$/i.test(header))return false;
 return timingSafeEqual(digest(Buffer.from(header.slice(6),'base64')),operatorDigest);
}
if(!Number.isInteger(port)||port<1||port>65535)throw Error('Invalid SC3O_PORT');
if(bind!=='127.0.0.1'&&(bind!=='0.0.0.0'||process.env.SC3O_PRIVATE_DEPLOY!=='1'||process.env.SC3O_REQUIRE_RUNTIME!=='1'||process.env.SC3O_LIVE_ENABLED!=='0'))throw Error('Non-loopback bind is restricted to private deployment mode with a required runtime and live adapters disabled');
if(process.env.SC3O_REQUIRE_RUNTIME==='1')await loadRuntime();
const dir=path.resolve(process.env.SC3O_DATA||path.join(root,'.sc3o')), db=path.join(dir,'workspace.json');
let state;let busy=false;let writes=Promise.resolve();
let demoBusy=false,demoWindow=0,demoCount=0;
let infrastructure=null,provider=null;
const demoInfrastructure={...initialInfrastructure(),connected:false};
function infraView(){return demoMode?demoInfrastructure:infrastructure.snapshot();}
function save(){if(demoMode)throw Error('Demo state is read-only');const contents=JSON.stringify(state,null,2);writes=writes.catch(()=>{}).then(async()=>{const tmp=db+'.'+randomUUID();await fs.writeFile(tmp,contents,{mode:0o600});await fs.rename(tmp,db);});return writes;}
if(demoMode){
 const projects=['order','transfer'].map(kind=>({id:randomUUID(),...fresh(kind)}));
 const examples={};
 for(const p of projects){
  const inspect=await executeProject(p,{action:'inspect',live:false});
  const run=await executeProject(p,{action:'run',live:false});
  if(!inspect.ok||!run.ok)throw Error('Demo sample failed: '+p.name);
  examples[p.id]={inspect,run};
 }
 state={demo:true,projects,runs:[],examples};
}else{
 await fs.mkdir(dir,{recursive:true,mode:0o700});
 try{state=JSON.parse(await fs.readFile(db,'utf8'));}catch(e){if(e.code!=='ENOENT')throw e;state={projects:[{id:randomUUID(),...fresh('order')},{id:randomUUID(),...fresh('transfer')}],runs:[]};}
 for(const p of state.projects)p.serverUid??='P001';
 await save();
 provider=createBoxliteProvider({root});
 infrastructure=await openInfrastructure(path.join(dir,'infrastructure.json'),{provider});
}
const collective=demoMode?null:createCollective();
const assets={'/intake-model.mjs':['intake-model.mjs','text/javascript'],'/intake-ui.mjs':['intake-ui.mjs','text/javascript'],'/host-projection.mjs':['host-projection.mjs','text/javascript'],'/toolbox.mjs':['toolbox.mjs','text/javascript'],'/project-context.mjs':['project-context.mjs','text/javascript'],'/network-context.mjs':['network-context.mjs','text/javascript'],'/network-view.mjs':['network-view.mjs','text/javascript'],'/stories.mjs':['stories.mjs','text/javascript'],'/collective-ui.mjs':['collective-ui.mjs','text/javascript'],'/':['index.html','text/html'],'/app.js':['app.js','text/javascript'],'/graph.mjs':['graph.mjs','text/javascript'],'/graph-ui.mjs':['graph-ui.mjs','text/javascript'],'/demo-api.mjs':['demo-api.mjs','text/javascript'],'/style.css':['style.css','text/css']};
function json(res,status,value){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(value));}
async function body(req,limit=512*1024){if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']||''))throw Error('JSON required');let size=0,chunks=[];for await(const chunk of req){size+=chunk.length;if(size>limit)throw Error('Request too large');chunks.push(chunk);}return JSON.parse(Buffer.concat(chunks).toString());}
const server=http.createServer(demoMode?{requestTimeout:15000,headersTimeout:10000,connectionsCheckingInterval:1000}:{},async(req,res)=>{try{
 res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");res.setHeader('Referrer-Policy','no-referrer');
 const method=req.method;
 let requestOrigin=origin;
 if(publicMode){
  // Health discloses no workspace or credentials and allows the launcher to probe guest loopback.
  if(method==='GET'&&req.url==='/healthz'){let runtime=false;try{await loadRuntime();runtime=true;}catch{}return json(res,runtime?200:503,{ok:runtime,runtime,liveEnabled:false});}
  const external=await publicOrigin();
  if(!external)return json(res,503,{error:'Public origin not configured'});
  if(req.headers.host!==external.host)return json(res,403,{error:'Public Host rejected'});
  requestOrigin=external.origin;
  if(method!=='GET'&&req.headers.origin!==requestOrigin)return json(res,403,{error:'Origin rejected'});
  if(!demoMode&&!authorized(req)){res.setHeader('WWW-Authenticate','Basic realm="sc3o operator", charset="UTF-8"');return json(res,401,{error:'Operator login required'});}
 }else{
  if(req.headers.host!==`127.0.0.1:${port}`)return json(res,403,{error:'Use the exact loopback URL '+origin});
  if(method!=='GET'&&req.headers.origin!==origin)return json(res,403,{error:'Origin rejected'});
 }
 const url=new URL(req.url,requestOrigin);
 if(method==='GET'&&Object.hasOwn(assets,url.pathname)){const [file,type]=assets[url.pathname];res.writeHead(200,{'Content-Type':type+'; charset=utf-8','Cache-Control':'no-store'});return res.end(await fs.readFile(path.join(root,'public',file)));}
 if(method==='GET'&&url.pathname==='/healthz'){let runtime=false;try{await loadRuntime();runtime=true;}catch{}return json(res,runtime?200:503,{ok:runtime,runtime,liveEnabled:process.env.SC3O_LIVE_ENABLED!=='0'});}
 if(method==='GET'&&url.pathname==='/api/workspace')return json(res,200,{...state,infrastructure:infraView(),intakeCatalog:demoMode?[]:sourceCatalog(),connections:demoMode?{liveEnabled:false,azure:{configured:false,mode:'Demo only'},boxlite:{configured:false,box:null,context:'Demo only'},runtime:{configured:true}}:connectionStatus()});
 if(method==='POST'&&((demoMode&&url.pathname==='/api/demo/order')||(!demoMode&&url.pathname==='/api/examples/order'))){
  // Only three bounded numbers can enter this fixed, trusted PEP. Never accept files,
  // graph definitions, credentials, paths, or adapter configuration from an anonymous caller.
  const now=Date.now();if(now-demoWindow>=60000){demoWindow=now;demoCount=0;}
  if(demoCount>=60){res.setHeader('Retry-After','60');return json(res,429,{error:'Demo execution quota reached; try again in a minute'});}
  demoCount++;
  const input=await body(req,2048),keys=['requested','available','unit_price'];
  if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).length!==3||!keys.every(k=>Object.hasOwn(input,k)&&Number.isSafeInteger(input[k])&&Math.abs(input[k])<=1000000))return json(res,400,{error:'Use exactly requested, available and unit_price as integers between -1000000 and 1000000'});
  if(demoBusy)return json(res,429,{error:'Demo execution busy; try again'});
  demoBusy=true;
  try{
   const p=fresh('order');p.input=Object.fromEntries(keys.map(k=>[k,input[k]]));
   const result=await executeProject(p,{action:'run',live:false});
   return json(res,200,{...result,mode:'native · fixed order'});
  }finally{demoBusy=false;}
 }
 if(method==='GET'&&url.pathname==='/api/collective/status')return json(res,200,{configured:!!collective,demo:demoMode});
 if(method==='GET'&&url.pathname==='/api/collective/changes'){
  if(!collective)return json(res,503,{error:'Collective connection not configured'});
  try{return json(res,200,await collective.changes(Number(url.searchParams.get('after')||0)));}catch{return json(res,502,{error:'Collective unavailable or rejected request'});}
 }
 if(method==='GET'&&url.pathname==='/api/intake/preview'){
 if(demoMode||publicMode)return json(res,403,{error:'Host preview disabled'});
 try{return json(res,200,{data:await previewSource(url.searchParams.get('id'))});}catch{return json(res,400,{error:'Source unavailable or invalid response'});}
 }
 if(demoMode)return json(res,405,{error:'Demo workspace is read-only on the server; edits stay in your browser'});
 if(method==='GET'&&url.pathname==='/api/infrastructure')return json(res,200,infraView());
 if(method==='POST'&&url.pathname==='/api/infrastructure/connect'){const {key}=await body(req,2048);await provider.connect(key);return json(res,200,infraView());}
 if(method==='POST'&&url.pathname==='/api/infrastructure/types')return json(res,201,await infrastructure.addType(await body(req,2048)));
 if(method==='POST'&&url.pathname==='/api/infrastructure/servers')return json(res,202,await infrastructure.provision(await body(req,2048)));
 const serverAction=url.pathname.match(/^\/api\/infrastructure\/servers\/([A-Z][0-9]{3,})\/(check|retire)$/);
 if(method==='POST'&&serverAction){const [,uid,action]=serverAction;return json(res,202,await (action==='check'?infrastructure.refresh(uid):infrastructure.retire(uid)));}
 if(method==='POST'&&url.pathname==='/api/projects'){const {template}=await body(req);if(state.projects.length>=50)throw Error('Workspace project limit reached');const p={id:randomUUID(),...fresh(template),serverUid:'P001'};state.projects.push(p);await save();return json(res,201,p);}
 const match=url.pathname.match(/^\/api\/projects\/([a-f0-9-]+)(?:\/(inspect|run))?$/);if(match){const [,id,action]=match;const i=state.projects.findIndex(p=>p.id===id);if(i<0)return json(res,404,{error:'Unknown project'});
 if(method==='PUT'&&!action){const p=validateProject(await body(req));const serverUid=p.serverUid??'P001';infrastructure.lookup(serverUid);state.projects[i]={id,name:p.name,kind:p.kind,entry:p.entry,files:p.files,input:p.input,intakeBindings:p.intakeBindings||{},intakeSources:p.intakeSources||{},serverUid};await save();return json(res,200,state.projects[i]);}
 if(method==='POST'&&action){const opts=await body(req);if(busy)return json(res,409,{error:'Another execution is active'});busy=true;try{const project=structuredClone(state.projects[i]),uid=project.serverUid??'P001';if(uid!=='P001'&&Object.values(project.intakeBindings||{}).some(b=>b.kind==='host'))return json(res,400,{error:'Host Intake sources execute on P001 only'});const options={action,live:opts.live===true};const result={...(uid==='P001'?await executeProject(project,options):await infrastructure.execute(uid,project,options)),serverUid:uid};if(action==='run'){const run={id:randomUUID(),projectId:id,projectName:state.projects[i].name,at:new Date().toISOString(),...result};state.runs.unshift(run);state.runs=state.runs.slice(0,20);await save();return json(res,200,run);}return json(res,200,result);}finally{busy=false;}}
 }
 return json(res,404,{error:'Not found'});
}catch(e){return json(res,400,{error:e.message});}});
server.listen(port,bind,()=>console.log('sc3o '+(demoMode?'anonymous demo':publicMode?'authenticated public':'private')+' developer workspace: '+origin+' (bind '+bind+')'));
