import type { VercelRequest, VercelResponse } from '@vercel/node';
import { resolveFinanceRequestContext } from './accessHelpers.js';
import { assertCountV3Enabled, assertV3Session, v3IsParticipant, v3IsValidSessionId } from './countVerificationV3Common.js';
import { extractSimpleCountText } from '../../../shared/finance/countAssistText.js';
import { describeCountAssistProposal } from '../../../shared/finance/countAssistClarification.js';

type Context = { uid: string; organizationId: string; financeEntityId: string; session: Record<string, any> };
type Loader = (req: VercelRequest, entity: string, count: string) => Promise<Context>;
const object = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const safeId = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= 180 && v === v.trim() && !['.','..'].includes(v) && !/[\\/\u0000-\u001f\u007f]/.test(v);
const locales = ['pt-BR','en','es'] as const;
type Locale = typeof locales[number];
const restart = {'pt-BR':'Pode me dizer os valores dos dízimos e das ofertas?',en:'Could you tell me the tithe and offering amounts?',es:'¿Puedes decirme los valores de los diezmos y las ofrendas?'};

/** Native Finance auth only. Never grant a Connect-bound identity here.
 * The canonical resolver verifies Firebase revocation, Hub membership,
 * count capability and entity scope. No cross-app DB access is introduced.
 */
async function loadOwnContext(req: VercelRequest, entity: string, count: string): Promise<Context> {
  const { db, uid, organizationId, financeEntityId } = await resolveFinanceRequestContext(req, 'finance.count.execute');
  if (financeEntityId !== entity) throw {status:403};
  const doc = await db.collection('organizations').doc(organizationId).collection('financeEntities').doc(entity)
    .collection('countVerificationSessions').doc(count).get();
  if (!doc.exists) throw {status:404};
  return {uid, organizationId, financeEntityId, session:doc.data() || {}};
}

/** Actual gateway entry, disabled by default. It is strictly advisory:
 * no draft persistence, confirmation, submission, AI or message dispatch.
 * The expected Count version is checked against the authenticated snapshot;
 * future submission must revalidate and CAS through canonical Count.
 */
export function createCountAssistPreviewHandler(load: Loader = loadOwnContext, enabled = () => process.env.NESTFINANCE_COUNT_ASSIST_PREVIEW_ENABLED === 'true') {
  return async (req: VercelRequest, res: VercelResponse) => {
    res.setHeader('Cache-Control', 'private, no-store');
    if (req.method !== 'POST') return res.status(405).json({error:'METHOD_NOT_ALLOWED'});
    if (!enabled()) return res.status(404).json({error:'COUNT_ASSIST_NOT_ENABLED'});
    try {
      assertCountV3Enabled();
      const body:unknown=req.body;
      if (!object(body) || Object.keys(body).some(k=>!['financeEntityId','countSessionId','expectedVersion','text','locale'].includes(k)) ||
          !safeId(body.financeEntityId) || !v3IsValidSessionId(body.countSessionId) ||
          typeof body.expectedVersion!=='number' || !Number.isSafeInteger(body.expectedVersion) || body.expectedVersion<1 ||
          typeof body.text!=='string' || !body.text.trim() || body.text.length>500 ||
          (body.locale!==undefined && !locales.includes(body.locale as Locale))) {
        return res.status(400).json({error:'INVALID_PARAMETERS'});
      }
      const locale=(body.locale ?? 'pt-BR') as Locale;
      const {uid,organizationId,financeEntityId,session}=await load(req,body.financeEntityId,body.countSessionId);
      if (!safeId(uid)||!safeId(organizationId)||financeEntityId!==body.financeEntityId) throw {status:403};
      assertV3Session(session,organizationId,financeEntityId);
      if (session.id!==body.countSessionId) throw {status:404};
      if (!v3IsParticipant(session,uid)) throw {status:403};
      // Never read or return another person's financial material. Reject
      // any existing own submission (including assisted mode) conservatively.
      if (!Array.isArray(session.confirmations) || session.confirmations.some((c:unknown)=>!object(c)||c.operatorUid===uid||c.independentCounterUid===uid)) {
        return res.status(409).json({error:'COUNT_ASSIST_NOT_AVAILABLE'});
      }
      if (session.status!=='pending'||session.version!==body.expectedVersion) return res.status(409).json({error:'COUNT_ASSIST_NOT_AVAILABLE'});
      const result=extractSimpleCountText(body.text);
      const base={schemaVersion:1,countSessionId:body.countSessionId,expectedVersion:body.expectedVersion,advisoryOnly:true,requiresHumanConfirmation:true};
      if(result.status==='unsupported')return res.status(200).json({...base,status:'restate',prompt:restart[locale]});
      const prompt=describeCountAssistProposal(result.candidates,locale);
      // Only echo bounded structured values produced from the caller's own
      // message; no raw text, peer totals, evidence, user IDs or auth claims.
      return res.status(200).json({...base,status:prompt.kind,prompt:prompt.text,candidates:result.candidates});
    } catch(error:any) {
      if(error?.status===401||['auth/id-token-revoked','auth/id-token-expired','auth/invalid-id-token','auth/argument-error'].includes(error?.code))return res.status(401).json({error:'UNAUTHORIZED'});
      if(error?.status===403||error?.message==='FORBIDDEN_FINANCE_ACCESS')return res.status(403).json({error:'FORBIDDEN'});
      if(error?.status===404||error?.message==='COUNT_SESSION_NOT_FOUND'||error?.message==='FINANCE_ENTITY_NOT_FOUND')return res.status(404).json({error:'COUNT_ASSIST_NOT_AVAILABLE'});
      if(error?.status===400)return res.status(400).json({error:'INVALID_PARAMETERS'});
      if(error?.status===409||error?.message==='FINANCE_ENTITY_NOT_ACTIVE')return res.status(409).json({error:'COUNT_ASSIST_NOT_AVAILABLE'});
      return res.status(503).json({error:'COUNT_ASSIST_UNAVAILABLE'});
    }
  };
}
export default createCountAssistPreviewHandler();
