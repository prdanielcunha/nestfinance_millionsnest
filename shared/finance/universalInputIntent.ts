import type { UniversalEvidenceDocumentType } from './universalEvidenceReview.js';

export type UniversalInputDirection = 'income' | 'expense' | 'transfer' | null;
export type UniversalInputPaymentMethod =
  | 'cash'
  | 'pix'
  | 'bank_transfer'
  | 'debit_card'
  | 'credit_card'
  | 'bank_slip'
  | 'check'
  | null;

export type UniversalTextIntent = {
  direction: UniversalInputDirection;
  amountCents: number | null;
  occurredAt: string | null;
  paymentMethod: UniversalInputPaymentMethod;
  confidence: 'high' | 'medium' | 'low';
  sourceText: string;
  clarification?: 'amount' | 'date' | 'operation' | 'scheduled' | 'multiple';
};

const normalize = (value: string) =>
  value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

function localIsoDate(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

const DATE_TOKEN = /\b(?:20\d{2}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}[/-]\d{1,2}(?:[/-](?:20)?\d{2})?)\b/g;
function parseDate(text: string, now: Date): string | null {
  const candidates = Array.from(text.matchAll(DATE_TOKEN));
  const today = /\b(hoje|today|hoy)\b/.test(text);
  const yesterday = /\b(ontem|yesterday|ayer)\b/.test(text);
  if (candidates.length + Number(today) + Number(yesterday) !== 1) return null;
  if (today) return localIsoDate(now);
  if (yesterday) {
    const date = new Date(now); date.setDate(date.getDate() - 1); return localIsoDate(date);
  }
  const fields = candidates[0][0].split(/[-/]/).map(Number);
  const iso = /^\d{4}/.test(candidates[0][0]);
  const [year,month,day] = iso ? fields : [fields.length === 3 ? fields[2] < 100 ? 2000 + fields[2] : fields[2] : now.getFullYear(),fields[1],fields[0]];
  const date = new Date(year,month-1,day,12);
  return date.getFullYear()===year&&date.getMonth()===month-1&&date.getDate()===day ? localIsoDate(date) : null;
}

