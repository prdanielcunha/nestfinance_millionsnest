import React,{useEffect,useState} from 'react';
import type {UsageCounts,UsageMeter} from '../../core/client/connectUsageViewModel';
import type {LanguageCode} from '../../types';
import {loadConnectUsageHistory,type UsageHistory} from '../../core/client/connectUsageHistory';
type Props={selection:{appId:string;holder:{kind:'organization'|'household'|'personal';ref:string}};sessionKey:string;getIdToken:()=>Promise<string>;fetchFn?:typeof fetch;language:LanguageCode;enabled:boolean};
const copy={
 'pt-BR':{title:'Histórico de créditos',open:'Consultar histórico',empty:'Nenhum pacote encontrado.',loading:'Consultando…',error:'Histórico indisponível. Tente novamente.',refresh:'Atualizar',next:'Próxima página',previous:'Página anterior',shared:'Os pacotes compartilhados podem incluir consumo de outros aplicativos.',granted:'Concedidos',consumed:'Utilizados',available:'Disponíveis',reserved:'Reservados',retired:'Retirados',recurring:'Recorrente',trial:'Experimental',extra:'Adicional',active:'Vigente',scheduled:'Agendado',expired:'Expirado',revoked:'Revogado',messages:'Mensagens',voiceReplies:'Respostas em áudio',sttSeconds:'Transcrição (s)',images:'Imagens',pdfPages:'Páginas PDF',reports:'Relatórios'},
 'en-US':{title:'Credit history',open:'View history',empty:'No packages found.',loading:'Checking…',error:'History unavailable. Try again.',refresh:'Refresh',next:'Next page',previous:'Previous page',shared:'Shared packages may include usage by other apps.',granted:'Granted',consumed:'Used',available:'Available',reserved:'Reserved',retired:'Retired',recurring:'Recurring',trial:'Trial',extra:'Extra',active:'Active',scheduled:'Scheduled',expired:'Expired',revoked:'Revoked',messages:'Messages',voiceReplies:'Voice replies',sttSeconds:'Transcription (s)',images:'Images',pdfPages:'PDF pages',reports:'Reports'},
 'es-ES':{title:'Historial de créditos',open:'Consultar historial',empty:'No hay paquetes.',loading:'Consultando…',error:'Historial no disponible. Intenta de nuevo.',refresh:'Actualizar',next:'Página siguiente',previous:'Página anterior',shared:'Los paquetes compartidos pueden incluir consumo de otras aplicaciones.',granted:'Concedidos',consumed:'Utilizados',available:'Disponibles',reserved:'Reservados',retired:'Retirados',recurring:'Recurrente',trial:'Prueba',extra:'Adicional',active:'Vigente',scheduled:'Programado',expired:'Vencido',revoked:'Revocado',messages:'Mensajes',voiceReplies:'Respuestas de voz',sttSeconds:'Transcripción (s)',images:'Imágenes',pdfPages:'Páginas PDF',reports:'Informes'}
};
function History({selection,getIdToken,fetchFn,language,sessionKey}:Props&{key?:string}){
 const t=copy[language], [open,setOpen]=useState(false),[page,setPage]=useState<(string|null)[]>([null]),[attempt,setAttempt]=useState(0);
 const [state,setState]=useState<{page:(string|null)[];attempt:number;result:UsageHistory|null;loading:boolean;sessionKey:string}|null>(null);
 const cursor=page[page.length-1];
 useEffect(()=>{
  if(!open)return;
  const abort=new AbortController(),base={page,attempt,sessionKey};let expiry:ReturnType<typeof setTimeout>|undefined;
  setState({...base,result:null,loading:true});
  const timeout=setTimeout(()=>{abort.abort();setState({...base,result:null,loading:false});},16000);
  const expire=()=>setState(s=>s?.page===page&&s.attempt===attempt&&s.sessionKey===sessionKey&&s.result&&Date.now()>=s.result.validUntilMs?{...base,result:null,loading:false}:s);
  void loadConnectUsageHistory({selection,getIdToken,fetchFn,cursor},abort.signal).then(result=>{if(!abort.signal.aborted){setState({...base,result,loading:false});expiry=setTimeout(expire,Math.max(0,result.validUntilMs-Date.now()));}}).catch(()=>{if(!abort.signal.aborted)setState({...base,result:null,loading:false});}).finally(()=>clearTimeout(timeout));
  window.addEventListener('focus',expire);document.addEventListener('visibilitychange',expire);
  return()=>{abort.abort();clearTimeout(timeout);if(expiry!==undefined)clearTimeout(expiry);window.removeEventListener('focus',expire);document.removeEventListener('visibilitychange',expire);};
 },[open,page,attempt,sessionKey,selection.appId,selection.holder.kind,selection.holder.ref]);
 const current=state?.page===page&&state.attempt===attempt&&state.sessionKey===sessionKey?state:null;
 const result=current?.result&&Date.now()<current.result.validUntilMs?current.result:null;
 const date=(n:number)=>new Date(n).toLocaleDateString(language);
 return <section className="w-full min-w-0 max-w-xl space-y-3 rounded-2xl border border-slate-200 bg-white p-4 text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white" aria-label={t.title}>
 <h3 className="font-semibold">{t.title}</h3>
 {!open?<button type="button" className="min-h-11 rounded-xl border px-4 text-sm" onClick={()=>setOpen(true)}>{t.open}</button>:<>
 <p className="text-xs text-slate-600 dark:text-slate-300">{t.shared}</p>
 {!result?<p role="status" className="text-sm">{!current||current.loading?t.loading:t.error}</p>:result.rows.length===0?<p role="status">{t.empty}</p>:result.rows.map((row,i)=><article key={i} className="space-y-2 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
 <div className="flex flex-wrap justify-between gap-2 text-sm font-semibold"><span>{t[row.kind]}</span><span>{t[row.status]}</span></div><p className="text-xs">{date(row.startsAtMs)} – {date(row.expiresAtMs)}</p>
 <div className="space-y-2">{(Object.entries(row.meters) as [UsageMeter,UsageCounts|undefined][]).map(([meter,m])=>m?<div key={meter} className="text-xs"><div className="font-medium">{t[meter as keyof typeof t]}</div><div className="flex flex-wrap gap-x-3 gap-y-1"><span>{t.granted}: {m.granted.toLocaleString(language)}</span><span>{t.consumed}: {m.consumed.toLocaleString(language)}</span><span>{t.available}: {row.status==='scheduled'?'—':m.available.toLocaleString(language)}</span><span>{t.reserved}: {m.reserved.toLocaleString(language)}</span><span>{t.retired}: {m.retired.toLocaleString(language)}</span></div></div>:null)}</div>
 </article>)}
 <div className="flex flex-wrap gap-2"><button type="button" className="min-h-11 rounded-xl border px-3 text-sm" onClick={()=>{setPage([null]);setAttempt(n=>n+1);}}>{t.refresh}</button>{page.length>1&&<button type="button" className="min-h-11 rounded-xl border px-3 text-sm" onClick={()=>setPage(p=>p.slice(0,-1))}>{t.previous}</button>}{result?.nextCursor&&<button type="button" className="min-h-11 rounded-xl border px-3 text-sm" onClick={()=>setPage(p=>[...p,result.nextCursor])}>{t.next}</button>}</div>
 </>}
 </section>;
}
export function MyConnectHistoryCard(props:Props){if(!props.enabled)return null;return <History {...props} key={JSON.stringify([props.sessionKey,props.selection.appId,props.selection.holder.kind,props.selection.holder.ref])}/>;}
