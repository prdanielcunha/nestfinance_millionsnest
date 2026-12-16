import { prepareCountAssistReview, type CountAssistReview } from './countAssistReview.js';
import { CONTRIBUTION_RECEIPT_METHODS } from './contributionBreakdown.js';

/**
 * Pure proposal-repair boundary. Input is the caller's OWN current draft,
 * loaded from verified server state; never a peer's submission.
 * Caller must bind actor, tenant, count, task, prompt, revision, replay and
 * authorization outside this module. No storage, confirmation or Count write.
 */
type Issue = Extract<CountAssistReview, {status:'clarify'}>['issues'][number];
type Field = 'purpose' | 'receiptMethod' | 'amountCents' | 'controlTotalCents';
type Locale = 'pt-BR' | 'en' | 'es';
type RecordValue = Record<string, unknown>;
const record = (v: unknown): v is RecordValue => !!v && typeof v === 'object' && !Array.isArray(v);
const keys = (v: RecordValue, allowed: string[]) => Object.keys(v).every(k => allowed.includes(k));
const isCents = (v: unknown, limit: number): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 && v <= limit;
const validPurpose = (v: unknown) => typeof v === 'string' && ['tithe','offering','other'].includes(v);
const validMethod = (v: unknown) => typeof v === 'string' && (CONTRIBUTION_RECEIPT_METHODS as readonly string[]).includes(v);
const fixable = (issue: Issue): issue is Issue & {field: Field} => issue.field !== 'lines';
const locales = ['pt-BR','en','es'] as const;
const copy = {
  'pt-BR': {
    names: {tithe:'dízimos',offering:'ofertas',other:'outras contribuições'},
    methods: {cash:'dinheiro',pix:'Pix',card:'cartão',bank_transfer:'transferência',other:'outro meio'},
    field: {purpose:'O que esse valor representa?',receiptMethod:'Como esse valor foi recebido?',amountCents:'Qual é o valor exato?',controlTotalCents:'Qual é o total exato da contagem?'},
    restart:'Pode me explicar a contagem novamente?', total:'Total', confirm:'Está tudo correto? Posso confirmar?', heading:'Entendi! Sua contagem ficou assim:',
    category:(p:string)=>'Qual é o valor exato de '+p+'?', method:(p:string)=>'Como você recebeu '+p+'?', uncertain:(p:string,m:string)=>'Em '+p+', li '+m+'. Está certo?', mismatch:'A soma não bate com o total informado. Qual é o total correto?',
  },
  en: {
    names: {tithe:'tithes',offering:'offerings',other:'other contributions'},
    methods: {cash:'cash',pix:'Pix',card:'card',bank_transfer:'bank transfer',other:'other method'},
    field: {purpose:'What is this amount for?',receiptMethod:'How was this amount received?',amountCents:'What is the exact amount?',controlTotalCents:'What is the exact count total?'},
    restart:'Could you explain the count again?', total:'Total', confirm:'Is everything correct? May I confirm?', heading:'Got it! Here is your count:',
    category:(p:string)=>'What is the exact amount of '+p+'?', method:(p:string)=>'How did you receive '+p+'?', uncertain:(p:string,m:string)=>'For '+p+', I read '+m+'. Is that correct?', mismatch:'The sum differs from the stated total. What is the correct total?',
  },
  es: {
    names: {tithe:'diezmos',offering:'ofrendas',other:'otras contribuciones'},
    methods: {cash:'efectivo',pix:'Pix',card:'tarjeta',bank_transfer:'transferencia',other:'otro medio'},
    field: {purpose:'¿A qué corresponde este valor?',receiptMethod:'¿Cómo se recibió este valor?',amountCents:'¿Cuál es el valor exacto?',controlTotalCents:'¿Cuál es el total exacto del conteo?'},
    restart:'¿Puedes explicar el conteo de nuevo?', total:'Total', confirm:'¿Está todo correcto? ¿Puedo confirmar?', heading:'¡Entendido! Tu conteo quedó así:',
    category:(p:string)=>'¿Cuál es el valor exacto de '+p+'?', method:(p:string)=>'¿Cómo recibiste '+p+'?', uncertain:(p:string,m:string)=>'En '+p+', leí '+m+'. ¿Es correcto?', mismatch:'La suma no coincide con el total indicado. ¿Cuál es el total correcto?',
  },
} as const;
const money = (v:number,locale:Locale) => new Intl.NumberFormat(locale,{style:'currency',currency:'BRL'}).format(v/100);
function rowAt(input:unknown,row:number|null):RecordValue|null {
  if(!record(input)||!Array.isArray(input.lines)||row===null||!Number.isSafeInteger(row)||row<0||row>=input.lines.length)return null;
  const v=input.lines[row];return record(v)?v:null;
}
export type CountAssistPrompt =
  | {kind:'clarification'; issue:Issue & {field:Field}; text:string; canConfirmSuggestedValue:boolean}
  | {kind:'restate';text:string}
  | {kind:'review';text:string;totalCents:number;requiresHumanConfirmation:true};