const UNITS:Record<string,number>={um:1,uma:1,dois:2,duas:2,tres:3,quatro:4,cinco:5,seis:6,sete:7,oito:8,nove:9,dez:10,onze:11,doze:12,treze:13,catorze:14,quatorze:14,quinze:15,dezesseis:16,dezessete:17,dezoito:18,dezenove:19};
const TENS:Record<string,number>={vinte:20,trinta:30,quarenta:40,cinquenta:50,sessenta:60,setenta:70,oitenta:80,noventa:90};
const HUNDREDS:Record<string,number>={cento:100,duzentos:200,duzentas:200,trezentos:300,trezentas:300,quatrocentos:400,quatrocentas:400,quinhentos:500,quinhentas:500,seiscentos:600,seiscentas:600,setecentos:700,setecentas:700,oitocentos:800,oitocentas:800,novecentos:900,novecentas:900};
const own=(o:Record<string,number>,k:string)=>Object.hasOwn(o,k);
function underThousand(s:string):number|null{
  if(s==='cem')return 100;
  if(own(UNITS,s))return UNITS[s];
  if(own(TENS,s))return TENS[s];
  const parts=s.split(' e ');
  if(parts.length===2&&own(TENS,parts[0])&&own(UNITS,parts[1])&&UNITS[parts[1]]<10)return TENS[parts[0]]+UNITS[parts[1]];
  if(own(HUNDREDS,parts[0])){
    if(parts.length===1)return parts[0]==='cento'?null:HUNDREDS[parts[0]];
    const tail=underThousand(parts.slice(1).join(' e '));
    return tail!==null&&tail<100?HUNDREDS[parts[0]]+tail:null;
  }
  return null;
}
// Parse the ENTIRE contiguous written amount, never a trailing "mil" alone.
// Unsupported scale combinations and fractional expressions require review.
function wordsToReais(s:string):number|null{
  let rest=s,total=0;
  const million=/^(?:(.+) )?(milhao|milhoes)(?: (.*))?$/.exec(rest);
  if(million){
    const count=million[1]?underThousand(million[1]):null;
    if(count===null||count<1||(count===1)!==(million[2]==='milhao'))return null;
    total=count*1_000_000;
    rest=(million[3]??'').replace(/^e /,'');
    if(million[3]!==undefined&&!rest)return null;
  }
  const thousand=/^(?:(.+) )?mil(?: (.*))?$/.exec(rest);
  if(thousand){
    const count=thousand[1]?underThousand(thousand[1]):1;
    if(count===null||count<1)return null;
    total+=count*1000;
    rest=(thousand[2]??'').replace(/^e /,'');
    if(thousand[2]!==undefined&&!rest)return null;
  }
  if(rest){
    const tail=underThousand(rest);
    if(tail===null)return null;
    total+=tail;
  }
  return Number.isSafeInteger(total)&&total>0&&total<=100_000_000?total:null;
}
const WORD_PATTERN = [...Object.keys(UNITS),...Object.keys(TENS),...Object.keys(HUNDREDS),'cem','mil','milhao','milhoes','bilhao','bilhoes','trilhao','trilhoes','zero'].sort((a,b)=>b.length-a.length).join('|');
const WORD_AMOUNT=new RegExp('\\b(?:'+WORD_PATTERN+')(?: (?:e )?(?:'+WORD_PATTERN+'))*\\b','g');
function numericCents(raw:string):number|null{
  const s=raw.trim();
  let normalized=s;
  if(/^\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?$/.test(s))normalized=s.replace(/\./g,'').replace(',','.');
  else if(/^\d{1,3}(?:,\d{3}){2,}(?:\.\d{1,2})?$/.test(s)||/^\d{1,3}(?:,\d{3})+\.\d{1,2}$/.test(s))normalized=s.replace(/,/g,'');
  else if(/^\d+(?:[.,]\d{1,2})?$/.test(s))normalized=s.replace(',','.');
  else return null;
  const [whole,fraction='']=normalized.split('.');
  const result=Number(whole)*100+Number(fraction.padEnd(2,'0'));
  return Number.isSafeInteger(result)&&result>0&&result<=10_000_000_000?result:null;
}
function amountCandidates(text:string):number[]|null{
  const withoutDates=text.replace(DATE_TOKEN,' ');
  // Mixed digit/word scales, fractional speech and shorthand require an
  // explicit monetary value. Do not quietly interpret "2 mil" as R$2.
  if(/\d\s*(?:mil|milhao|milhoes|bilhao|bilhoes|trilhao|trilhoes|k|mi)\b|\b(?:e meio|e meia|meio milhao|meia centena|meia duzia)\b/.test(withoutDates))return null;
  // Reject signed, percent, quantities/ranges, ambiguous decimals and
  // numerical fragments instead of matching a prefix of a monetary value.
  if(/(?:^|[\s$])[-+]\s*\d|\d\s*%|\d\s*(?:a|ate|to)\s*\d|\d\s+\d|\d[.,][.,]|\b(?:centavos|cents|centimos)\b/.test(withoutDates))return null;
  const values:number[]=[];
  for(const match of withoutDates.matchAll(/\d+(?:[.,]\d+)*/g)){
    const i=match.index!;
    if(/[a-z]/.test(withoutDates[i-1]||'')||/[a-z]/.test(withoutDates[i+match[0].length]||''))return null;
    const value=numericCents(match[0]);if(value===null)return null;
    values.push(value);
  }
  // Written amounts are bounded to single Portuguese number expressions.
  for(const match of withoutDates.matchAll(WORD_AMOUNT)){
    // "uma conta"/"um boleto" is an article, not a monetary amount.
    if(/^(um|uma|dois|duas)$/.test(match[0])&&!/^\s+(?:reais?|real)\b/.test(withoutDates.slice(match.index!+match[0].length)))continue;
    const value=wordsToReais(match[0]);
    if(value===null)return null;
    values.push(value*100);
  }
  return values;
}
function parseAmountCents(text:string):number|null{
  // Exactly one explicit self-correction: the earlier value is replaced,
  // not added. A correction with several amounts on either side is unclear.
  const parts=text.split(/(?:[,;.!…]\s*|\s+)(?:nao,\s*|quer dizer\s*,?\s*|corrigindo\s*[:,]?\s*|na verdade\s*,?\s*)/);
  if(parts.length===2){
    const a=amountCandidates(parts[0]),b=amountCandidates(parts[1]);
    return a?.length===1&&b?.length===1?b[0]:null;
  }
  if(parts.length!==1)return null;
  const values=amountCandidates(text);
  return values?.length===1?values[0]:null;
}

