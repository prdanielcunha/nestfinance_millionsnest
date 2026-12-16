import type { UsageReadPort, UsageScope } from './connectUsageController';
type Selection=Readonly<{appId:string;holder:Readonly<{kind:'organization'|'household'|'personal';ref:string}>}>;
type Config={
  // Trusted host configuration only. No default or user-supplied API route.
  path:string;selection:Selection;scope:UsageScope;
  getIdToken:()=>Promise<string>;fetchFn?:typeof fetch;
};
const id=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
/** Session-bound transport for Hub candidate POST selector contract.
 * Only sends app/holder selector, never wallet or actor claims. The host must
 * independently resolve canonical scope, identity and approved same-origin
 * proxy route; no direct cross-origin credential transmission or defaults.
 */
export function createConnectUsageReadTransport(config:Config):UsageReadPort {
  const {path,getIdToken}=config;
  const scope={...config.scope};
  const selection={appId:config.selection.appId,holder:{...config.selection.holder}};
  const fetchFn=config.fetchFn??fetch;
  if(!/^\/api\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_-]+$/.test(path)||path.length>200||
    !id(scope.walletId)||!id(scope.actorRef)||!id(scope.appId)||
    !id(selection.holder.ref)||selection.appId!==scope.appId||
    !['organization','household','personal'].includes(selection.holder.kind)||
    (selection.appId==='nestbalance'&&selection.holder.kind==='organization')||
    (selection.appId==='nestfinance'&&selection.holder.kind!=='organization'))
    throw Error('USAGE_TRANSPORT_CONFIGURATION');
  return async(expected,signal)=>{
    if(signal.aborted||expected.walletId!==scope.walletId||expected.actorRef!==scope.actorRef||expected.appId!==scope.appId)
      throw Error('USAGE_READ_SCOPE_CHANGED');
    const token=await getIdToken();
    if(signal.aborted)throw Error('USAGE_READ_SCOPE_CHANGED');
    if(typeof token!=='string'||!token||token.length>16000||!/^[A-Za-z0-9._~-]+$/.test(token))
      throw Error('USAGE_READ_AUTH_REQUIRED');
    const res=await fetchFn(path,{
      method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json',Accept:'application/json','Cache-Control':'no-store'},
      body:JSON.stringify(selection),signal,cache:'no-store',redirect:'error',credentials:'omit',
    });
    if(signal.aborted||!res.ok)throw Error('USAGE_READ_UNAVAILABLE');
    const body=await res.text();
    if(signal.aborted||body.length>65536)throw Error('USAGE_READ_UNAVAILABLE');
    try{return JSON.parse(body) as unknown;}catch{throw Error('USAGE_READ_UNAVAILABLE');}
  };
}

/** Independent authenticated discovery, never derive the expected wallet from
 * the balance payload. Hosts must abort and discard results on session/holder
 * change and refresh discovery before the deadline. No local persistence. */
export async function discoverConnectUsageScope(config:Omit<Config,'scope'>,signal:AbortSignal,now:()=>number=Date.now):Promise<{scope:UsageScope;validUntilMs:number}>{
  const {path,getIdToken}=config;
  const selection={appId:config.selection.appId,holder:{...config.selection.holder}};
  if(!/^\/api\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_-]+$/.test(path)||path.length>200||
     !id(selection.appId)||!id(selection.holder.ref)||
     (selection.appId==='nestbalance'?!['personal','household'].includes(selection.holder.kind):selection.holder.kind!=='organization'))
    throw Error('USAGE_TRANSPORT_CONFIGURATION');
  if(signal.aborted)throw Error('USAGE_READ_SCOPE_CHANGED');
  const token=await getIdToken();
  if(signal.aborted)throw Error('USAGE_READ_SCOPE_CHANGED');
  if(typeof token!=='string'||!token||token.length>16000||!/^[A-Za-z0-9._~-]+$/.test(token))throw Error('USAGE_READ_AUTH_REQUIRED');
  const res=await (config.fetchFn??fetch)(path,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json',Accept:'application/json','Cache-Control':'no-store'},
    body:JSON.stringify(selection),signal,cache:'no-store',redirect:'error',credentials:'omit'});
  if(signal.aborted||!res.ok)throw Error('USAGE_READ_UNAVAILABLE');
  const raw=await res.text();
  if(signal.aborted||raw.length>8192)throw Error('USAGE_READ_UNAVAILABLE');
  const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
  const payload:unknown=JSON.parse(raw),current=now();
  if(!record(payload)||payload.success!==true||!record(payload.selection)||Object.keys(payload.selection).length!==2||payload.selection.appId!==selection.appId||
     !record(payload.selection.holder)||Object.keys(payload.selection.holder).length!==2||payload.selection.holder.kind!==selection.holder.kind||
     payload.selection.holder.ref!==selection.holder.ref||!record(payload.scope)||Object.keys(payload.scope).length!==3||
     payload.scope.appId!==selection.appId||!id(payload.scope.walletId)||!id(payload.scope.actorRef)||
     typeof payload.validUntilMs!=='number'||!Number.isSafeInteger(payload.validUntilMs)||payload.validUntilMs<=current||payload.validUntilMs>current+60000)
    throw Error('USAGE_READ_UNAVAILABLE');
  return {scope:{walletId:payload.scope.walletId,actorRef:payload.scope.actorRef,appId:selection.appId},validUntilMs:payload.validUntilMs};
}
