// Fixed host-configured destination; no browser-supplied URL or credential.
export function createCollective({url=process.env.SC3O_COLLECTIVE_URL,token=process.env.SC3O_COLLECTIVE_TOKEN,fetcher=fetch}={}){
 if(!url||!token)return null;
 const endpoint=new URL(url);
 if(endpoint.protocol!=='https:'&&!(endpoint.protocol==='http:'&&['127.0.0.1','localhost'].includes(endpoint.hostname)))throw Error('Collective requires HTTPS or loopback');
 if(endpoint.username||endpoint.password||endpoint.hash||endpoint.search||endpoint.pathname!=='/mcp')throw Error('Invalid Collective endpoint');
 let id=0;
 async function call(name,args){
  const requestId=++id;
  const r=await fetcher(endpoint,{method:'POST',redirect:'error',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json',Accept:'application/json, text/event-stream'},body:JSON.stringify({jsonrpc:'2.0',id:requestId,method:'tools/call',params:{name,arguments:args}}),signal:AbortSignal.timeout(20000)});
  if(!r.ok)throw Error('Collective HTTP '+r.status);
  const j=await r.json();
  if(j.id!==requestId||j.error||j.result?.isError)throw Error('Collective request failed');
  return JSON.parse(j.result.content[0].text);
 }
 return {async changes(after){if(!Number.isSafeInteger(after)||after<0)throw Error('Invalid cursor');const page=await call('get_changes',{after});if(!Array.isArray(page.records)||page.records.length>100||!Number.isSafeInteger(page.next)||page.next<after)throw Error('Invalid Collective page');return page;},identify:()=>call('identify',{})};
}