export function parseUniversalTextIntent(rawText: string, now = new Date()): UniversalTextIntent {
  const trimmed = rawText.trim();
  const sourceText = trimmed.slice(0, 1000);
  if(trimmed.length>1000)return {direction:null,amountCents:null,occurredAt:null,paymentMethod:null,confidence:'low',sourceText,clarification:'multiple'};
  const text = normalize(sourceText);

  const transfer = /\b(transferi|transferir|transferred|traspase)\b/.test(text) || /^(?:transferencia|transfer)\b/.test(text);
  const income = /\b(recebi|recebimento|entrada|entrou|dizimo|oferta|doacao|income|received|deposit received|ingreso|recibi|ofrenda|diezmo|donacion)\b/.test(text);
  const expense = /\b(paguei|pagamento|comprei|compra|despesa|saida|gastei|paid|payment|purchase|expense|spent|pague|gasto|compra|salida)\b/.test(text);

  let direction: UniversalInputDirection = null;
  if (transfer && !income && !expense) direction = 'transfer';
  else if (income && !expense && !transfer) direction = 'income';
  else if (expense && !income && !transfer) direction = 'expense';

  let paymentMethod: UniversalInputPaymentMethod = null;
  if (/\bpix\b/.test(text)) paymentMethod = 'pix';
  else if (/\b(dinheiro|cash|efectivo)\b/.test(text)) paymentMethod = 'cash';
  else if (/\b(transferencia bancaria|bank transfer|transferencia bancar)\b/.test(text)) paymentMethod = 'bank_transfer';
  else if (/\b(cartao de debito|debit card|tarjeta de debito)\b/.test(text)) paymentMethod = 'debit_card';
  else if (/\b(cartao de credito|credit card|tarjeta de credito)\b/.test(text)) paymentMethod = 'credit_card';
  else if (/\b(boleto|bank slip)\b/.test(text)) paymentMethod = 'bank_slip';
  else if (/\b(cheque|check)\b/.test(text)) paymentMethod = 'check';

  const methods = [
    /\bpix\b/, /\b(dinheiro|cash|efectivo)\b/, /\b(transferencia bancaria|bank transfer)\b/,
    /\b(cartao de debito|debit card|tarjeta de debito)\b/, /\b(cartao de credito|credit card|tarjeta de credito)\b/,
    /\b(boleto|bank slip)\b/, /\b(cheque|check)\b/,
  ].filter(p=>p.test(text)).length;
  if(methods>1)paymentMethod=null;
  let amountCents = parseAmountCents(text);
  const occurredAt = parseDate(text, now);
  let clarification: UniversalTextIntent['clarification'];
  if(/\b(agendad[oa]s?|agendei|agendar|scheduled|programad[oa]s?|pendente|pending|amanha|tomorrow|manana|vou pagar|vou receber|a pagar|a receber|will pay|will receive)\b/.test(text)||occurredAt!==null&&occurredAt>localIsoDate(now)){
    direction=null;clarification='scheduled';
  }else if(/\b(nao\s+(?:paguei|recebi|transferi|comprei|gastei)|not paid|did not pay|no pague|cancelad[oa]s?|estornad[oa]s?|reversed)\b/.test(text)){
    direction=null;clarification='operation';
  }else if([transfer,income,expense].filter(Boolean).length>1||methods>1||
    Array.from(text.matchAll(/\b(?:paguei|comprei|gastei|recebi|transferi|paid|bought|spent|received|transferred|pague|recibi|traspase)\b/g)).length>1){
    direction=null;amountCents=null;clarification='multiple';
  }else if(/\b(cerca de|aproximadamente|mais ou menos|uns|umas|e pouco|about|around|approximately|aproximado|parcelas?|installments?|cuotas?|unidades?|vezes)\b/.test(text)){
    amountCents=null;clarification='amount';
  }else if(!direction)clarification='operation';
  else if(!amountCents)clarification='amount';
  else if(!occurredAt)clarification='date';
  const recognized = [direction, amountCents, occurredAt].filter(Boolean).length;
  const confidence = clarification ? 'low' : recognized === 3 ? 'high' : recognized >= 2 ? 'medium' : 'low';

  return { direction, amountCents, occurredAt, paymentMethod, confidence, sourceText, ...(clarification ? {clarification} : {}) };
}

export function classifyUniversalDocumentIntent(input: {
  filename?: string | null;
  sharedText?: string | null;
}): UniversalEvidenceDocumentType {
  const text = normalize(`${input.filename || ''} ${input.sharedText || ''}`);

  if (/\b(extrato|statement|bank statement|estado de cuenta)\b/.test(text)) return 'bank_statement';
  if (/\b(darf|das|imposto|tributo|tax|fiscal tax)\b/.test(text)) return 'tax_document';
  if (/\b(nota[-_\s]+fiscal|nf[-_\s]?e|nfe|invoice|fatura|factura)\b/.test(text)) return 'invoice';
  if (/\b(comprovante|pix|transferencia|payment proof|proof of payment|pago|pagamento|pago)\b/.test(text)) return 'payment_proof';
  if (/\b(recibo|receipt|ticket)\b/.test(text)) return 'receipt';
  return 'other';
}
