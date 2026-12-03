import test from 'node:test';
import assert from 'node:assert/strict';
import {fresh} from '../templates.mjs';
import {createGraphEditor} from '../public/graph-ui.mjs';
// Minimal DOM contract for verifying what the renderer actually emits.
class Element {
  constructor(tag='div'){this.tagName=tag;this.children=[];this.attrs={};this.dataset={};this.listeners={};this.hidden=false;this.value='';this.clientWidth=1200;}
  append(...children){this.children.push(...children);}
  replaceChildren(...children){this.children=children;}
  setAttribute(k,v){this.attrs[k]=String(v);}
  addEventListener(k,fn){this.listeners[k]=fn;}
  focus(){}
}
function descendants(n){return n.children.flatMap(x=>[x,...descendants(x)]);}
test('renderer emits actual wire paths, opens with panels closed, supports undo',()=>{
  const elements=new Map(),palette=new Element(),inspector=new Element();
  globalThis.document={getElementById(id){if(!elements.has(id))elements.set(id,new Element(id));return elements.get(id);},createElement:t=>new Element(t),createElementNS:(_,t)=>new Element(t),querySelector:s=>s==='.palette'?palette:inspector};
  globalThis.window={addEventListener(){}};
  const $=document.getElementById;let applied;const editor=createGraphEditor({onApply(_,src){applied=src;},onOpen(){},onError(msg){throw Error(msg);}});
  const p={id:'test-order',...fresh('order')};editor.reset(p,p.files[p.entry]);
  const wires=()=>descendants($('graph-canvas')).filter(x=>x.tagName==='path'&&x.attrs.class?.startsWith('wire '));
  assert.equal(wires().length,9);for(const w of wires())assert.match(w.attrs.d,/^M\d+ \d+ C[\d., -]+$/);
  assert.equal(palette.hidden,true);const node=descendants($('graph-canvas')).find(x=>x.attrs['data-node']==='allocation');node.listeners.click({});assert.equal(inspector.hidden,true);node.listeners.dblclick({target:{closest:()=>null},stopPropagation(){}});assert.equal(inspector.hidden,false);$('close-inspector').onclick();const hit=descendants($('graph-canvas')).find(x=>x.attrs.class==='edge-hit');hit.listeners.dblclick({stopPropagation(){}});assert.equal(wires().length,8);$('graph-undo').onclick();assert.equal(wires().length,9);const intake=descendants($('graph-canvas')).find(x=>x.attrs['data-node']==='@intake');intake.listeners.click({});assert.equal(inspector.hidden,true);assert.equal($('apply-graph').hidden,true);
  // Remove requested, which disconnects just that one existing wire.
  const remove=descendants($('node-inspector')).find(x=>x.tagName==='button'&&x.textContent==='×');remove.onclick();assert.equal(wires().length,8);assert.equal(editor.pending(),true);
  $('graph-undo').onclick();assert.equal(wires().length,9);assert.equal(editor.pending(),false);
  $('toggle-palette').onclick();assert.equal(palette.hidden,false);$('palette-search').value='sha256';$('palette-search').oninput();assert.equal($('graph-palette').children.length,1);$('close-palette').onclick();assert.equal(palette.hidden,true);
  editor.apply();assert.match(applied,/allocation = allocation.pep\(requested, available\)/);
});
