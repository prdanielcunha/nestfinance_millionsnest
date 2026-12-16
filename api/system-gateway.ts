import type { VercelRequest, VercelResponse } from '@vercel/node';
import { connectUsageScope, connectUsageSnapshot, connectUsageHistory } from '../server/vercel-handlers/system/connectUsage.js';
import release from '../server/vercel-handlers/system/release.js';
import connectSupportDraft from '../server/vercel-handlers/system/connectSupportDraft.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  let operation = req.query.operation;
  if (Array.isArray(operation)) {
    operation = operation[0];
  }

  if (req.query) {
    delete req.query.operation;
  }

  switch (operation) {
    case 'connect-support-draft':
      return connectSupportDraft(req, res);
    case 'connect-usage-scope':
      return connectUsageScope(req,res);
    case 'connect-usage':
      return connectUsageSnapshot(req,res);
    case 'connect-usage-history':
      return connectUsageHistory(req,res);
    case 'release':
      return release(req, res);
    default:
      return res.status(404).json({ error: 'ROUTE_NOT_FOUND' });
  }
}
