import { discoverConnectUsageScope,createConnectUsageReadTransport } from './connectUsageReadTransport';
import { projectUsageView,type UsageSnapshot,type UsageView } from './connectUsageViewModel';

type Selection={appId:string;holder:{kind:'organization'|'household'|'personal';ref:string}};
export type SelectedUsage={view:Extract<UsageView,{kind:'ready'}>;validUntilMs:number;snapshot:UsageSnapshot;scope:UsageSnapshot['scope']};
export async function loadSelectedConnectUsage(input:{selection:Selection;getIdToken:()=>Promise<string>;fetchFn?:typeof fetch},signal:AbortSignal,now:()=>number=Date.now):Promise<SelectedUsage>{
  const {scope,validUntilMs}=await discoverConnectUsageScope({...input,path:'/api/core/usage-scope'},signal,now);
  if(signal.aborted||now()>=validUntilMs)throw Error('USAGE_SCOPE_EXPIRED');
  const read=createConnectUsageReadTransport({...input,path:'/api/core/usage',scope});
  const envelope=await read(scope,signal) as {success?:unknown;snapshot?:UsageSnapshot};
  const snapshot=envelope?.success===true?envelope.snapshot:null;
  const view=projectUsageView(snapshot??null,scope,now());
  if(signal.aborted||view.kind!=='ready'||!snapshot)throw Error('USAGE_READ_UNAVAILABLE');
  const deadline=Math.min(validUntilMs,snapshot.validUntilMs);
  if(now()>=deadline)throw Error('USAGE_SCOPE_EXPIRED');
  return {view,validUntilMs:deadline,snapshot,scope};
}
