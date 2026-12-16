import { useEffect, useRef, useState } from 'react';
import { MessageSquareText } from 'lucide-react';
import { countV3Service } from '@/src/services/countV3Service';
import { buildCountAssistForm, type AssistPreview } from '@/src/services/countAssistPreviewModel';
import type { ContributionReceiptMethod } from '../../../../shared/finance/contributionBreakdown.js';

const COPY={
 PT:{title:'Conte como foi a contagem',hint:'Escreva do seu jeito. Você pode usar o microfone do teclado para ditar. Vamos conferir os valores antes de salvar.',example:'Deu 300 de dízimo e 200 de oferta, tudo em dinheiro',read:'Interpretar contagem',busy:'Interpretando…',error:'Não foi possível interpretar. Tente novamente ou preencha os valores manualmente.',tithe:'Dízimos',offering:'Ofertas',cash:'Dinheiro',pix:'Pix',card:'Cartão',bank_transfer:'Transferência',other:'Outro meio',method:'Como recebeu?',choose:'Selecione',total:'Total sugerido',apply:'Usar valores na conferência',review:'Revise os valores abaixo e salve sua conferência quando estiver correto.',existing:'Já há valores preenchidos. Para não sobrescrevê-los, revise-os manualmente.',correction:'Se precisar corrigir, edite sua frase e interprete novamente.'},
 EN:{title:'Describe your count',hint:'Type naturally or use your keyboard microphone. Review the figures before saving. Portuguese text is supported in this initial version.',example:'Deu 300 de dízimo e 200 de oferta, tudo em dinheiro',read:'Interpret count',busy:'Interpreting…',error:'Could not interpret the count. Try again or enter values manually.',tithe:'Tithes',offering:'Offerings',cash:'Cash',pix:'Pix',card:'Card',bank_transfer:'Bank transfer',other:'Other method',method:'How was it received?',choose:'Select',total:'Suggested total',apply:'Use values in count',review:'Review the figures below and save your count only when correct.',existing:'Values are already entered. Review them manually to avoid overwriting.',correction:'To correct a figure, edit your sentence and interpret again.'},
 ES:{title:'Describe tu conteo',hint:'Escribe con naturalidad o utiliza el micrófono del teclado. Revisa los valores antes de guardar. Esta versión inicial interpreta texto en portugués.',example:'Deu 300 de dízimo e 200 de oferta, tudo em dinheiro',read:'Interpretar conteo',busy:'Interpretando…',error:'No se pudo interpretar. Inténtalo nuevamente o introduce los valores manualmente.',tithe:'Diezmos',offering:'Ofrendas',cash:'Efectivo',pix:'Pix',card:'Tarjeta',bank_transfer:'Transferencia',other:'Otro medio',method:'¿Cómo se recibió?',choose:'Selecciona',total:'Total sugerido',apply:'Usar valores en el conteo',review:'Revisa los valores y guarda tu conteo solo cuando sea correcto.',existing:'Ya hay valores ingresados. Revísalos manualmente para no sobrescribirlos.',correction:'Para corregir, edita tu frase e interprétala nuevamente.'},
} as const;
const METHODS=['cash','pix','card','bank_transfer','other'] as const;

