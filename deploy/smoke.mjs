// A non-destructive check of a running server.
const url = process.env.SC3O_SMOKE_URL || 'http://127.0.0.1:8788';
const base = new URL(url);
if (base.protocol !== 'http:' || base.hostname !== '127.0.0.1' || base.pathname !== '/' || base.search || base.hash || base.username || base.password) throw Error('Use the exact local/private forwarded URL');
const r = await fetch(new URL('/healthz',base), {signal:AbortSignal.timeout(5000)});
const health = await r.json();
if (!r.ok || !health.ok || !health.runtime) throw Error('Runtime is not ready');
const workspace = await fetch(new URL('/api/workspace',base),{signal:AbortSignal.timeout(5000)});
if (!workspace.ok) throw Error('Workspace unavailable');
const state=await workspace.json();
if (!Array.isArray(state.projects) || !Array.isArray(state.runs)) throw Error('Unexpected workspace response');
console.log(JSON.stringify({ok:true,runtime:health.runtime,liveEnabled:health.liveEnabled,projects:state.projects.length,runs:state.runs.length},null,2));
