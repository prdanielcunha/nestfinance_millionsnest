import type { VercelRequest } from '@vercel/node';
import { createCountAssistPreviewHandler } from './countVerificationsAssistPreview.js';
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