export function CountAssistTextPanel({organizationId,entityId,sessionId,version,language,disabled,hasValues,onApply}:{
 key?:string;organizationId:string;entityId:string;sessionId:string;version:number;language:keyof typeof COPY;
 disabled:boolean;hasValues:boolean;onApply:(values:Record<string,string>)=>void;
}){
 const t=COPY[language],locale=language==='PT'?'pt-BR':language==='EN'?'en':'es';
 const [text,setText]=useState(''),[preview,setPreview]=useState<AssistPreview|null>(null);
 const [busy,setBusy]=useState(false),[error,setError]=useState(false),[applied,setApplied]=useState(false);
 const request=useRef<AbortController|null>(null);
 useEffect(()=>()=>request.current?.abort(),[]);
 const invalidate=()=>{request.current?.abort();request.current=null;setBusy(false);setPreview(null);setError(false);setApplied(false);};
 const run=async()=>{
   if(disabled||busy||!text.trim())return;
   invalidate();const controller=new AbortController();request.current=controller;setBusy(true);
   const timer=window.setTimeout(()=>controller.abort(),15000);
   try{
     const result=await countV3Service.assistPreview(organizationId,entityId,{countSessionId:sessionId,expectedVersion:version,text:text.trim(),locale},controller.signal);
     if(request.current===controller&&!controller.signal.aborted)setPreview(result);
   }catch{if(request.current===controller)setError(true);}
   finally{window.clearTimeout(timer);if(request.current===controller){request.current=null;setBusy(false);}}
 };
 const form=preview?buildCountAssistForm(preview.lines):null;
 const money=(cents:number)=>new Intl.NumberFormat(locale,{style:'currency',currency:'BRL'}).format(cents/100);
 return <section className="space-y-3 rounded-xl border border-border-subtle bg-surface-secondary p-4" aria-label={t.title}>
   <h3 className="flex items-center gap-2 text-sm font-semibold text-text-primary"><MessageSquareText className="h-5 w-5" aria-hidden="true"/>{t.title}</h3>
   <p className="text-sm leading-relaxed text-text-muted">{t.hint}</p>
   <textarea aria-label={t.title} rows={3} maxLength={500} disabled={disabled} value={text}
     onChange={e=>{invalidate();setText(e.target.value);}} placeholder={t.example}
     className="w-full rounded-xl border border-border-subtle bg-surface-base p-3 text-base text-text-primary"/>
   <button type="button" disabled={disabled||busy||!text.trim()} onClick={()=>void run()}
     className="nf-interactive min-h-11 rounded-xl border border-border-subtle bg-surface-base px-4 text-sm font-semibold text-accent-primary disabled:opacity-50">{busy?t.busy:t.read}</button>
   {error&&<p role="alert" className="text-sm text-semantic-danger">{t.error}</p>}
   {preview&&!applied&&<div className="space-y-3" aria-live="polite">
     {preview.status==='restate'?<p className="text-sm text-text-primary">{preview.prompt}</p>:<>
       {preview.lines.map((line,index)=><div key={line.purpose} className="rounded-lg border border-border-subtle bg-surface-base p-3">
         <div className="flex items-center justify-between gap-3"><span className="font-medium text-text-primary">{t[line.purpose]}</span><span className="tabular-nums font-semibold text-text-primary">{money(line.amountCents)}</span></div>
         <label className="mt-2 block text-sm text-text-secondary">{t.method}
           <select value={line.receiptMethod??''} disabled={disabled} className="mt-1 min-h-11 w-full rounded-lg border border-border-subtle bg-surface-base px-2"
             onChange={e=>{const method=e.target.value as ContributionReceiptMethod;if(!METHODS.includes(method))return;setPreview(p=>p&&p.status!=='restate'?{...p,lines:p.lines.map((l,i)=>i===index?{...l,receiptMethod:method}:l)}:p);}}>
             <option value="">{t.choose}</option>{METHODS.map(m=><option key={m} value={m}>{t[m]}</option>)}
           </select>
         </label>
       </div>)}
       {form&&<p className="text-base font-semibold text-text-primary">{t.total}: {money(form.totalCents)}</p>}
       <p className="text-xs text-text-muted">{t.correction}</p>
       {hasValues&&<p role="status" className="text-sm text-text-muted">{t.existing}</p>}
       <button type="button" disabled={disabled||!form||hasValues} onClick={()=>{if(form&&!hasValues&&!disabled){onApply(form.values);setApplied(true);setPreview(null);setText('');}}}
         className="nf-interactive min-h-12 w-full rounded-xl bg-accent-primary px-4 text-sm font-semibold text-background-base disabled:opacity-50">{t.apply}</button>
     </>}
   </div>}
   {applied&&<p role="status" className="text-sm text-accent-primary">{t.review}</p>}
 </section>;
}
