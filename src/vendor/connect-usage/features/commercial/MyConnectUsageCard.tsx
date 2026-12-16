import React from 'react';
import {MyConnectUsageIndicators} from './MyConnectUsageIndicators';
import { MessageSquareText, AudioLines, Mic, Image, FileText, RefreshCw } from 'lucide-react';
import type { LanguageCode } from '../../types';
import type { UsageMeter, UsageView } from '../../core/client/connectUsageViewModel';

const copy = {
 'pt-BR':{title:'Meu Connect',subtitle:'Créditos e consumo',available:'Disponíveis',granted:'Concedidos',consumed:'Utilizados',reserved:'Reservados',retired:'Retirados',unavailable:'Saldo indisponível. Consulte novamente.',loading:'Consultando o Hub…',refresh:'Atualizar saldo',updated:'Atualizado em',purchase:'Recargas ainda não disponíveis',messages:'Mensagens de WhatsApp',voiceReplies:'Respostas em áudio',sttSeconds:'Transcrição (segundos)',images:'Imagens e comprovantes',pdfPages:'Páginas de PDF',reports:'Relatórios'},
 'en-US':{title:'My Connect',subtitle:'Credits and usage',available:'Available',granted:'Granted',consumed:'Used',reserved:'Reserved',retired:'Retired',unavailable:'Balance unavailable. Try again.',loading:'Checking the Hub…',refresh:'Refresh balance',updated:'Updated at',purchase:'Top-ups not available yet',messages:'WhatsApp messages',voiceReplies:'Voice replies',sttSeconds:'Transcription (seconds)',images:'Images and receipts',pdfPages:'PDF pages',reports:'Reports'},
 'es-ES':{title:'Mi Connect',subtitle:'Créditos y consumo',available:'Disponibles',granted:'Concedidos',consumed:'Utilizados',reserved:'Reservados',retired:'Retirados',unavailable:'Saldo no disponible. Consulta de nuevo.',loading:'Consultando el Hub…',refresh:'Actualizar saldo',updated:'Actualizado el',purchase:'Recargas aún no disponibles',messages:'Mensajes de WhatsApp',voiceReplies:'Respuestas de voz',sttSeconds:'Transcripción (segundos)',images:'Imágenes y comprobantes',pdfPages:'Páginas PDF',reports:'Informes'}
} satisfies Record<LanguageCode,Record<string,string>>;
const icons={messages:MessageSquareText,voiceReplies:AudioLines,sttSeconds:Mic,images:Image,pdfPages:FileText,reports:FileText};
type Props={view:UsageView;language:LanguageCode;loading?:boolean;onRefresh:()=>void};
/** Reusable read-only surface. Host must clear expired/revoked snapshots,
 * refresh on account/app changes, and never pass a fixture as live data.
 * No checkout, network, local credits or automatic paid operation. */
export function MyConnectUsageCard({view,language,loading=false,onRefresh}:Props){
 const t=copy[language], format=(n:number)=>n.toLocaleString(language);
 const ready=!loading&&view.kind==='ready'?view:null;
 const meter=(m:UsageCountsView,primary=false)=>{
   const Icon=icons[m.id];
   return <div key={m.id} className={primary?'space-y-3 rounded-2xl bg-indigo-500/10 p-4':'space-y-2 py-2'}>
     <div className="flex items-center gap-2 text-sm font-medium"><Icon className="h-4 w-4 shrink-0" aria-hidden="true"/>{t[m.id]}</div>
     <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
       <span className={primary?'text-3xl font-semibold tabular-nums':'text-lg font-semibold tabular-nums'}>{format(m.available)}</span>
       <span className="text-xs text-slate-500 dark:text-slate-300">{t.available} / {format(m.granted)} {t.granted.toLowerCase()}</span>
     </div>
     <div role="progressbar" aria-label={t[m.id]+' — '+t.available} aria-valuemin={0} aria-valuemax={100} aria-valuenow={m.availablePercent} aria-valuetext={format(m.available)+' / '+format(m.granted)} className="h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
       <div className={'h-full rounded-full '+(primary?'bg-indigo-600':'bg-teal-600')} style={{width:m.availablePercent+'%'}}/>
     </div>
     <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
       <span>{format(m.consumed)} {t.consumed.toLowerCase()}</span><span>{format(m.reserved)} {t.reserved.toLowerCase()}</span>
       {m.retired>0&&<span>{format(m.retired)} {t.retired.toLowerCase()}</span>}
     </div>
   </div>;
 };
 return <section aria-label={t.title} aria-busy={loading} className="w-full min-w-0 max-w-xl space-y-4 rounded-2xl border border-slate-200 bg-white p-4 text-slate-900 sm:p-6 dark:border-slate-700 dark:bg-slate-900 dark:text-white">
   <header className="flex items-start justify-between gap-3">
     <div><h2 className="text-xl font-semibold tracking-tight">{t.title}</h2><p className="text-sm text-slate-600 dark:text-slate-300">{t.subtitle}</p></div>
     <button type="button" onClick={onRefresh} disabled={loading} aria-label={t.refresh} className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-slate-200 focus-visible:outline-2 focus-visible:outline-indigo-500 disabled:opacity-50 dark:border-slate-700"><RefreshCw className="h-4 w-4" aria-hidden="true"/></button>
   </header>
   {!ready?<p role="status" className="rounded-xl bg-slate-100 p-4 text-sm dark:bg-slate-800">{loading?t.loading:t.unavailable}</p>:<>
     {ready.meters.filter(m=>m.id==='messages').map(m=>meter(m,true))}
     <div className="divide-y divide-slate-200 dark:divide-slate-700">{ready.meters.filter(m=>m.id!=='messages').map(m=>meter(m))}</div>
     <MyConnectUsageIndicators view={ready} language={language}/>
     <p className="text-xs text-slate-600 dark:text-slate-300">{t.updated}: <time dateTime={new Date(ready.asOfMs).toISOString()}>{new Date(ready.asOfMs).toLocaleString(language,{timeZone:'UTC'})} UTC</time></p>
   </>}
   <p className="text-xs text-slate-600 dark:text-slate-300">{t.purchase}</p>
 </section>;
}
type UsageCountsView=Extract<UsageView,{kind:'ready'}>['meters'][number] & {id:UsageMeter};
