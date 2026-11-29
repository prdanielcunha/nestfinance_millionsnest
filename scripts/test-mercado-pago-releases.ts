import assert from 'node:assert/strict';
import { previewMercadoPagoReleases } from '../shared/finance/mercadoPagoReleases.js';

const header = 'DATE;SOURCE_ID;RECORD_TYPE;DESCRIPTION;GROSS_AMOUNT;MP_FEE_AMOUNT;NET_CREDIT_AMOUNT;NET_DEBIT_AMOUNT;CURRENCY_ID';
const payment = '2026-11-29T23:15:00-0300;demo-pay;release;payment;100,00;-4,00;96,00;0;BRL';
const payout = '2026-11-30T10:00:00-0300;demo-out;release;payout;;;0;96,00;BRL';
const preview = previewMercadoPagoReleases([
  '\uFEFF' + header,
  payment,
  payment,
  '2026-11-29T23:15:00-0300;demo-out;available_balance;pre_payout_demo-out;;;100,00;0;BRL',
  payout,
  '2026-11-30T10:00:00-0300;demo-out;available_balance;pos_payout_demo-out;;;4,00;0;BRL',
  '2026-11-30;demo-invalid;release;payment;100,000;4;96;0;BRL',
  '2026-11-30;demo-foreign;release;payment;100;4;96;0;USD',
].join('\r\n'));

assert.deepEqual(preview, {
  rows: [
    { sourceId: 'demo-pay', date: '2026-11-29', kind: 'payment', description: 'payment', grossCents: 10000, feeCents: -400, creditCents: 9600, debitCents: 0 },
    { sourceId: 'demo-out', date: '2026-11-30', kind: 'payout', description: 'payout', grossCents: null, feeCents: null, creditCents: 0, debitCents: 9600 },
  ],
  duplicateRows: 1,
  invalidRows: 2,
});

const comma = previewMercadoPagoReleases([
  header.replaceAll(';', ','),
  '2026-11-30,demo-comma,release,"descritivo, com vírgula",100.00,4,96,0,BRL',
  '2026-02-31,demo-date,release,payment,100,4,96,0,BRL',
].join('\n'));
assert.equal(comma.rows[0]?.description, 'descritivo, com vírgula');
assert.equal(comma.invalidRows, 1);
assert.throws(() => previewMercadoPagoReleases('date,amount\n2026-11-30,100'));
assert.throws(() => previewMercadoPagoReleases(header + '\n"unterminated'));
console.log('Mercado Pago release preview: payment, payout, balance rows, duplicates, CSV escapes, dates and invalid data passed.');
