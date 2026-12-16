import { prepareCountAssistReview } from '../../shared/finance/countAssistReview.js';
import { CONTRIBUTION_RECEIPT_METHODS, type ContributionReceiptMethod } from '../../shared/finance/contributionBreakdown.js';

export type AssistLine = { purpose:'tithe'|'offering'; receiptMethod:ContributionReceiptMethod|null; amountCents:number; uncertainFields:[] };
export type AssistPreview = {status:'restate';prompt:string;lines:[]} | {status:'review'|'clarification';prompt:string;lines:AssistLine[]};
const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const exact=(v:Record<string,unknown>,names:string[])=>Object.keys(v).length===names.length&&names.every(k=>Object.hasOwn(v,k));

/** The response is advisory. Only accept the caller's exact Count revision and
 * the supported text candidate shape. Never turn a missing method into cash. */
export function parseCountAssistPreview(raw:unknown,sessionId:string,version:number):AssistPreview {
  if(!record(raw)||raw.schemaVersion!==1||raw.countSessionId!==sessionId||raw.expectedVersion!==version||
     raw.advisoryOnly!==true||raw.requiresHumanConfirmation!==true||typeof raw.prompt!=='string'||!raw.prompt.trim()||raw.prompt.length>3000)
    throw Error('COUNT_ASSIST_INVALID_RESPONSE');
  if(raw.status==='restate'){
    if(!exact(raw,['schemaVersion','countSessionId','expectedVersion','advisoryOnly','requiresHumanConfirmation','status','prompt']))
      throw Error('COUNT_ASSIST_INVALID_RESPONSE');
    return {status:'restate',prompt:raw.prompt,lines:[]};
  }
  if(!exact(raw,['schemaVersion','countSessionId','expectedVersion','advisoryOnly','requiresHumanConfirmation','status','prompt','candidates'])||
     (raw.status!=='review'&&raw.status!=='clarification')||!record(raw.candidates)||!exact(raw.candidates,['lines'])||
     !Array.isArray(raw.candidates.lines)||raw.candidates.lines.length!==2)
    throw Error('COUNT_ASSIST_INVALID_RESPONSE');
  const lines:AssistLine[]=raw.candidates.lines.map(v=>{
    if(!record(v)||!exact(v,['purpose','receiptMethod','amountCents','uncertainFields'])||
       (v.purpose!=='tithe'&&v.purpose!=='offering')||
       (v.receiptMethod!==null&&v.receiptMethod!=='cash'&&v.receiptMethod!=='pix')||
       typeof v.amountCents!=='number'||!Number.isSafeInteger(v.amountCents)||v.amountCents<0||v.amountCents>10_000_000_000||
       !Array.isArray(v.uncertainFields)||v.uncertainFields.length!==0)
      throw Error('COUNT_ASSIST_INVALID_RESPONSE');
    return {purpose:v.purpose,receiptMethod:v.receiptMethod as 'cash'|'pix'|null,amountCents:v.amountCents,uncertainFields:[]};
  });
  if(new Set(lines.map(l=>l.purpose)).size!==2)throw Error('COUNT_ASSIST_INVALID_RESPONSE');
  const review=prepareCountAssistReview({lines});
  if(raw.status==='review' ? review.status!=='review_required' : review.status!=='clarify'||!review.issues.every(i=>i.field==='receiptMethod'&&i.reason==='missing'))
    throw Error('COUNT_ASSIST_INVALID_RESPONSE');
  return {status:raw.status as 'review'|'clarification',prompt:raw.prompt,lines};
}

/** Explicitly selected receipt methods remain advisory until the normal Count
 * form is reviewed and submitted. No zero-fill and no automatic submit. */
export function buildCountAssistForm(lines:readonly AssistLine[]):{values:Record<string,string>;totalCents:number}|null {
  if(lines.length!==2||new Set(lines.map(l=>l.purpose)).size!==2||
     lines.some(l=>!['tithe','offering'].includes(l.purpose)||!CONTRIBUTION_RECEIPT_METHODS.includes(l.receiptMethod as ContributionReceiptMethod)))
    return null;
  const review=prepareCountAssistReview({lines});
  if(review.status!=='review_required')return null;
  const values:Record<string,string>={};
  for(const line of review.lines){
    const fraction=line.amountCents%100;
    values[line.receiptMethod+':'+line.purpose]=String((line.amountCents-fraction)/100)+','+String(fraction).padStart(2,'0');
  }
  return {values,totalCents:review.totalCents};
}
