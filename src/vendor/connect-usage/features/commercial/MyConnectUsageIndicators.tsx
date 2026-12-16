import React from 'react';
import type {LanguageCode} from '../../types';
import type {UsageView} from '../../core/client/connectUsageViewModel';
import {projectUsageIndicators} from '../../core/client/connectUsageAlertView';
const copy={
 'pt-BR':{title:'Atenção ao consumo',threshold:'atingiu {level}% de consumo.',exhausted:'todos os créditos concedidos foram utilizados.',unavailable_units:'sem unidades disponíveis agora; pode haver reservas ou créditos retirados.',app:'O uso normal do aplicativo continua independente dos créditos do Connect.',messages:'Mensagens',voiceReplies:'Respostas em áudio',sttSeconds:'Transcrição',images:'Imagens',pdfPages:'Páginas PDF',reports:'Relatórios'},
 'en-US':{title:'Usage notices',threshold:'reached {level}% usage.',exhausted:'all granted credits have been used.',unavailable_units:'no units available now; some may be reserved or retired.',app:'Normal app use remains independent of Connect credits.',messages:'Messages',voiceReplies:'Voice replies',sttSeconds:'Transcription',images:'Images',pdfPages:'PDF pages',reports:'Reports'},
 'es-ES':{title:'Avisos de consumo',threshold:'alcanzó {level}% de consumo.',exhausted:'se utilizaron todos los créditos concedidos.',unavailable_units:'sin unidades disponibles ahora; puede haber reservas o créditos retirados.',app:'El uso normal de la aplicación sigue siendo independiente de los créditos de Connect.',messages:'Mensajes',voiceReplies:'Respuestas de voz',sttSeconds:'Transcripción',images:'Imágenes',pdfPages:'Páginas PDF',reports:'Informes'}
};
export function MyConnectUsageIndicators({view,language}:{view:UsageView;language:LanguageCode}){
 const alerts=projectUsageIndicators(view),t=copy[language];
 if(!alerts.length)return null;
 return <aside className="space-y-2 rounded-xl border border-slate-200 p-3 dark:border-slate-700" aria-label={t.title}>
 <h3 className="text-sm font-semibold">{t.title}</h3>
 <ul className="space-y-1 text-sm">{alerts.map(a=><li key={a.id} className={a.state==='exhausted'||a.state==='unavailable_units'||a.level>=95?'font-medium text-amber-800 dark:text-amber-300':'text-slate-700 dark:text-slate-300'}>{t[a.id]}: {t[a.state].replace('{level}',String(a.level))}</li>)}</ul>
 <p className="text-xs text-slate-600 dark:text-slate-300">{t.app}</p>
 </aside>;
}
