import assert from 'node:assert/strict';
import { createCountAssistPreviewHandler } from '../server/vercel-handlers/finance/countVerificationsAssistPreview.js';
import { assertCountTeamDraftBoundary } from '../server/vercel-handlers/finance/countTeamOperationPolicy.js';

const count='cnt_0123456789abcdef01234567';
const valid={financeEntityId:'synthetic-entity',countSessionId:count,expectedVersion:3,text:'Deu 300 de dízimo e 200 de oferta, tudo em dinheiro'};
const baseline={id:count,organizationId:'synthetic-org',financeEntityId:valid.financeEntityId,version:3,status:'pending',participants:['synthetic-actor','synthetic-peer'],confirmations:[{operatorUid:'synthetic-peer',independentCounterUid:'synthetic-peer',mode:'independent',lines:[{amountCents:98765432}],privateNote:'PEER_PRIVATE'}]};
let session:Record<string,any>=baseline, actor='synthetic-actor', org='synthetic-org', entity=valid.financeEntityId, calls=0, denied:number|null=null;
const handler=createCountAssistPreviewHandler(async (_req,e,c)=>{
 calls++;
 assert.equal(e,valid.financeEntityId);assert.equal(c,count);
 if(denied!==null)throw {status:denied,secret:'PRIVATE_ERROR'};
 return {uid:actor,organizationId:org,financeEntityId:entity,session};
});
async function invoke(body:unknown=valid,method='POST'){
 let status=200,result:any,cache='';
 const res={setHeader(k:string,v:string){if(k==='Cache-Control')cache=v;},status(s:number){status=s;return res;},json(v:unknown){result=v;return res;}};
 await handler({method,body} as any,res as any);
 assert.equal(cache,'private, no-store');
 assert.doesNotMatch(JSON.stringify(result),/PEER_PRIVATE|PRIVATE_ERROR|98765432|synthetic-peer|synthetic-actor/);
 return {status,result};
}
const oldAssist=process.env.NESTFINANCE_COUNT_ASSIST_PREVIEW_ENABLED,oldCount=process.env.NESTFINANCE_COUNT_V3_ENABLED;
try {
 delete process.env.NESTFINANCE_COUNT_ASSIST_PREVIEW_ENABLED;
 process.env.NESTFINANCE_COUNT_V3_ENABLED='true';
 assert.equal((await invoke()).status,404);
 assert.equal(calls,0);
 process.env.NESTFINANCE_COUNT_ASSIST_PREVIEW_ENABLED='true';
 delete process.env.NESTFINANCE_COUNT_V3_ENABLED;
 assert.equal((await invoke()).status,404);assert.equal(calls,0);
 process.env.NESTFINANCE_COUNT_V3_ENABLED='true';
 assert.equal((await invoke(valid,'GET')).status,405);
 for(const bad of [null,{}, {...valid,uid:'injected'}, {...valid,mode:'assisted'}, {...valid,organizationId:'injected'}, {...valid,financeEntityId:'../other'}, {...valid,text:'x'.repeat(501)}, {...valid,expectedVersion:'3'}, {...valid,locale:'xx'}])assert.equal((await invoke(bad)).status,400);
 assert.equal(calls,0);
 for(const status of [401,403,404,503]){
  denied=status;assert.equal((await invoke()).status,status);
 }
 denied=null;
 actor='synthetic-unassigned';assert.equal((await invoke()).status,403);actor='synthetic-actor';
 entity='other-entity';assert.equal((await invoke()).status,403);entity=valid.financeEntityId;
 org='other-org';assert.equal((await invoke()).status,404);org='synthetic-org';
 for(const changed of [{version:4},{status:'matched'},{status:'divergent'},{confirmations:[{operatorUid:actor}]},{confirmations:null}]){
  session={...baseline,...changed};assert.equal((await invoke()).status,409);
 }
 session=baseline;
 const ready=await invoke();assert.equal(ready.status,200);assert.equal(ready.result.status,'review');assert.equal(ready.result.advisoryOnly,true);assert.equal(ready.result.requiresHumanConfirmation,true);assert.match(ready.result.prompt,/500,00/);
 const unclear=await invoke({...valid,text:'Deu 300 de dízimo e 200 de oferta'});assert.equal(unclear.result.status,'clarification');
 const approx=await invoke({...valid,text:'Deu 300 de dízimo e 200 e pouco de oferta'});assert.equal(approx.result.status,'restate');assert.equal(approx.result.candidates,undefined);
 const en=await invoke({...valid,locale:'en'});assert.match(en.result.prompt,/May I confirm/);
 const es=await invoke({...valid,locale:'es'});assert.match(es.result.prompt,/Puedo confirmar/);
 assert.doesNotThrow(()=>assertCountTeamDraftBoundary({granted:true,permissions:['finance.count.execute']},'count-verifications-assist-preview'));
 assert.throws(()=>assertCountTeamDraftBoundary({granted:true,permissions:['finance.count.view']},'count-verifications-assist-preview'));
} finally {
 if(oldAssist===undefined)delete process.env.NESTFINANCE_COUNT_ASSIST_PREVIEW_ENABLED;else process.env.NESTFINANCE_COUNT_ASSIST_PREVIEW_ENABLED=oldAssist;
 if(oldCount===undefined)delete process.env.NESTFINANCE_COUNT_V3_ENABLED;else process.env.NESTFINANCE_COUNT_V3_ENABLED=oldCount;
}
console.log('Count Assist preview: disabled flags, authenticated context, scope, own-participant, version, redaction and advisory response');
