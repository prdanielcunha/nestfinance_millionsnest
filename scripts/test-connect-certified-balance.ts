import assert from 'node:assert/strict';
import { createConnectCertifiedBalanceHandler } from '../server/vercel-handlers/finance/connectCertifiedBalance.js';
import type { TodayOperationalBalance } from '../shared/finance/todayOperationalSummary.js';

class Result {
  statusCode = 200;
  body: any;
  headers: Record<string, string> = {};
  status(code: number) { this.statusCode = code; return this; }
  json(body: unknown) { this.body = body; return this; }
  setHeader(key: string, value: string) { this.headers[key] = value; }
}
const request = { method: 'POST', body: { financeEntityId: 'synthetic-entity-a' }, headers: {} };
let enabled = false, authorized = true, balancePermission = true, resolves = 0, reads = 0;
let entity = 'synthetic-entity-a';
let result: TodayOperationalBalance | null = { state: 'available', amountCents: 12345, reason: null };
let outage = false;
const handler = createConnectCertifiedBalanceHandler({
  enabled: () => enabled,
  resolve: async () => {
    resolves++;
    if (!authorized) throw { status: 403, error: 'PRIVATE' };
    return { db: {}, organizationId: 'synthetic-org-a', financeEntityId: entity,
      sessionList: { permissions: balancePermission ? ['finance.view', 'finance.balance.view'] : ['finance.view'] } } as any;
  },
  load: async (_db, org, id) => {
    reads++;
    assert.equal(org, 'synthetic-org-a'); assert.equal(id, 'synthetic-entity-a');
    if (outage) throw Error('PRIVATE');
    return result;
  },
});
async function call(req: any = request) { const res = new Result(); await handler(req, res as any); return res; }
assert.equal((await call()).statusCode, 404); assert.equal(resolves, 0); assert.equal(reads, 0);
enabled = true;
assert.equal((await call({...request, method:'GET'})).statusCode,405);
for (const body of [null, [], {}, { financeEntityId: '../x' }, { financeEntityId: '.' }, { financeEntityId: ' e ' }, { financeEntityId: 'e', organizationId: 'other' }]) {
  assert.equal((await call({...request, body})).statusCode,400);
}
assert.equal(resolves,0);
authorized = false; assert.equal((await call()).statusCode,403); authorized=true;
balancePermission=false; assert.equal((await call()).statusCode,403); balancePermission=true;
entity='synthetic-entity-b'; assert.equal((await call()).statusCode,403); entity='synthetic-entity-a';
assert.equal(reads,0);
const ok=await call(); assert.equal(ok.statusCode,200);
assert.deepEqual(ok.body,{schemaVersion:1,balance:{state:'available',amountCents:12345}});
assert.equal(ok.headers['Cache-Control'],'private, no-store');
result={state:'available',amountCents:-50,reason:null};
assert.equal((await call()).body.balance.amountCents,-50);
result={state:'available',amountCents:0,reason:null};
assert.equal((await call()).body.balance.amountCents,0);
for(const unavailable of [null,{state:'unavailable',amountCents:null,reason:'opening_balance_incomplete'}] as const){
  result=unavailable; assert.deepEqual((await call()).body,{schemaVersion:1,balance:{state:'unavailable',amountCents:null}});
}
result={state:'restricted',amountCents:null,reason:'permission_required'};assert.equal((await call()).statusCode,403);
result={state:'available',amountCents:Number.MAX_SAFE_INTEGER+1,reason:null};assert.equal((await call()).statusCode,503);
outage=true; const error=await call(); assert.equal(error.statusCode,503);assert(!JSON.stringify(error.body).includes('PRIVATE'));
console.log('Connect certified balance: disabled by default, canonical scope, explicit balance capability, exact cents, unavailable vs zero and minimal response passed.');
