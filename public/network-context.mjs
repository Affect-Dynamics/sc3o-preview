// Generic recursive context stack. No DOM, domain knowledge, or implicit mutation.
export function createContextStack(root){
 if(!root?.id)throw Error('Root context requires an id');
 let stack=[root];
 return {
  current:()=>stack.at(-1),
  trail:()=>stack.slice(),
  enter(context){if(!context?.id)throw Error('Context requires an id');stack.push(context);return context;},
  back(){if(stack.length>1)stack.pop();return stack.at(-1);},
  jump(index){if(!Number.isInteger(index)||index<0||index>=stack.length)throw Error('Invalid context index');stack=stack.slice(0,index+1);return stack.at(-1);},
  reset(){stack=[root];return root;}
 };
}
// Read-only or editable behavior is resolved by the adapter, never inferred from appearance.
export function contextActions(actions,context){
 return actions.filter(a=>!a.when||a.when(context)).map(a=>({...a,enabled:a.enabled!==false}));
}
