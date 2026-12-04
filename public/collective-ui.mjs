const $=id=>document.getElementById(id),NS='http://www.w3.org/2000/svg';
const html=(tag,text,cls)=>{const e=document.createElement(tag);e.textContent=text;if(cls)e.className=cls;return e;};
function svg(tag,attrs={},text){const e=document.createElementNS(NS,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);if(text!==undefined)e.textContent=text;return e;}
export function createCollectiveView({api}){
 const canvas=$('collective-canvas'),viewport=$('collective-viewport'),panel=$('collective-inspector');
 let records=[],cursor=0,selected=null,zoom=1,w=900,h=460,busy=false,opened=false,pan=null,drag=null,layoutKey='',positions=new Map(),suppressClick=false;
 const status=t=>$('collective-status').textContent=t;
 function resize(){canvas.setAttribute('width',Math.round(w*zoom));canvas.setAttribute('height',Math.round(h*zoom));$('collective-zoom').textContent=Math.round(zoom*100)+'%';}
 function fit(){zoom=Math.max(.2,Math.min(1.5,(viewport.clientWidth-30)/w,(viewport.clientHeight-30)/h));resize();}
 function properties(show){panel.hidden=!show;$('collective-properties').setAttribute('aria-expanded',String(show));}
 function inspect(id){selected=id;properties(true);const d=$('collective-detail');d.replaceChildren();const r=records.find(r=>r.id===id);if(r){d.append(html('div',r.subject,'inspect-title'),html('div',r.id,'inspect-sub'));for(const [key,val] of Object.entries({kind:r.kind,principal:r.principal,status:r.status,created:r.created,assertion:r.assertion,evidence:(r.evidence||[]).join('\n')})){d.append(html('div',key.toUpperCase(),'inspect-section'),html('pre',String(val??'')));}d.append(html('div','RELATED RECORDS','inspect-section'));for(const ref of r.related||[]){const b=html('button',records.find(x=>x.id===ref)?.subject||ref);b.onclick=()=>inspect(ref);d.append(b);}d.append(html('div','RAW RECORD','inspect-section'),html('pre',JSON.stringify(r,null,2)));}else if(id.startsWith('principal:')){const n=id.slice(10);d.append(html('div',n,'inspect-title'),html('p','Credential attribution, not verified model identity.'));for(const r of records.filter(r=>r.principal===n)){const b=html('button',r.subject);b.onclick=()=>inspect(r.id);d.append(b);}}render();}
 function render(){
  const q=$('collective-search').value.trim().toLowerCase(),visible=records.filter(r=>!q||[r.id,r.subject,r.principal,r.kind].some(v=>String(v).toLowerCase().includes(q)));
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
  w=Math.max(900,...[...pos.values()].map(p=>p.x+W+70));h=Math.max(460,...[...pos.values()].map(p=>p.y+H+70));canvas.replaceChildren();canvas.setAttribute('viewBox','0 0 '+w+' '+h);resize();
  const defs=svg('defs'),marker=svg('marker',{id:'collective-arrow',markerWidth:7,markerHeight:7,refX:6,refY:3.5,orient:'auto'});marker.append(svg('path',{d:'M0 0 L7 3.5 L0 7Z',fill:'#9aafba'}));defs.append(marker);canvas.append(defs);
  function edge(a,b,ref=false){if(!a||!b)return;const dx=b.x-a.x,dy=b.y-a.y;if(!dx&&!dy)return;
   const scale=Math.min((W/2)/Math.max(.001,Math.abs(dx)),(H/2)/Math.max(.001,Math.abs(dy)));
   const x1=a.x+W/2+dx*scale,y1=a.y+H/2+dy*scale,x2=b.x+W/2-dx*scale,y2=b.y+H/2-dy*scale;
   const bend=Math.min(45,Math.hypot(x2-x1,y2-y1)*.15),d=Math.max(1,Math.hypot(dx,dy));
   canvas.append(svg('path',{d:'M'+x1+' '+y1+' Q'+((x1+x2)/2-dy/d*bend)+' '+((y1+y2)/2+dx/d*bend)+' '+x2+' '+y2,class:'wire'+(ref?' reference-wire':''),'marker-end':'url(#collective-arrow)'}));
  }
  for(const e of links)edge(pos.get(e.a),pos.get(e.b),e.ref);
  function node(id,title,sub,kind,extra){const p=pos.get(id),g=svg('g',{class:'graph-node '+kind+(selected===id?' selected':''),transform:'translate('+p.x+' '+p.y+')',tabindex:0,role:'button','aria-label':title});g.append(svg('rect',{width:W,height:H,class:'node-body'}),svg('rect',{width:W,height:32,class:'node-head'}),svg('rect',{width:5,height:32,class:'node-accent'}),svg('text',{x:12,y:20,class:'node-title'},title.length>24?title.slice(0,23)+'…':title),svg('text',{x:12,y:50,class:'node-sub'},sub),svg('text',{x:12,y:68,class:'node-sub'},extra));g.dataset.collectiveNode=id;g.onclick=()=>{if(suppressClick){suppressClick=false;return;}inspect(id);};g.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();inspect(id);}};canvas.append(g);}
  names.forEach(n=>node('principal:'+n,n,'PRINCIPAL', 'intake','CONTRIBUTOR'));visible.forEach(r=>node(r.id,r.subject,r.kind.toUpperCase(),r.kind==='capability'?'nested':'capability',r.id.slice(0,8)+' / '+r.status));
  if(!visible.length)canvas.append(svg('text',{x:40,y:70,class:'node-sub'},records.length?'No matching records':'Configure host connection, then refresh.'));
  $('collective-count').textContent=visible.length+' / '+records.length+' records · '+names.length+' principals';
 }
 async function refresh(){if(busy)return;busy=true;try{status('Connecting…');const config=await api('/api/collective/status');if(!config.configured){status(config.demo?'Unavailable in public demo':'Configure SC3O_COLLECTIVE_URL and TOKEN on host');return;}for(let i=0;i<10;i++){const page=await api('/api/collective/changes?after='+cursor);const previous=cursor;for(const r of page.records)if(!records.some(x=>x.id===r.id))records.push(r);cursor=page.next;if(page.records.length<100||cursor===previous)break;}render();status('Connected · '+records.length+' loaded');}catch(e){status(e.message);}finally{busy=false;}}
 $('collective-refresh').onclick=refresh;$('collective-search').oninput=render;$('collective-properties').onclick=()=>properties(panel.hidden);$('collective-close').onclick=()=>properties(false);$('collective-fit').onclick=fit;$('collective-minus').onclick=()=>{zoom=Math.max(.2,zoom/1.2);resize();};$('collective-plus').onclick=()=>{zoom=Math.min(3,zoom*1.2);resize();};
 viewport.addEventListener('pointerdown',e=>{if(e.button!==0)return;suppressClick=false;const node=e.target.closest('[data-collective-node]');if(node){const id=node.dataset.collectiveNode,p=positions.get(id);drag={id,x:e.clientX,y:e.clientY,px:p.x,py:p.y,moved:false};return;}pan={x:e.clientX,y:e.clientY,left:viewport.scrollLeft,top:viewport.scrollTop};viewport.setPointerCapture(e.pointerId);});viewport.addEventListener('pointermove',e=>{if(drag){const dx=(e.clientX-drag.x)/zoom,dy=(e.clientY-drag.y)/zoom;if(Math.hypot(dx,dy)>4)drag.moved=true;if(drag.moved){positions.set(drag.id,{x:Math.max(10,drag.px+dx),y:Math.max(10,drag.py+dy)});render();}return;}if(pan){viewport.scrollLeft=pan.left+pan.x-e.clientX;viewport.scrollTop=pan.top+pan.y-e.clientY;}});for(const type of ['pointerup','pointercancel'])window.addEventListener(type,()=>{pan=null;if(drag?.moved)suppressClick=true;drag=null;});
 viewport.addEventListener('wheel',e=>{if(e.ctrlKey||e.metaKey){e.preventDefault();zoom=Math.max(.2,Math.min(3,zoom*(e.deltaY<0?1.1:.9)));resize();}},{passive:false});
 return {async open(){if(!opened){opened=true;render();await refresh();fit();}}};
}
