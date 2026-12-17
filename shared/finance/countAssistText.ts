/**
 * Narrow deterministic fast path for Portuguese cash-count utterances.
 * An unsupported phrase is NOT an empty count: pass it to clarification or
 * the separately authorized multimodal extractor. No writes or permission.
 * Always confirm the complete Count V3 review before submitting.
 */
import { prepareCountAssistReview, type CountAssistReview } from './countAssistReview.js';

type Purpose = 'tithe' | 'offering';
type Method = 'cash' | 'pix' | null;
type Line = { purpose: Purpose; receiptMethod: Method; amountCents: number; uncertainFields: [] };
export type CountAssistTextResult =
  | { status: 'unsupported' }
  | { status: 'candidate'; review: CountAssistReview; candidates: { lines: Line[] } };

const unit: Record<string, number> = { zero:0, um:1, uma:1, dois:2, duas:2, tres:3, quatro:4, cinco:5, seis:6, sete:7, oito:8, nove:9, dez:10, onze:11, doze:12, treze:13, quatorze:14, catorze:14, quinze:15, dezesseis:16, dezessete:17, dezoito:18, dezenove:19 };
const tens: Record<string, number> = { vinte:20, trinta:30, quarenta:40, cinquenta:50, sessenta:60, setenta:70, oitenta:80, noventa:90 };
const hundreds: Record<string, number> = { cento:100, duzentos:200, duzentas:200, trezentos:300, trezentas:300, quatrocentos:400, quatrocentas:400, quinhentos:500, quinhentas:500, seiscentos:600, seiscentas:600, setecentos:700, setecentas:700, oitocentos:800, oitocentas:800, novecentos:900, novecentas:900 };
const has = (o: Record<string,number>, k: string) => Object.prototype.hasOwnProperty.call(o,k);
function underThousand(s: string): number | null {
  if (s === 'cem' || s === 'centao') return 100;
  if (s === 'duzentao') return 200;
  if (s === 'trezentao') return 300;
  if (has(unit,s)) return unit[s];
  if (has(tens,s)) return tens[s];
  const parts = s.split(' e ');
  if (parts.length === 2 && has(tens,parts[0]) && has(unit,parts[1]) && unit[parts[1]] >= 1 && unit[parts[1]] <= 9) return tens[parts[0]] + unit[parts[1]];
  if (parts.length === 1 && has(hundreds,s) && s !== 'cento') return hundreds[s];
  if (parts.length >= 2 && has(hundreds,parts[0])) {
    const tail = parts.slice(1).join(' e ');
    if (has(unit,tail) && unit[tail] > 0 || has(tens,tail)) return hundreds[parts[0]] + (unit[tail] ?? tens[tail]);
    if (parts.length === 3 && has(tens,parts[1]) && has(unit,parts[2]) && unit[parts[2]] >= 1 && unit[parts[2]] <= 9) return hundreds[parts[0]] + tens[parts[1]] + unit[parts[2]];
  }
  return null;
}
/** Accept a complete written amount, never a partial prefix/suffix.
 * Count explicitly accepts zero; missing amounts still need clarification. */
function words(s:string):number|null {
  if(!s)return null;
  let rest=s,total=0;
  const millions=/^(.+) (milhao|milhoes)(?: (.*))?$/.exec(rest);
  if(millions){
    const count=underThousand(millions[1]);
    if(count===null||count<1||(count===1)!==(millions[2]==='milhao'))return null;
    total=count*1_000_000;
    rest=(millions[3]??'').replace(/^e /,'');
    if(millions[3]!==undefined&&!rest)return null;
  }
  const thousands=/^(?:(.+) )?mil(?: (.*))?$/.exec(rest);
  if(thousands){
    const count=thousands[1]?underThousand(thousands[1]):1;
    if(count===null||count<1)return null;
    total+=count*1000;
    rest=(thousands[2]??'').replace(/^e /,'');
    if(thousands[2]!==undefined&&!rest)return null;
  }
  if(rest){
    const tail=underThousand(rest);
    if(tail===null||total>0&&tail===0)return null;
    total+=tail;
  }
  return Number.isSafeInteger(total)&&total>=0&&total<=100_000_000?total:null;
}
function singleCents(s: string): number | null {
  s=s.trim().replace(/^r\$\s*/, '').replace(/\s+(?:real|reais)$/, '');
  if (/^(?:\d{1,7}|\d{1,3}(?:\.\d{3}){1,2})(?:,\d{1,2})?$/.test(s)) {
    const [whole,decimal='']=s.replace(/\./g,'').split(',');
    const amount=Number(whole)*100+Number(decimal.padEnd(2,'0'));
    return Number.isSafeInteger(amount)&&amount<=10_000_000_000?amount:null;
  }
  const value=words(s);
  return value===null?null:value*100;
}
// Only an explicit self-correction confined to this one amount is accepted.
 // Both sides must independently be exact amounts; category/method changes,
 // multiple corrections and approximations remain unsupported.
