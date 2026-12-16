import {discoverConnectUsageScope} from './connectUsageReadTransport';
import type {UsageScope} from './connectUsageController';
import {usageMeters,type UsageCounts,type UsageMeter} from './connectUsageViewModel';
export type HistoryRow={kind:'recurring'|'trial'|'extra';status:'active'|'scheduled'|'expired'|'revoked';startsAtMs:number;expiresAtMs:number;meters:Partial<Record<UsageMeter,UsageCounts>>};
export type UsageHistory={schemaVersion:1;scope:UsageScope;asOfMs:number;validUntilMs:number;kind:'credit_lots';rows:HistoryRow[];nextCursor:string|null};
type Selection={appId:string;holder:{kind:'organization'|'household'|'personal';ref:string}};
const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const time=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0&&v<=8640000000000000;
const id=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const exact=(v:Record<string,unknown>,keys:string[])=>Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
export const validHistoryCursor=(v:unknown):v is string|null=>v===null||typeof v==='string'&&/^[A-Za-z0-9_-]{1,350}$/.test(v);
export function validateHistory(v:unknown,scope:UsageScope,now:number,limit:number):UsageHistory{
 const fail=()=>{throw Error('USAGE_HISTORY_UNAVAILABLE');};
 if(!record(v)||!exact(v,['schemaVersion','scope','asOfMs','validUntilMs','kind','rows','nextCursor'])||v.schemaVersion!==1||v.kind!=='credit_lots'||!record(v.scope)||!exact(v.scope,['walletId','actorRef','appId'])||!id(scope.walletId)||!id(scope.actorRef)||!id(scope.appId)||v.scope.walletId!==scope.walletId||v.scope.actorRef!==scope.actorRef||v.scope.appId!==scope.appId||!time(v.asOfMs)||!time(v.validUntilMs)||v.asOfMs>now||v.validUntilMs<=now||v.validUntilMs>now+60000||!Array.isArray(v.rows)||v.rows.length>limit||!validHistoryCursor(v.nextCursor))return fail() as never;
 const meterKeys=['granted','available','reserved','consumed','retired'];
 let previous=Number.MAX_SAFE_INTEGER;
 for(const row of v.rows){
  if(!record(row)||!exact(row,['kind','status','startsAtMs','expiresAtMs','meters'])||!['recurring','trial','extra'].includes(String(row.kind))||!['active','scheduled','expired','revoked'].includes(String(row.status))||!time(row.startsAtMs)||!time(row.expiresAtMs)||row.startsAtMs>=row.expiresAtMs||row.startsAtMs>previous||!record(row.meters))return fail() as never;
  previous=row.startsAtMs;
  const expected=row.status==='revoked'?'revoked':row.expiresAtMs<=v.asOfMs?'expired':row.startsAtMs>v.asOfMs?'scheduled':'active';
  if(row.status!==expected||Object.keys(row.meters).length!==(Object.hasOwn(row.meters,'reports')?6:5))return fail() as never;
  for(const k of [...usageMeters,...(Object.hasOwn(row.meters,'reports')?['reports']:[])]){
   const m=row.meters[k];if(!record(m)||!exact(m,meterKeys)||!meterKeys.every(k=>typeof m[k]==='number'&&Number.isSafeInteger(m[k])&&Number(m[k])>=0))return fail() as never;
   if(BigInt(m.granted as number)!==['available','reserved','consumed','retired'].reduce((sum,k)=>sum+BigInt(m[k] as number),0n)||((row.status==='expired'||row.status==='revoked')&&m.available!==0))return fail() as never;
  }
 }
 return v as unknown as UsageHistory;
}
export async function loadConnectUsageHistory(input:{selection:Selection;getIdToken:()=>Promise<string>;fetchFn?:typeof fetch;cursor:string|null;limit?:number},signal:AbortSignal,now:()=>number=Date.now){
 const limit=input.limit??5;
 if(!Number.isInteger(limit)||limit<1||limit>20||!validHistoryCursor(input.cursor))throw Error('USAGE_HISTORY_PAGE');
 const {scope,validUntilMs}=await discoverConnectUsageScope({...input,path:'/api/core/usage-scope'},signal,now);
 if(signal.aborted||now()>=validUntilMs)throw Error('USAGE_SCOPE_EXPIRED');
 const token=await input.getIdToken();
 if(signal.aborted||!token||token.length>16000||!/^[A-Za-z0-9._~-]+$/.test(token))throw Error('USAGE_HISTORY_AUTH');
 const res=await (input.fetchFn??fetch)('/api/core/usage-history',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json',Accept:'application/json','Cache-Control':'no-store'},body:JSON.stringify({selection:input.selection,cursor:input.cursor,limit}),signal,cache:'no-store',redirect:'error',credentials:'omit'});
 if(!res.ok||signal.aborted)throw Error('USAGE_HISTORY_UNAVAILABLE');
 const raw=await res.text();if(raw.length>65536||signal.aborted)throw Error('USAGE_HISTORY_UNAVAILABLE');
 const envelope:unknown=JSON.parse(raw);
 if(!record(envelope)||envelope.success!==true)throw Error('USAGE_HISTORY_UNAVAILABLE');
 const history=validateHistory(envelope.history,scope,now(),limit);
 if(signal.aborted||now()>=validUntilMs)throw Error('USAGE_SCOPE_EXPIRED');
 return {...history,validUntilMs:Math.min(history.validUntilMs,validUntilMs)};
}
