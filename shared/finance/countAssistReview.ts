import { CONTRIBUTION_RECEIPT_METHODS, type ContributionReceiptMethod } from './contributionBreakdown.js';
import { validateCountV3ReceiptLines } from './countV3PurposeReceipt.js';

/**
 * Advisory-only boundary between an untrusted extraction and Count V3.
 * No identity, storage, session mutation, submission or authority is created.
 * A review-ready result STILL needs human confirmation of the exact revision.
 */
export type CountAssistPurpose = 'tithe' | 'offering' | 'other';
type CandidateLine = { purpose: CountAssistPurpose; receiptMethod: ContributionReceiptMethod; amountCents: number };
type ReviewIssue = { row: number | null; field: 'purpose' | 'receiptMethod' | 'amountCents' | 'controlTotalCents' | 'lines'; reason: 'missing' | 'uncertain' | 'invalid' | 'duplicate_dimension' | 'mismatch' };
export type CountAssistReview =
  | { status: 'clarify'; issues: ReviewIssue[] }
  | { status: 'review_required'; lines: CandidateLine[]; totalCents: number; controlTotalCents: number | null; requiresHumanConfirmation: true };

const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const exactKeys = (v: Record<string, unknown>, keys: string[]) => Object.keys(v).every(k => keys.includes(k));
const isCents = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 && v <= 10_000_000_000;

export function prepareCountAssistReview(input: unknown): CountAssistReview {
  if (!isRecord(input) || !exactKeys(input, ['lines', 'controlTotalCents']) || !Array.isArray(input.lines) || input.lines.length === 0 || input.lines.length > 100) {
    return { status: 'clarify', issues: [{ row: null, field: 'lines', reason: 'invalid' }] };
  }
  const issues: ReviewIssue[] = [];
  const lines: CandidateLine[] = [];
  const seen = new Set<string>();
  for (const [row, raw] of input.lines.entries()) {
    if (!isRecord(raw) || !exactKeys(raw, ['purpose', 'receiptMethod', 'amountCents', 'uncertainFields']) ||
        !Array.isArray(raw.uncertainFields) || raw.uncertainFields.some(f => typeof f !== 'string' || !['purpose', 'receiptMethod', 'amountCents'].includes(f))) {
      issues.push({ row, field: 'lines', reason: 'invalid' });
      continue;
    }
    const before = issues.length;
    const uncertainty = raw.uncertainFields;
    const fields = ['purpose', 'receiptMethod', 'amountCents'] as const;
    for (const field of fields) {
      if (uncertainty.includes(field)) issues.push({ row, field, reason: 'uncertain' });
      else if (raw[field] === null || raw[field] === undefined) issues.push({ row, field, reason: 'missing' });
      else if (field === 'purpose' && (typeof raw[field] !== 'string' || !['tithe', 'offering', 'other'].includes(raw[field])) ||
               field === 'receiptMethod' && !CONTRIBUTION_RECEIPT_METHODS.includes(raw[field] as ContributionReceiptMethod) ||
               field === 'amountCents' && !isCents(raw[field])) issues.push({ row, field, reason: 'invalid' });
    }
    if (before !== issues.length) continue;
    // No implicit summation of repeated dimensions extracted from a conversation:
    // they could be duplicate statements or corrections, not separate envelopes.
    const key = raw.purpose + '|' + raw.receiptMethod;
    if (seen.has(key)) { issues.push({ row, field: 'lines', reason: 'duplicate_dimension' }); continue; }
    seen.add(key);
    lines.push({ purpose: raw.purpose as CountAssistPurpose, receiptMethod: raw.receiptMethod as ContributionReceiptMethod, amountCents: raw.amountCents as number });
  }
  const control = input.controlTotalCents ?? null;
  if (control !== null && (typeof control !== 'number' || !Number.isSafeInteger(control) || control < 0 || control > 20_000_000_000)) issues.push({ row: null, field: 'controlTotalCents', reason: 'invalid' });
  if (issues.length) return { status: 'clarify', issues };
  try {
    // Adapt only for the pure canonical calculation; never expose a line marked
    // explicit to callers until the separate human confirmation boundary.
    const preview = validateCountV3ReceiptLines(lines.map(l => ({ ...l, classificationSource: 'explicit' })), control);
    return { status: 'review_required', lines, totalCents: preview.totalCents, controlTotalCents: preview.controlTotalCents, requiresHumanConfirmation: true };
  } catch (error) {
    return { status: 'clarify', issues: [{ row: null, field: error instanceof Error && error.message === 'COUNT_V3_CONTROL_TOTAL_MISMATCH' ? 'controlTotalCents' : 'lines', reason: error instanceof Error && error.message === 'COUNT_V3_CONTROL_TOTAL_MISMATCH' ? 'mismatch' : 'invalid' }] };
  }
}