function cents(s:string):number|null {
  const parts=s.split(/(?:[,;.!…]\s*|\s+)(?:nao,\s*|quer dizer\s*,?\s*|corrigindo\s*[:,]?\s*|na verdade\s*,?\s*)/);
  if(parts.length===1)return singleCents(s);
  if(parts.length!==2)return null;
  const first=singleCents(parts[0].replace(/[,.!…]+$/,'').trim());
  const corrected=singleCents(parts[1]);
  return first===null||corrected===null?null:corrected;
}
const cat='(dizimos?|dizmos?|ofertas?|ofetas?)';
const method='(?:\\s+(?:em|no|via|pelo)\\s+(dinheiro|pix))?';
function clause(s: string): Line | null {
  const left=new RegExp('^'+cat+'\\s*(?:deu\\s+|foi\\s+|:\\s*)?(.+?)'+method+'$').exec(s);
  const right=new RegExp('^(.+?)\\s+de\\s+'+cat+method+'$').exec(s);
  const m=left??right;
  if(!m)return null;
  const category=left?m[1]:m[2], amount=cents(left?m[2]:m[1]);
  if(amount===null)return null;
  return {purpose:category.startsWith('d')?'tithe':'offering',receiptMethod:m[3]==='dinheiro'?'cash':m[3]==='pix'?'pix':null,amountCents:amount,uncertainFields:[]};
}
export function extractSimpleCountText(input: unknown): CountAssistTextResult {
  if(typeof input!=='string'||input.length>500)return {status:'unsupported'};
  let s=input.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim().replace(/[.!]$/, '').replace(/\s+/g,' ');
  // Strip only known conversational lead-ins. Negations, extra tasks,
  // ambiguous corrections, approximations and unmatched content are never discarded.
  s=s.replace(/^(?:ah,?\s+)?(?:fiz a contagem aqui,?\s*|fiz a contagem,?\s*|contamos aqui,?\s*|contagem:\s*)?/,'').replace(/^(?:deu|foi)\s+/,'');
  let global:Method=null;
  const suffix=/,?\s+tudo em (dinheiro|pix)$/.exec(s);
  if(suffix){global=suffix[1]==='dinheiro'?'cash':'pix';s=s.slice(0,suffix.index).trim()}
  const possibilities:Line[][]=[];
  // Try each possible conjunction or semicolon. Internal number conjunctions
  // will not parse as full clauses. Accept exactly one complete interpretation.
  for(const sep of s.matchAll(/\s+e\s+|\s*;\s*|,\s+/g)){
    const i=sep.index!;
    const a=clause(s.slice(0,i).trim()),b=clause(s.slice(i+sep[0].length).trim());
    if(!a||!b||a.purpose===b.purpose)continue;
    if(global&&[a,b].some(l=>l.receiptMethod&&l.receiptMethod!==global))continue;
    possibilities.push([a,b].map(l=>({...l,receiptMethod:l.receiptMethod??global})));
  }
  if(possibilities.length!==1)return {status:'unsupported'};
  const candidates={lines:possibilities[0]};
  return {status:'candidate',candidates,review:prepareCountAssistReview(candidates)};
}
