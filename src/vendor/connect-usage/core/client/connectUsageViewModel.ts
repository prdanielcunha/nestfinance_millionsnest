/** Candidate display contract; Hub #524 remains the only commercial authority.
 * The host must obtain the snapshot via an authenticated, authorized API.
 * Scope matching is defense in depth, not authentication. No local wallet. */
export const usageMeters = ['messages','voiceReplies','sttSeconds','images','pdfPages'] as const;
type LegacyUsageMeter = typeof usageMeters[number];
export type UsageMeter = LegacyUsageMeter|'reports';
export type UsageCounts = Readonly<{granted:number;available:number;reserved:number;consumed:number;retired:number}>;
type Scope = Readonly<{walletId:string;actorRef:string;appId:string}>;
export type UsageSnapshot = Readonly<{
  schemaVersion:1; scope:Scope; asOfMs:number; validUntilMs:number;
  meters:Readonly<Record<LegacyUsageMeter,UsageCounts>>;
  reportUsage?:UsageCounts;
}>;
export type UsageView = {kind:'unavailable'} | {kind:'ready';asOfMs:number;meters:ReadonlyArray<UsageCounts & {id:UsageMeter;availablePercent:number}>};
const uint=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
const id=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const scopeKeys=['walletId','actorRef','appId'] as const;
const counts=['granted','available','reserved','consumed','retired'] as const;
export function projectUsageView(snapshot:UsageSnapshot|null,expected:Scope,nowMs:number):UsageView {
  const unavailable={kind:'unavailable'} as const;
  if(!snapshot||snapshot.schemaVersion!==1||!expected||!snapshot.scope||
    !scopeKeys.every(k=>id(expected[k])&&snapshot.scope[k]===expected[k])||
    !uint(nowMs)||!uint(snapshot.asOfMs)||!uint(snapshot.validUntilMs)||
    snapshot.asOfMs>8_640_000_000_000_000||snapshot.validUntilMs>8_640_000_000_000_000||
    snapshot.asOfMs>nowMs||nowMs>=snapshot.validUntilMs||!snapshot.meters||
    Object.keys(snapshot.meters).length!==usageMeters.length)return unavailable;
  const meters: Array<UsageCounts & {id:UsageMeter;availablePercent:number}>=[];
  const reportAware=Object.hasOwn(snapshot,'reportUsage');
  const selected:readonly UsageMeter[]=reportAware?[...usageMeters,'reports']:usageMeters;
  for(const meter of selected){
    const m=meter==='reports'?snapshot.reportUsage:snapshot.meters[meter];
    if(!m||(meter!=='reports'&&!Object.hasOwn(snapshot.meters,meter))||Object.keys(m).length!==counts.length||
      !counts.every(k=>Object.hasOwn(m,k)&&uint(m[k])))return unavailable;
    const parts=BigInt(m.available)+BigInt(m.reserved)+BigInt(m.consumed)+BigInt(m.retired);
    if(parts!==BigInt(m.granted))return unavailable;
    const availablePercent=m.granted===0?0:Number(BigInt(m.available)*100n/BigInt(m.granted));
    meters.push({id:meter,granted:m.granted,available:m.available,reserved:m.reserved,consumed:m.consumed,retired:m.retired,availablePercent});
  }
  return {kind:'ready',asOfMs:snapshot.asOfMs,meters};
}