export function describeCountAssistProposal(input:unknown,locale:Locale='pt-BR'):CountAssistPrompt {
  const lang=locales.includes(locale)?locale:'pt-BR', t=copy[lang];
  const review=prepareCountAssistReview(input);
  if(review.status==='review_required'){
    const lines=review.lines.map(l=>t.names[l.purpose]+' ('+t.methods[l.receiptMethod]+'): '+money(l.amountCents,lang));
    return {kind:'review',text:[t.heading,...lines,t.total+': '+money(review.totalCents,lang),t.confirm].join('\n'),totalCents:review.totalCents,requiresHumanConfirmation:true};
  }
  const issue=review.issues[0];
  if(!issue||!fixable(issue))return {kind:'restate',text:t.restart};
  const row=rowAt(input,issue.row);
  // Use a category label only if that category itself is not uncertain.
  const label=row&&validPurpose(row.purpose)&&Array.isArray(row.uncertainFields)&&!row.uncertainFields.includes('purpose')?t.names[row.purpose as keyof typeof t.names]:null;
  const canConfirmSuggestedValue=issue.field==='amountCents'&&issue.reason==='uncertain'&&!!label&&!!row&&isCents(row.amountCents,10_000_000_000);
  const text=canConfirmSuggestedValue&&row&&label?t.uncertain(label,money(row.amountCents as number,lang)):
    issue.field==='amountCents'&&label?t.category(label):
    issue.field==='receiptMethod'&&label?t.method(label):
    issue.field==='controlTotalCents'&&issue.reason==='mismatch'?t.mismatch:t.field[issue.field];
  return {kind:'clarification',issue,text,canConfirmSuggestedValue};
}
export type CountAssistRepairResult =
  | {status:'rejected'}
  | {status:'revised';candidate:RecordValue;review:CountAssistReview;requiresNewConfirmation:true};
/** Answer must be typed by trusted dialogue parsing; never interpret a bare "yes" here. */
export function repairCountAssistProposal(input:unknown, answer:unknown):CountAssistRepairResult {
  if(!record(input)||!keys(input,['lines','controlTotalCents'])||!Array.isArray(input.lines)||!record(answer)||!keys(answer,['row','field','value']))return {status:'rejected'};
  const prompt=describeCountAssistProposal(input);
  // Only the currently asked question can be repaired; stale row or field
  // cannot overwrite another value. Caller must also enforce revision CAS.
  if(prompt.kind!=='clarification'||answer.row!==prompt.issue.row||answer.field!==prompt.issue.field)return {status:'rejected'};
  const field=prompt.issue.field,value=answer.value;
  if(field==='controlTotalCents'){
    if(!isCents(value,20_000_000_000))return {status:'rejected'};
    const candidate={...input,controlTotalCents:value};
    return {status:'revised',candidate,review:prepareCountAssistReview(candidate),requiresNewConfirmation:true};
  }
  const row=rowAt(input,prompt.issue.row);
  if(!row||!Array.isArray(row.uncertainFields)||prompt.issue.row===null)return {status:'rejected'};
  if(field==='purpose'&&!validPurpose(value)||field==='receiptMethod'&&!validMethod(value)||field==='amountCents'&&!isCents(value,10_000_000_000))return {status:'rejected'};
  const lines=input.lines.map((l,i)=>i===prompt.issue.row?{...row,[field]:value,uncertainFields:(row.uncertainFields as unknown[]).filter(f=>f!==field)}:l);
  const candidate={...input,lines};
  return {status:'revised',candidate,review:prepareCountAssistReview(candidate),requiresNewConfirmation:true};
}
