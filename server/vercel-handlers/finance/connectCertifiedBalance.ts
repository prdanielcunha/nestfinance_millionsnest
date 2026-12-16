import type { VercelRequest, VercelResponse } from '@vercel/node';
import { resolveConnectFinanceReadContext } from './connectReadContext.js';
import { hasEffectiveCapability } from './accessHelpers.js';
import { loadCertifiedTodayBalance } from './certifiedTodayBalance.js';

type Dependencies = {
  enabled: () => boolean;
  resolve: typeof resolveConnectFinanceReadContext;
  load: typeof loadCertifiedTodayBalance;
};

const validEntity = (v: unknown): v is string => typeof v === 'string' &&
  v.length > 0 && v.length <= 180 && v === v.trim() &&
  v !== '.' && v !== '..' && !/[\\/\u0000-\u001f]/.test(v);

/** Read-only Connect domain adapter. Only the existing certified book can
 * supply a monetary result. Never use proposals or legacy totals as fallback.
 * This adapter does not authorize delivery, WhatsApp spending or posting.
 */
export function createConnectCertifiedBalanceHandler(deps: Dependencies = {
  enabled: () => process.env.NESTFINANCE_CONNECT_CERTIFIED_BALANCE_ENABLED === 'true',
  resolve: resolveConnectFinanceReadContext,
  load: loadCertifiedTodayBalance,
}) {
  return async (req: VercelRequest, res: VercelResponse) => {
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const fail = (status: number) => res.status(status).json({ error: 'FINANCE_BALANCE_UNAVAILABLE' });
    if (!deps.enabled()) return fail(404);
    if (req.method !== 'POST') return fail(405);
    const body = req.body;
    if (!body || typeof body !== 'object' || Array.isArray(body) ||
        Object.keys(body).length !== 1 || !Object.hasOwn(body, 'financeEntityId') ||
        !validEntity(body.financeEntityId)) return fail(400);
    try {
      const access = await deps.resolve(req);
      if (access.financeEntityId !== body.financeEntityId) return fail(403);
      if (!hasEffectiveCapability(access.sessionList, 'finance.balance.view')) return fail(403);
      const result = await deps.load(access.db, access.organizationId, access.financeEntityId);
      if (result === null || result.state === 'unavailable') {
        return res.status(200).json({ schemaVersion: 1, balance: { state: 'unavailable', amountCents: null } });
      }
      if (result.state === 'restricted') return fail(403);
      if (result.state !== 'available' || !Number.isSafeInteger(result.amountCents)) return fail(503);
      return res.status(200).json({
        schemaVersion: 1,
        balance: { state: 'available', amountCents: result.amountCents },
      });
    } catch (error: any) {
      return fail([400, 401, 403, 404, 409].includes(error?.status) ? error.status : 503);
    }
  };
}
export default createConnectCertifiedBalanceHandler();
