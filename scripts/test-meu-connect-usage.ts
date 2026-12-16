import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createNestFinanceUsageHandler } from '../server/vercel-handlers/system/connectUsage.js';
import { readMeuConnectUsage } from '../src/services/meuConnectUsage.js';

const manifest=JSON.parse(readFileSync('src/vendor/connect-usage/source-lock.json','utf8'));
assert.equal(manifest.repository,'prdanielcunha/millionsnest-connect');
assert.match(manifest.commit,/^[a-f0-9]{40}$/);
for(const [path,entry] of Object.entries(manifest.files) as [string,{gitBlobSha:string}][]){
 const bytes=readFileSync(path);const hash=createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
 assert.equal(hash,entry.gitBlobSha,'Shared source must remain byte-identical: '+path);
}
const organizationId='synthetic-org',selection={appId:'nestfinance',holder:{kind:'organization',ref:organizationId}};
const scope={walletId:'wallet-a',actorRef:'actor-a',appId:'nestfinance'};
const counts={granted:10,available:4,reserved:1,consumed:5,retired:0};
const now=Date.now(),validUntilMs=now+30000;
const snapshot={schemaVersion:1,scope,asOfMs:now-100,validUntilMs,meters:Object.fromEntries(['messages','voiceReplies','sttSeconds','images','pdfPages'].map(k=>[k,counts])),reportUsage:counts};
let calls=0,enabled=false;
const upstream:typeof fetch=async(url,init)=>{
 calls++;assert.deepEqual(JSON.parse(String(init?.body)),selection);assert.equal(init?.redirect,'error');
 assert.equal((init?.headers as Record<string,string>).Authorization,'Bearer synthetic-token');
 assert(String(url).startsWith('https://www.millionsnest.com/api/ecosystem/connect/usage'));
 return Response.json(String(url).endsWith('-scope')?{success:true,selection,scope,validUntilMs}:{success:true,snapshot});
};
const handlers={scope:createNestFinanceUsageHandler('scope',upstream,()=>enabled),snapshot:createNestFinanceUsageHandler('snapshot',upstream,()=>enabled)};
async function invoke(mode:'scope'|'snapshot',body:unknown=selection,headers:Record<string,string>={authorization:'Bearer synthetic-token'},method='POST'){
 let status=200,result:unknown;const res={setHeader(){},status(n:number){status=n;return res;},json(v:unknown){result=v;return res;}};
 await handlers[mode]({method,body,headers} as any,res as any);return {status,result};
}
assert.equal((await invoke('scope')).status,404);assert.equal(calls,0);enabled=true;
assert.equal((await invoke('scope',selection,{})).status,401);
assert.equal((await invoke('scope',selection,undefined,'GET')).status,405);
for(const bad of [{...selection,appId:'musicscale'},{...selection,holder:{kind:'personal',ref:organizationId}},{...selection,holder:{kind:'organization',ref:'../other'}},{...selection,walletId:'injected'}])assert.equal((await invoke('scope',bad)).status,400);
assert.equal(calls,0);
assert.equal((await invoke('scope',selection,{'x-connect-user-authorization':'Bearer synthetic-token'})).status,200);
assert.equal((await invoke('snapshot')).status,200);
let fetchCount=0;
const browser:typeof fetch=async(url,init)=>{
 fetchCount++;assert.equal(url,fetchCount%2===1?'/api/system-gateway?operation=connect-usage-scope':'/api/system-gateway?operation=connect-usage');
 assert.deepEqual(JSON.parse(String(init?.body)),selection);assert.equal(new Headers(init?.headers).get('X-Connect-User-Authorization'),'Bearer synthetic-token');
 return Response.json(fetchCount%2===1?{success:true,selection,scope,validUntilMs}:{success:true,snapshot});
};
const input={organizationId,getIdToken:async()=> 'synthetic-token',fetchFn:browser};
const result=await readMeuConnectUsage(input,new AbortController().signal,()=>now);
assert.equal(result.view.meters.length,6);assert.equal(result.view.meters[0].available,4);
await assert.rejects(()=>readMeuConnectUsage({...input,fetchFn:async(url)=>Response.json(String(url).includes('-scope')?{success:true,selection,scope,validUntilMs}:{success:true,snapshot:{...snapshot,scope:{...scope,walletId:'foreign'}}})},new AbortController().signal,()=>now));
const abort=new AbortController();abort.abort();await assert.rejects(()=>readMeuConnectUsage(input,abort.signal,()=>now));
console.log('Meu Connect: verified shared source, default-off, organization-only relay, scope binding, report meter, stale/foreign rejection passed.');
