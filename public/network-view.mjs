// Presentation only. A domain adapter resolves nodes, relationships and actions.
export const NS='http://www.w3.org/2000/svg';
export function svg(tag,attrs={},text){const e=document.createElementNS(NS,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);if(text!==undefined)e.textContent=text;return e;}
const truncate=(s,n)=>String(s??'').length>n?String(s).slice(0,n-1)+'…':String(s??'');
export function nodeView({id,x,y,width=210,height=82,title,subtitle='',value='',detail='',kind='capability',selected=false,state='',compact=false,attributes={}}){
 const header=32,g=svg('g',{transform:'translate('+x+' '+y+')',class:'graph-node '+kind+(selected?' selected':'')+(state?' story-node '+state:''),...attributes});
 g.append(svg('rect',{width,height,class:'node-body'}),svg('rect',{width,height:header,class:'node-head'}),svg('rect',{width:4,height:header,class:'node-accent'}));
 if(compact){g.append(svg('text',{x:12,y:14,class:'node-title'},truncate(title,24)),svg('text',{x:12,y:27,class:'node-sub'},truncate(subtitle,29)));}
 else{g.append(svg('text',{x:12,y:20,class:'node-title'},truncate(title,Math.floor(width/8)-2)),svg('text',{x:12,y:48,class:'node-sub'},truncate(subtitle,Math.floor(width/6)-2)),svg('text',{x:12,y:height-12,class:value?'story-value':'node-sub'},truncate(value||detail,Math.floor(width/7)-2)));}
 return g;
}
export function relationshipPath(a,b){
 const ax=a.x+a.width/2,ay=a.y+a.height/2,bx=b.x+b.width/2,by=b.y+b.height/2,dx=bx-ax,dy=by-ay;
 const scale=n=>Math.min(n.width/2/Math.max(.001,Math.abs(dx)),n.height/2/Math.max(.001,Math.abs(dy)));
 const s=scale(a),t=scale(b),x=ax+dx*s,y=ay+dy*s,X=bx-dx*t,Y=by-dy*t,d=Math.max(1,Math.hypot(dx,dy)),bend=Math.min(45,d*.13);
 return 'M'+x+' '+y+' Q'+((x+X)/2-dy/d*bend)+' '+((y+Y)/2+dx/d*bend)+' '+X+' '+Y;
}
export function renderNetwork(canvas,{nodes=[],edges=[],width=900,height=520,markerId='network-arrow',onSelect,empty='No network selected'}={}){
 canvas.replaceChildren();canvas.setAttribute('viewBox','0 0 '+width+' '+height);
 const defs=svg('defs'),marker=svg('marker',{id:markerId,markerWidth:7,markerHeight:7,refX:6,refY:3.5,orient:'auto'});marker.append(svg('path',{d:'M0 0 L7 3.5 L0 7Z',fill:'#9aafba'}));defs.append(marker);canvas.append(defs);
 const by=new Map(nodes.map(n=>[n.id,{width:210,height:82,...n}]));
 for(const e of edges){const a=by.get(e.from),b=by.get(e.to);if(!a||!b)continue;canvas.append(svg('path',{d:e.path||relationshipPath(a,b),class:e.className||'wire',...(e.directed===false?{}:{'marker-end':'url(#'+markerId+')'})}));}
 for(const n of by.values()){const g=nodeView({...n,attributes:{'data-network-node':n.id,...n.attributes,...(onSelect?{tabindex:0,role:'button','aria-label':n.title}:{})}});if(onSelect){g.onclick=()=>onSelect(n.id);g.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();onSelect(n.id);}};}canvas.append(g);}
 if(!nodes.length)canvas.append(svg('text',{x:40,y:70,class:'node-sub'},empty));
}
export function renderProperties(container,{title,subtitle,fields=[],actions=[]}){
 const el=(tag,text,cls)=>{const e=document.createElement(tag);e.textContent=text??'';if(cls)e.className=cls;return e;};
 container.replaceChildren(el('div',title,'inspect-title'));if(subtitle)container.append(el('div',subtitle,'inspect-sub'));
 for(const field of fields)container.append(el('div',field.label,'inspect-section'),el('pre',field.value));
 for(const action of actions){const b=el('button',action.label);b.disabled=action.enabled===false;b.onclick=action.run;container.append(b);}
}

export function renderActions(container,actions=[]){
 container.replaceChildren();
 for(const a of actions){const b=document.createElement('button');b.type='button';b.textContent=a.label;b.disabled=a.enabled===false;if(a.primary)b.className='primary';if(a.title)b.title=a.title;b.onclick=a.run;container.append(b);}
}
export function renderTrail(container,trail,onJump){
 container.replaceChildren();
 trail.forEach((c,i)=>{if(i){const sep=document.createElement('span');sep.textContent=' / ';sep.className='muted';container.append(sep);}const b=document.createElement('button');b.type='button';b.textContent=c.title||c.id;b.disabled=i===trail.length-1;b.onclick=()=>onJump(i);container.append(b);});
}
// Shared viewport interaction. Domain adapters own positions and may decline dragging.
export function createViewport({canvas,viewport,zoomLabel,onMove,onSelect,initialZoom=1,minZoom=.2,maxZoom=3}){
 let zoom=initialZoom,w=900,h=520,gesture=null,suppressed=false,model=null;
 function resize(){canvas.setAttribute('width',Math.round(w*zoom));canvas.setAttribute('height',Math.round(h*zoom));if(zoomLabel)zoomLabel.textContent=Math.round(zoom*100)+'%';}
 function render(next){model=next;w=next.width??900;h=next.height??520;renderNetwork(canvas,{...next,onSelect:id=>{if(suppressed){suppressed=false;return;}onSelect?.(id);}});resize();}
 function fit(){if(!viewport.clientWidth||!viewport.clientHeight)return;zoom=Math.max(minZoom,Math.min(1.5,(viewport.clientWidth-30)/w,(viewport.clientHeight-30)/h));resize();}
 function setZoom(value){zoom=Math.max(minZoom,Math.min(maxZoom,value));resize();}
 viewport.addEventListener('pointerdown',e=>{if(e.button!==0)return;suppressed=false;const id=e.target.closest('[data-network-node]')?.getAttribute('data-network-node'),n=model?.nodes?.find(n=>n.id===id);if(n&&!onMove)return;gesture={id:n?.id,x:e.clientX,y:e.clientY,px:n?.x,py:n?.y,left:viewport.scrollLeft,top:viewport.scrollTop,moved:false};});
 window.addEventListener('pointermove',e=>{if(!gesture)return;const dx=e.clientX-gesture.x,dy=e.clientY-gesture.y;if(Math.hypot(dx,dy)>4)gesture.moved=true;if(!gesture.moved)return;if(gesture.id){onMove?.(gesture.id,{x:Math.max(10,gesture.px+dx/zoom),y:Math.max(10,gesture.py+dy/zoom)});}else{viewport.scrollLeft=gesture.left-dx;viewport.scrollTop=gesture.top-dy;}});
 for(const event of ['pointerup','pointercancel'])window.addEventListener(event,()=>{if(gesture?.moved)suppressed=true;gesture=null;});
 viewport.addEventListener('wheel',e=>{if(!e.ctrlKey&&!e.metaKey)return;e.preventDefault();setZoom(zoom*Math.exp(-e.deltaY*.002));},{passive:false});
 return {render,fit,zoomIn:()=>setZoom(zoom*1.2),zoomOut:()=>setZoom(zoom/1.2),cancel:()=>{gesture=null;suppressed=false;}};
}
