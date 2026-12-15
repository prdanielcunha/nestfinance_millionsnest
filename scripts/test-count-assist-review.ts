import assert from 'node:assert/strict';
import { prepareCountAssistReview } from '../shared/finance/countAssistReview.js';
const tithe = { purpose: 'tithe', receiptMethod: 'cash', amountCents: 30000, uncertainFields: [] };
const offering = { purpose: 'offering', receiptMethod: 'cash', amountCents: 20000, uncertainFields: [] };
const result = prepareCountAssistReview({ lines: [tithe, offering] });
assert.deepEqual(result, { status: 'review_required', lines: [{ purpose: 'tithe', receiptMethod: 'cash', amountCents: 30000 }, { purpose: 'offering', receiptMethod: 'cash', amountCents: 20000 }], totalCents: 50000, controlTotalCents: null, requiresHumanConfirmation: true });
assert.deepEqual(prepareCountAssistReview({ lines: [tithe, {...offering, amountCents: null}] }), { status: 'clarify', issues: [{ row: 1, field: 'amountCents', reason: 'missing' }] });
assert.deepEqual(prepareCountAssistReview({ lines: [tithe, {...offering, uncertainFields: ['amountCents']}] }), { status: 'clarify', issues: [{ row: 1, field: 'amountCents', reason: 'uncertain' }] });
assert.deepEqual(prepareCountAssistReview({ lines: [{...tithe, receiptMethod: null}] }), { status: 'clarify', issues: [{ row: 0, field: 'receiptMethod', reason: 'missing' }] });
assert.deepEqual(prepareCountAssistReview({ lines: [tithe, offering], controlTotalCents: 55000 }), { status: 'clarify', issues: [{ row: null, field: 'controlTotalCents', reason: 'mismatch' }] });
assert.deepEqual(prepareCountAssistReview({ lines: [tithe, {...tithe, amountCents: 35000}] }), { status: 'clarify', issues: [{ row: 1, field: 'lines', reason: 'duplicate_dimension' }] });
assert.equal(prepareCountAssistReview({ lines: [tithe, {...tithe, receiptMethod: 'pix'}] }).status, 'review_required');
assert.equal(prepareCountAssistReview({ lines: [{...tithe, amountCents: 0}], controlTotalCents: 0 }).status, 'review_required');
for (const raw of [null, {}, { lines: [] }, { lines: [tithe], confirmed: true }, { lines: [{...tithe, classificationSource: 'explicit'}] }, { lines: [{...tithe, amountCents: '30000'}] }, { lines: [{...tithe, amountCents: -1}] }, { lines: [{...tithe, amountCents: 0.5}] }, { lines: [{...tithe, purpose: 'pix'}] }, { lines: [{...tithe, uncertainFields: ['unknown']}] }, { lines: [tithe], controlTotalCents: '30000' }]) assert.equal(prepareCountAssistReview(raw).status, 'clarify');
for (const invalid of [
  { ...tithe, purpose: ['tithe'] },
  { ...tithe, purpose: { toString: null } },
  { ...tithe, uncertainFields: [['amountCents']] },
  { ...tithe, uncertainFields: [{ toString: null }] },
]) assert.equal(prepareCountAssistReview({ lines: [invalid] }).status, 'clarify');
console.log('Count Assist review: exact cents, required fields, uncertain values, duplicate dimensions, control totals and advisory-only output passed');
