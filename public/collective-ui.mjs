import {createContextStack} from './network-context.mjs';
import {createViewport,renderTrail,renderProperties} from './network-view.mjs';
const $=id=>document.getElementById(id),NS='http://www.w3.org/2000/svg';
const html=(tag,text,cls)=>{const e=document.createElement(tag);e.textContent=text;if(cls)e.className=cls;return e;};
function svg(tag,attrs={},text){const e=document.createElementNS(NS,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);if(text!==undefined)e.textContent=text;return e;}
export function createCollectiveView({api}){
 const canvas=$('collective-canvas'),viewport=$('collective-viewport'),panel=$('collective-inspector');
 let records=[],cursor=0,selected=null,zoom=1,w=900,h=460,busy=false,opened=false,pan=null,drag=null,layoutKey='',positions=new Map(),suppressClick=false;
 const contexts=createContextStack({id:'all',title:'Collective'});
 const surface=createViewport({canvas,viewport,zoomLabel:$('collective-zoom'),onSelect:inspect,onMove(id,p){positions.set(id,p);render();}});
 const status=t=>$('collective-status').textContent=t;
 function fit(){surface.fit();}
 function properties(show){panel.hidden=!show;$('collective-properties').setAttribute('aria-expanded',String(show));}
 function inspect(id){selected=id;properties(true);const r=records.find(r=>r.id===id);if(r){renderProperties($('collective-detail'),{title:r.subject,subtitle:r.id,fields:Object.entries({kind:r.kind,principal:r.principal,status:r.status,created:r.created,assertion:r.assertion,evidence:(r.evidence||[]).join('\n'),'raw record':JSON.stringify(r,null,2)}).map(([label,value])=>({label:label.toUpperCase(),value:String(value??'')})),actions:[{label:'Explore related network ↗',run:()=>enter({id:'record:'+r.id,title:r.subject,record:r.id})},...(r.related||[]).map(ref=>({label:records.find(x=>x.id===ref)?.subject||ref,run:()=>inspect(ref)}))]});}else if(id.startsWith('principal:')){const n=id.slice(10);renderProperties($('collective-detail'),{title:n,fields:[{label:'IDENTITY',value:'Credential attribution, not verified model identity.'}],actions:[{label:'Explore contributions ↗',run:()=>enter({id:'principal:'+n,title:n,principal:n})},...records.filter(r=>r.principal===n).map(r=>({label:r.subject,run:()=>inspect(r.id)}))]});}render();}
 function enter(context){contexts.enter(context);selected=null;properties(false);render();fit();}
 function render(){
  const context=contexts.current();let scope=records;if(context.principal!==undefined)scope=records.filter(r=>r.principal===context.principal);if(context.record){const related=new Set([context.record]);for(const r of records){if(r.id===context.record)for(const id of r.related||[])related.add(id);if((r.related||[]).includes(context.record))related.add(r.id);}scope=records.filter(r=>related.has(r.id));}
  renderTrail($('collective-trail'),contexts.trail(),i=>{contexts.jump(i);selected=null;properties(false);render();fit();});
  const q=$('collective-search').value.trim().toLowerCase(),visible=scope.filter(r=>!q||[r.id,r.subject,r.principal,r.kind].some(v=>String(v).toLowerCase().includes(q)));
  const names=[...new Set(visible.map(r=>r.principal))],W=210,H=82;
  const ids=[...names.map(n=>'principal:'+n),...visible.map(r=>r.id)];
  const links=visible.flatMap(r=>[{a:'principal:'+r.principal,b:r.id,ref:false},...(r.related||[]).map(a=>({a,b:r.id,ref:true}))]).filter(e=>ids.includes(e.a)&&ids.includes(e.b));
  const key=JSON.stringify([ids,links]);
  // Force-directed topology; no chronological ranks or fixed columns.
  if(key!==layoutKey){
   layoutKey=key;
   const n=ids.length, radius=Math.max(220,Math.sqrt(n)*120),cx=radius+200,cy=radius+120;
   const pos=new Map(ids.map((id,i)=>{const a=i*2.3999632297;const r=radius*Math.sqrt((i+.5)/Math.max(1,n));return [id,{x:cx+Math.cos(a)*r,y:cy+Math.sin(a)*r}];}));
   // Cap simulation cost for very large graphs; spatial bins avoid quadratic work.
   for(let step=0;step<(n>500?55:180);step++){
    const force=new Map(ids.map(id=>[id,{x:0,y:0}])),bins=new Map(),cell=330;
    for(const id of ids){const p=pos.get(id),k=Math.floor(p.x/cell)+','+Math.floor(p.y/cell);if(!bins.has(k))bins.set(k,[]);bins.get(k).push(id);}
    for(const id of ids){const p=pos.get(id),f=force.get(id),gx=Math.floor(p.x/cell),gy=Math.floor(p.y/cell);
     f.x+=(cx-p.x)*.012;f.y+=(cy-p.y)*.012;
     for(let x=gx-1;x<=gx+1;x++)for(let y=gy-1;y<=gy+1;y++)for(const other of bins.get(x+','+y)||[]){if(other===id)continue;const q=pos.get(other),dx=p.x-q.x,dy=p.y-q.y,d=Math.max(1,Math.hypot(dx,dy)),rep=18000/Math.max(35,d)**2;f.x+=dx/d*rep;f.y+=dy/d*rep;
      const ox=W+35-Math.abs(dx),oy=H+32-Math.abs(dy);if(ox>0&&oy>0){if(ox<oy)f.x+=(dx>=0?1:-1)*ox*.32;else f.y+=(dy>=0?1:-1)*oy*.32;}}
    }
    for(const e of links){const a=pos.get(e.a),b=pos.get(e.b),dx=b.x-a.x,dy=b.y-a.y,d=Math.max(1,Math.hypot(dx,dy)),rest=e.ref?265:230,k=(d-rest)*.035;force.get(e.a).x+=dx/d*k;force.get(e.a).y+=dy/d*k;force.get(e.b).x-=dx/d*k;force.get(e.b).y-=dy/d*k;}
    const cooling=1-step/(n>500?65:200);
    for(const id of ids){const p=pos.get(id),f=force.get(id);p.x+=Math.max(-22,Math.min(22,f.x))*cooling;p.y+=Math.max(-22,Math.min(22,f.y))*cooling;}
   }
   const minX=Math.min(0,...[...pos.values()].map(p=>p.x-W/2-50)),minY=Math.min(0,...[...pos.values()].map(p=>p.y-H/2-50));
   positions=new Map([...pos].map(([id,p])=>[id,{x:p.x-W/2-minX,y:p.y-H/2-minY}]));
  }
  const pos=positions;
  w=Math.max(900,...[...pos.values()].map(p=>p.x+W+70));h=Math.max(460,...[...pos.values()].map(p=>p.y+H+70));
  const nodes=[...names.map(n=>({id:'principal:'+n,title:n,subtitle:'PRINCIPAL',detail:'CONTRIBUTOR',kind:'intake'})),...visible.map(r=>({id:r.id,title:r.subject,subtitle:r.kind.toUpperCase(),detail:r.id.slice(0,8)+' / '+r.status,kind:r.kind==='capability'?'nested':'capability'}))].map(n=>({...n,...pos.get(n.id),width:W,height:H,selected:selected===n.id,attributes:{'data-collective-node':n.id}}));
  surface.render({nodes,edges:links.map(e=>({from:e.a,to:e.b,className:'wire'+(e.ref?' reference-wire':'')})),width:w,height:h,markerId:'collective-arrow',empty:records.length?'No matching records':'Configure host connection, then refresh.'});
  $('collective-count').textContent=visible.length+' / '+scope.length+' records · '+names.length+' principals';
 }
 async function refresh(){if(busy)return;busy=true;try{status('Connecting…');const config=await api('/api/collective/status');if(!config.configured){status(config.demo?'Unavailable in public demo':'Configure SC3O_COLLECTIVE_URL and TOKEN on host');return;}for(let i=0;i<10;i++){const page=await api('/api/collective/changes?after='+cursor);const previous=cursor;for(const r of page.records)if(!records.some(x=>x.id===r.id))records.push(r);cursor=page.next;if(page.records.length<100||cursor===previous)break;}render();status('Connected · '+records.length+' loaded');}catch(e){status(e.message);}finally{busy=false;}}
 $('collective-refresh').onclick=refresh;$('collective-search').oninput=render;$('collective-properties').onclick=()=>properties(panel.hidden);$('collective-close').onclick=()=>properties(false);$('collective-fit').onclick=fit;$('collective-minus').onclick=surface.zoomOut;$('collective-plus').onclick=surface.zoomIn;
 return {async open(){if(!opened){opened=true;render();await refresh();fit();}}};
}
