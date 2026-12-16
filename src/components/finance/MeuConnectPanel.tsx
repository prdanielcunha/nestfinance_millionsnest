import { useEffect,useRef,useState } from 'react';
import { useAuth } from '@/src/hooks/useAuth';
import { useLanguage } from '@/src/contexts/LanguageContext';
import { firebaseAuth } from '@/src/lib/firebase';
import { createMeuConnectReadGuard } from '@/src/services/meuConnectReadGuard';
import { readMeuConnectUsage,createMeuConnectGateway } from '@/src/services/meuConnectUsage';
import { MyConnectHistoryCard } from '@/src/vendor/connect-usage/features/commercial/MyConnectHistoryCard';
import { MyConnectUsageCard } from '@/src/vendor/connect-usage/features/commercial/MyConnectUsageCard';
import type { SelectedUsage } from '@/src/vendor/connect-usage/core/client/loadSelectedConnectUsage';
import type { LanguageCode } from '@/src/vendor/connect-usage/types';

export const MEU_CONNECT_ENABLED=import.meta.env.VITE_NESTFINANCE_CONNECT_USAGE_READ_ENABLED==='true';
const copy={'pt-BR':'Os créditos do Connect não são o saldo financeiro da igreja. O NestFinance continua funcionando mesmo sem créditos.','en-US':'Connect credits are not your organization’s financial balance. NestFinance keeps working without credits.','es-ES':'Los créditos de Connect no son el saldo financiero de la iglesia. NestFinance sigue funcionando sin créditos.'};
export function MeuConnectPanel(){
 const {user,accessState}=useAuth();const {language}=useLanguage();
 const org=accessState.organizationId||accessState.organization?.id||'';
 if(!MEU_CONNECT_ENABLED||accessState.status!=='granted'||!user?.uid||!org)return null;
 return <ScopedPanel key={JSON.stringify([user.uid,org])} uid={user.uid} organizationId={org} language={language==='PT'?'pt-BR':language==='EN'?'en-US':'es-ES'}/>;
}
function ScopedPanel({uid,organizationId,language}:{key?:string;uid:string;organizationId:string;language:LanguageCode}){
 const [result,setResult]=useState<SelectedUsage|null>(null),[loading,setLoading]=useState(true);
 const current=useRef<{uid:string;organizationId:string}|null>({uid,organizationId});
 const guard=useRef<ReturnType<typeof createMeuConnectReadGuard>|null>(null);
 if(!guard.current)guard.current=createMeuConnectReadGuard(()=>firebaseAuth.currentUser?.uid===uid?current.current:null);
 const refresh=async()=>{
  const ticket=guard.current?.begin();setResult(null);
  if(!ticket){setLoading(false);return;}
  setLoading(true);
  const timer=window.setTimeout(()=>{if(ticket.isCurrent()){guard.current?.invalidate();setLoading(false);}},16000);
  try{
   const next=await readMeuConnectUsage({organizationId,getIdToken:async()=>{
    const user=firebaseAuth.currentUser;if(!user||user.uid!==uid||!ticket.isCurrent())throw Error('USAGE_SCOPE_CHANGED');
    return user.getIdToken();
   }},ticket.signal);
   if(ticket.isCurrent()&&Date.now()<next.validUntilMs)setResult(next);
  }catch{/* Unavailable is not zero. */}
  finally{window.clearTimeout(timer);if(ticket.isCurrent())setLoading(false);}
 };
 useEffect(()=>{current.current={uid,organizationId};void refresh();return()=>{current.current=null;guard.current?.invalidate();};},[uid,organizationId]);
 useEffect(()=>{
  if(!result)return;
  const expire=()=>{if(Date.now()>=result.validUntilMs||firebaseAuth.currentUser?.uid!==uid)setResult(null);};
  const timer=window.setTimeout(expire,Math.max(0,result.validUntilMs-Date.now()));
  window.addEventListener('focus',expire);document.addEventListener('visibilitychange',expire);
  return()=>{window.clearTimeout(timer);window.removeEventListener('focus',expire);document.removeEventListener('visibilitychange',expire);};
 },[result,uid]);
 const historyToken=async()=>{const user=firebaseAuth.currentUser;if(!user||user.uid!==uid||!current.current)throw Error('USAGE_SCOPE_CHANGED');const token=await user.getIdToken();if(firebaseAuth.currentUser?.uid!==uid||!current.current)throw Error('USAGE_SCOPE_CHANGED');return token;};
 const valid=result&&Date.now()<result.validUntilMs&&firebaseAuth.currentUser?.uid===uid?result:null;
 return <div className="mt-5 space-y-2"><MyConnectUsageCard language={language} view={valid?.view??{kind:'unavailable'}} loading={loading} onRefresh={()=>void refresh()}/><MyConnectHistoryCard enabled={import.meta.env.VITE_NESTFINANCE_CONNECT_USAGE_HISTORY_READ_ENABLED==='true'} sessionKey={JSON.stringify([uid,organizationId])} selection={{appId:'nestfinance',holder:{kind:'organization',ref:organizationId}}} getIdToken={historyToken} fetchFn={createMeuConnectGateway()} language={language}/><p className="max-w-xl text-sm leading-relaxed text-text-muted">{copy[language]}</p></div>;
}
