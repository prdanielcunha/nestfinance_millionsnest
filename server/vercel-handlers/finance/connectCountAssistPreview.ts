import type { VercelRequest,VercelResponse } from '@vercel/node';
import { createCountAssistPreviewHandler } from './countVerificationsAssistPreview.js';
import {assertCountV3Enabled,v3IsParticipant,v3IsValidSessionId} from './countVerificationV3Common.js';
import { resolveConnectCountAssistReadContext } from './connectReadContext.js';

/** Connect-specific advisory adapter. The native Count submission gateway
 * and its authorization remain untouched. No mutation or posting authority. */
export function createConnectCountAssistPreviewHandler(resolve = resolveConnectCountAssistReadContext, enabled = () => process.env.NESTFINANCE_CONNECT_COUNT_ASSIST_PREVIEW_ENABLED === 'true') {
  return createCountAssistPreviewHandler(async (req: VercelRequest, entity: string, count: string) => {
    const { db, uid, organizationId, financeEntityId } = await resolve(req);
    if (financeEntityId !== entity) throw { status: 403 };
    const doc = await db.collection('organizations').doc(organizationId).collection('financeEntities').doc(entity)
      .collection('countVerificationSessions').doc(count).get();
    if (!doc.exists) throw { status: 404 };
    return { uid, organizationId, financeEntityId, session: doc.data() || {} };
  }, enabled);
}
export default createConnectCountAssistPreviewHandler();

/** Discover only this counter's eligible pending sessions. No peer counts,
 * material, confirmation totals, user IDs, or invitation data are projected.
 * Uses the same execute authorization as the advisory preview. */
export function createConnectCountSessionsHandler(resolve=resolveConnectCountAssistReadContext,enabled=()=>process.env.NESTFINANCE_CONNECT_COUNT_ASSIST_PREVIEW_ENABLED==='true'){
 return async(req:VercelRequest,res:VercelResponse)=>{
  res.setHeader('Cache-Control','private, no-store');
  if(req.method!=='POST')return res.status(405).json({error:'METHOD_NOT_ALLOWED'});
  if(!enabled())return res.status(404).json({error:'COUNT_ASSIST_NOT_ENABLED'});
  try{
   assertCountV3Enabled();
   const b=req.body;
   if(!b||typeof b!=='object'||Array.isArray(b)||Object.keys(b).length!==1||typeof b.financeEntityId!=='string'||!b.financeEntityId.trim()||b.financeEntityId.length>180||/[\\/\u0000-\u001f]/.test(b.financeEntityId)||['.','..'].includes(b.financeEntityId))return res.status(400).json({error:'INVALID_PARAMETERS'});
   const {db,uid,organizationId,financeEntityId}=await resolve(req);
   if(financeEntityId!==b.financeEntityId)throw {status:403};
   // Bounded indexed single-field query; no scan of other counters' sessions.
   const snap=await db.collection('organizations').doc(organizationId).collection('financeEntities').doc(financeEntityId).collection('countVerificationSessions').where('participants','array-contains',uid).limit(101).get();
   const items=snap.docs.slice(0,100).flatMap(doc=>{
    const s=doc.data()||{};
    if(s.organizationId!==organizationId||s.financeEntityId!==financeEntityId||s.id!==doc.id||!v3IsValidSessionId(s.id)||!v3IsParticipant(s,uid)||s.status!=='pending'||!Number.isSafeInteger(s.version)||s.version<1||
       !Array.isArray(s.confirmations)||s.confirmations.some((c:unknown)=>!c||typeof c!=='object'||Array.isArray(c)||('operatorUid' in c&&c.operatorUid===uid)||('independentCounterUid' in c&&c.independentCounterUid===uid)))return [];
    const label=typeof s.serviceLabel==='string'?s.serviceLabel.replace(/[\u0000-\u001f\u007f]/g,' ').trim().slice(0,120):'';
    const date=typeof s.serviceDate==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s.serviceDate)?s.serviceDate:null;
    return [{id:s.id,version:s.version,serviceLabel:label,serviceDate:date}];
   }).sort((a,b)=>(b.serviceDate||'').localeCompare(a.serviceDate||'')||a.id.localeCompare(b.id));
   return res.status(200).json({schemaVersion:1,organizationId,financeEntityId,sessions:items.slice(0,25),limited:snap.docs.length>100||items.length>25});
  }catch(e:unknown){
   const status=(e as {status?:number})?.status;
   return res.status([400,401,403,404,409].includes(status??0)?status!:503).json({error:'COUNT_ASSIST_UNAVAILABLE'});
  }
 };
}
export const connectCountSessions=createConnectCountSessionsHandler();
