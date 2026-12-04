import {wirePath} from './graph.mjs';
const $=id=>document.getElementById(id),NS='http://www.w3.org/2000/svg';
const html=(tag,text,cls)=>{const e=document.createElement(tag);e.textContent=text;if(cls)e.className=cls;return e;};
function svg(tag,attrs={},text){const e=document.createElementNS(NS,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);if(text!==undefined)e.textContent=text;return e;}
export function createCollectiveView({api}){
 const canvas=$('collective-canvas'),viewport=$('collective-viewport'),panel=$('collective-inspector');
 let records=[],cursor=0,selected=null,zoom=1,w=900,h=460,busy=false,opened=false,pan=null;
 const status=t=>$('collective-status').textContent=t;
 function resize(){canvas.setAttribute('width',Math.round(w*zoom));canvas.setAttribute('height',Math.round(h*zoom));$('collective-zoom').textContent=Math.round(zoom*100)+'%';}
 function fit(){zoom=Math.max(.2,Math.min(1.5,(viewport.clientWidth-30)/w,(viewport.clientHeight-30)/h));resize();}
 function properties(show){panel.hidden=!show;$('collective-properties').setAttribute('aria-expanded',String(show));}
 function inspect(id){selected=id;properties(true);const d=$('collective-detail');d.replaceChildren();const r=records.find(r=>r.id===id);if(r){d.append(html('div',r.subject,'inspect-title'),html('div',r.id,'inspect-sub'));for(const [key,val] of Object.entries({kind:r.kind,principal:r.principal,status:r.status,created:r.created,assertion:r.assertion,evidence:(r.evidence||[]).join('\n')})){d.append(html('div',key.toUpperCase(),'inspect-section'),html('pre',String(val??'')));}d.append(html('div','RELATED RECORDS','inspect-section'));for(const ref of r.related||[]){const b=html('button',records.find(x=>x.id===ref)?.subject||ref);b.onclick=()=>inspect(ref);d.append(b);}d.append(html('div','RAW RECORD','inspect-section'),html('pre',JSON.stringify(r,null,2)));}else if(id.startsWith('principal:')){const n=id.slice(10);d.append(html('div',n,'inspect-title'),html('p','Credential attribution, not verified model identity.'));for(const r of records.filter(r=>r.principal===n)){const b=html('button',r.subject);b.onclick=()=>inspect(r.id);d.append(b);}}render();}
 function render(){
  const q=$('collective-search').value.trim().toLowerCase(),visible=records.filter(r=>!q||[r.id,r.subject,r.principal,r.kind].some(v=>String(v).toLowerCase().includes(q)));
  const names=[...new Set(visible.map(r=>r.principal))],pos=new Map(),W=210,H=82;
  // Place principals on the left, then records in chronological layers. References never imply execution bindings.
  names.forEach((n,i)=>pos.set('principal:'+n,{x:42,y:50+i*122}));
  const level=new Map();for(const r of visible)level.set(r.id,1+Math.max(0,...(r.related||[]).map(id=>level.get(id)||0)));
  const counts=new Map();for(const r of visible){const l=level.get(r.id),row=counts.get(l)||0;counts.set(l,row+1);pos.set(r.id,{x:42+l*300,y:50+row*122});}
  w=Math.max(900,...[...pos.values()].map(p=>p.x+W+70));h=Math.max(460,...[...pos.values()].map(p=>p.y+H+70));canvas.replaceChildren();canvas.setAttribute('viewBox','0 0 '+w+' '+h);resize();
  const defs=svg('defs'),marker=svg('marker',{id:'collective-arrow',markerWidth:7,markerHeight:7,refX:6,refY:3.5,orient:'auto'});marker.append(svg('path',{d:'M0 0 L7 3.5 L0 7Z',fill:'#9aafba'}));defs.append(marker);canvas.append(defs);
  function edge(a,b,ref=false){if(!a||!b)return;const start={x:a.x+W,y:a.y+57},end={x:b.x,y:b.y+57};canvas.append(svg('path',{d:wirePath(start,end),class:'wire'+(ref?' reference-wire':''),'marker-end':'url(#collective-arrow)'}));}
  for(const r of visible){edge(pos.get('principal:'+r.principal),pos.get(r.id));for(const ref of r.related||[])edge(pos.get(ref),pos.get(r.id),true);}
  function node(id,title,sub,kind,extra){const p=pos.get(id),g=svg('g',{class:'graph-node '+kind+(selected===id?' selected':''),transform:'translate('+p.x+' '+p.y+')',tabindex:0,role:'button','aria-label':title});g.append(svg('rect',{width:W,height:H,class:'node-body'}),svg('rect',{width:W,height:32,class:'node-head'}),svg('rect',{width:5,height:32,class:'node-accent'}),svg('text',{x:12,y:20,class:'node-title'},title.length>24?title.slice(0,23)+'…':title),svg('text',{x:12,y:50,class:'node-sub'},sub),svg('text',{x:12,y:68,class:'node-sub'},extra));g.onclick=()=>inspect(id);g.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();inspect(id);}};canvas.append(g);}
  names.forEach(n=>node('principal:'+n,n,'PRINCIPAL', 'intake','CONTRIBUTOR'));visible.forEach(r=>node(r.id,r.subject,r.kind.toUpperCase(),r.kind==='capability'?'nested':'capability',r.id.slice(0,8)+' / '+r.status));
  if(!visible.length)canvas.append(svg('text',{x:40,y:70,class:'node-sub'},records.length?'No matching records':'Configure host connection, then refresh.'));
  $('collective-count').textContent=visible.length+' / '+records.length+' records · '+names.length+' principals';
 }
 async function refresh(){if(busy)return;busy=true;try{status('Connecting…');const config=await api('/api/collective/status');if(!config.configured){status(config.demo?'Unavailable in public demo':'Configure SC3O_COLLECTIVE_URL and TOKEN on host');return;}for(let i=0;i<10;i++){const page=await api('/api/collective/changes?after='+cursor);const previous=cursor;for(const r of page.records)if(!records.some(x=>x.id===r.id))records.push(r);cursor=page.next;if(page.records.length<100||cursor===previous)break;}render();status('Connected · '+records.length+' loaded');}catch(e){status(e.message);}finally{busy=false;}}
 $('collective-refresh').onclick=refresh;$('collective-search').oninput=render;$('collective-properties').onclick=()=>properties(panel.hidden);$('collective-close').onclick=()=>properties(false);$('collective-fit').onclick=fit;$('collective-minus').onclick=()=>{zoom=Math.max(.2,zoom/1.2);resize();};$('collective-plus').onclick=()=>{zoom=Math.min(3,zoom*1.2);resize();};
 viewport.addEventListener('pointerdown',e=>{if(e.target.closest('.graph-node')||e.button!==0)return;pan={x:e.clientX,y:e.clientY,left:viewport.scrollLeft,top:viewport.scrollTop};viewport.setPointerCapture(e.pointerId);});viewport.addEventListener('pointermove',e=>{if(pan){viewport.scrollLeft=pan.left+pan.x-e.clientX;viewport.scrollTop=pan.top+pan.y-e.clientY;}});for(const type of ['pointerup','pointercancel'])viewport.addEventListener(type,()=>pan=null);
 viewport.addEventListener('wheel',e=>{if(e.ctrlKey||e.metaKey){e.preventDefault();zoom=Math.max(.2,Math.min(3,zoom*(e.deltaY<0?1.1:.9)));resize();}},{passive:false});
 return {async open(){if(!opened){opened=true;render();await refresh();fit();}}};
}
