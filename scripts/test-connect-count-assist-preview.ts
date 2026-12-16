import assert from 'node:assert/strict';
import {createConnectCountSessionsHandler,createConnectCountAssistPreviewHandler} from '../server/vercel-handlers/finance/connectCountAssistPreview.js';
const count='cnt_0123456789abcdef01234567',entity='synthetic-entity',org='synthetic-org',uid='synthetic-user';
const body={financeEntityId:entity,countSessionId:count,expectedVersion:3,text:'Deu 300 de dízimo e 200 de oferta, tudo em dinheiro'};
const baseline={id:count,organizationId:org,financeEntityId:entity,version:3,status:'pending',participants:[uid,'peer'],confirmations:[{operatorUid:'peer',independentCounterUid:'peer',mode:'independent',lines:[{amountCents:98765432}],note:'PRIVATE_PEER'}]};
let session:any=baseline,enabled=false,resolved=0,reads=0,scope=entity,denied=0,exists=true;
const expected=['organizations',org,'financeEntities',entity,'countVerificationSessions',count];
function chain(index=0):any{return {collection(k:string){assert.equal(k,expected[index]);return chain(index+1);},doc(k:string){assert.equal(k,expected[index]);return chain(index+1);},async get(){assert.equal(index,expected.length);reads++;return {exists,data:()=>session};}};}
const handler=createConnectCountAssistPreviewHandler(async()=>{resolved++;if(denied)throw {status:denied};return {db:chain(),uid,organizationId:org,financeEntityId:scope} as any;},()=>enabled);
async function invoke(input:unknown=body){let status=0,result:any;const res={setHeader(k:string,v:string){if(k==='Cache-Control')assert.equal(v,'private, no-store');},status(n:number){status=n;return res;},json(v:unknown){result=v;return v;}};await handler({method:'POST',body:input} as any,res as any);assert.doesNotMatch(JSON.stringify(result),/98765432|PRIVATE_PEER|synthetic-user|peer/);return {status,result};}
const old=process.env.NESTFINANCE_COUNT_V3_ENABLED;
try{
 process.env.NESTFINANCE_COUNT_V3_ENABLED='true';
 assert.equal((await invoke()).status,404);assert.equal(resolved,0);enabled=true;
 assert.equal((await invoke({...body,uid})).status,400);assert.equal(resolved,0);
 for(const code of [401,403]){denied=code;assert.equal((await invoke()).status,code);}denied=0;assert.equal(reads,0);
 scope='foreign';assert.equal((await invoke()).status,403);assert.equal(reads,0);scope=entity;
 exists=false;assert.equal((await invoke()).status,404);exists=true;
 for(const patch of [{version:4},{participants:['peer']},{confirmations:[{operatorUid:uid}]},{status:'matched'}]){session={...baseline,...patch};assert.ok([403,409].includes((await invoke()).status));}
 session=baseline;const result=await invoke();assert.equal(result.status,200);assert.equal(result.result.advisoryOnly,true);assert.equal(result.result.requiresHumanConfirmation,true);assert.equal(result.result.status,'review');
}finally{if(old===undefined)delete process.env.NESTFINANCE_COUNT_V3_ENABLED;else process.env.NESTFINANCE_COUNT_V3_ENABLED=old;}
console.log('Connect Count advisory: disabled gate, scoped reads, blind peer redaction and no submission');

let listEnabled=false,queries=0,authFailure=0;
const ownId='cnt_1123456789abcdef01234567',foreignId='cnt_2123456789abcdef01234567',doneId='cnt_3123456789abcdef01234567';
const fixtures=[baseline,{...baseline,id:ownId,confirmations:[{operatorUid:uid}]},{...baseline,id:foreignId,participants:['peer']},{...baseline,id:doneId,status:'matched'},{...baseline,id:'cnt_4123456789abcdef01234567',financeEntityId:'foreign'}];
const listHandler=createConnectCountSessionsHandler(async()=>{
 if(authFailure)throw {status:authFailure};
 const collection={where(field:string,op:string,value:string){assert.deepEqual([field,op,value],['participants','array-contains',uid]);return {limit(n:number){assert.equal(n,101);return {async get(){queries++;return {docs:fixtures.map(s=>({id:s.id,data:()=>s}))};}};}};}};
 return {uid,organizationId:org,financeEntityId:entity,db:{collection(){return {doc(){return {collection(){return {doc(){return {collection(){return collection;}};}};}};}};}}} as any;
},()=>listEnabled);
async function list(input:unknown={financeEntityId:entity}){let status=0,result:any;const res={setHeader(k:string,v:string){if(k==='Cache-Control')assert.equal(v,'private, no-store');},status(n:number){status=n;return res;},json(v:unknown){result=v;return v;}};await listHandler({method:'POST',body:input} as any,res as any);assert.doesNotMatch(JSON.stringify(result),/98765432|PRIVATE_PEER|synthetic-user|peer/);return {status,result};}
try{
 process.env.NESTFINANCE_COUNT_V3_ENABLED='true';
 assert.equal((await list()).status,404);listEnabled=true;
 assert.equal((await list({financeEntityId:entity,uid})).status,400);
 authFailure=403;assert.equal((await list()).status,403);authFailure=0;assert.equal(queries,0);
 const found=await list();assert.equal(found.status,200);
 assert.deepEqual(found.result.sessions,[{id:count,version:3,serviceLabel:'',serviceDate:null}]);
 assert.equal(found.result.limited,false);
}finally{if(old===undefined)delete process.env.NESTFINANCE_COUNT_V3_ENABLED;else process.env.NESTFINANCE_COUNT_V3_ENABLED=old;}
console.log('Count discovery: only own pending unsubmitted sessions, no peer material.');
