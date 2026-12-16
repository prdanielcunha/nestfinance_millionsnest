import assert from 'node:assert/strict';
import { parseCountAssistPreview,buildCountAssistForm } from '../src/services/countAssistPreviewModel.js';
import { extractSimpleCountText } from '../shared/finance/countAssistText.js';

const sessionId='cnt_0123456789abcdef01234567',version=3;
const base={schemaVersion:1,countSessionId:sessionId,expectedVersion:version,advisoryOnly:true,requiresHumanConfirmation:true,prompt:'Confira os valores'};
const exact=extractSimpleCountText('Deu 300 de dízimo e 200 de oferta, tudo em dinheiro');
assert.equal(exact.status,'candidate');
if(exact.status!=='candidate')throw Error('candidate');
const input={...base,status:'review',candidates:exact.candidates};
const preview=parseCountAssistPreview(input,sessionId,version);
assert.deepEqual(buildCountAssistForm(preview.lines),{values:{'cash:tithe':'300,00','cash:offering':'200,00'},totalCents:50000});
const unclear=extractSimpleCountText('Deu 300 de dízimo e 200 de oferta');
if(unclear.status!=='candidate')throw Error('candidate');
const unresolved=parseCountAssistPreview({...base,status:'clarification',candidates:unclear.candidates},sessionId,version);
assert.equal(buildCountAssistForm(unresolved.lines),null);
const clarified=unresolved.lines.map(line=>({...line,receiptMethod:line.purpose==='tithe'?'pix' as const:'cash' as const}));
assert.deepEqual(buildCountAssistForm(clarified),{values:{'pix:tithe':'300,00','cash:offering':'200,00'},totalCents:50000});
const restate=parseCountAssistPreview({...base,status:'restate'},sessionId,version);
assert.deepEqual(restate.lines,[]);assert.equal(buildCountAssistForm(restate.lines),null);
for(const bad of [{...input,expectedVersion:2},{...input,countSessionId:'other'},{...input,advisoryOnly:false},{...input,requiresHumanConfirmation:false},{...input,peer:'PRIVATE'},{...input,status:'clarification'},{...input,candidates:{lines:[exact.candidates.lines[0],exact.candidates.lines[0]]}},{...input,candidates:{lines:[{...exact.candidates.lines[0],amountCents:1.5},exact.candidates.lines[1]]}},{...input,candidates:{lines:[{...exact.candidates.lines[0],uncertainFields:['amountCents']},exact.candidates.lines[1]]}}]){
 assert.throws(()=>parseCountAssistPreview(bad,sessionId,version),/COUNT_ASSIST_INVALID_RESPONSE/);
}
const zero=preview.lines.map(line=>({...line,amountCents:0}));
assert.deepEqual(buildCountAssistForm(zero),{values:{'cash:tithe':'0,00','cash:offering':'0,00'},totalCents:0});
assert.equal(buildCountAssistForm([preview.lines[0]]),null);
console.log('Count Assist native model: exact revision, no missing-method defaults, manual clarification, zero, invalid/foreign DTO and advisory import passed.');
