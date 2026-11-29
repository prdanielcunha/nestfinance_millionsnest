import { parse } from 'csv-parse/browser/esm/sync';

export const MERCADO_PAGO_MAX_CSV_BYTES = 2 * 1024 * 1024;

const REQUIRED_COLUMNS = [
  'DATE', 'SOURCE_ID', 'RECORD_TYPE', 'DESCRIPTION',
  'GROSS_AMOUNT', 'MP_FEE_AMOUNT', 'NET_CREDIT_AMOUNT', 'NET_DEBIT_AMOUNT',
] as const;

type Column = typeof REQUIRED_COLUMNS[number];

export type MercadoPagoReleaseRow = {
  sourceId: string;
  date: string;
  kind: 'payment' | 'payout' | 'other';
  description: string;
  grossCents: number | null;
  feeCents: number | null;
  creditCents: number | null;
  debitCents: number | null;
};

export type MercadoPagoReleasePreview = {
  rows: MercadoPagoReleaseRow[];
  duplicateRows: number;
  invalidRows: number;
};

function moneyCents(raw: string): number | null {
  if (!/^[+-]?\d+(?:[.,]\d{1,2})?$/.test(raw)) return null;
  const [whole, fractional = ''] = raw.replace(/^[+-]/, '').split(/[.,]/);
  const cents = Number(whole) * 100 + Number(fractional.padEnd(2, '0'));
  return Number.isSafeInteger(cents) ? (raw.startsWith('-') ? -cents : cents) : null;
}

function releaseDay(raw: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}(?:$|T)/.test(raw)) return null;
  if (raw.includes('T') && !Number.isFinite(Date.parse(raw))) return null;
  const day = raw.slice(0, 10);
  const parsed = new Date(`${day}T00:00:00Z`);
  return Number.isFinite(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === day ? day : null;
}

export function previewMercadoPagoReleases(input: string): MercadoPagoReleasePreview {
  if (!input || input.length > MERCADO_PAGO_MAX_CSV_BYTES) throw new Error('invalid_report');

  // Both export separators are allowed. Header names, rather than column order, identify the format.
  const header = input.split(/\r?\n/, 1)[0];
  const fields: string[][] = parse(input, {
    bom: true,
    delimiter: header.includes(';') ? ';' : ',',
    skip_empty_lines: true,
    max_record_size: 64 * 1024,
    trim: true,
  });
  const [columns = [], ...records] = fields;
  const names = columns.map((name) => name.toUpperCase());
  if (new Set(names).size !== names.length || REQUIRED_COLUMNS.some((name) => !names.includes(name))) {
    throw new Error('invalid_report');
  }

  const index = new Map(REQUIRED_COLUMNS.map((name) => [name, names.indexOf(name)]));
  const currencyIndex = names.indexOf('CURRENCY_ID');
  const seen = new Set<string>();
  const rows: MercadoPagoReleaseRow[] = [];
  let duplicateRows = 0;
  let invalidRows = 0;

  for (const record of records) {
    const get = (name: Column) => record[index.get(name)!].trim();
    const recordType = get('RECORD_TYPE').toLowerCase();
    if (['initial_available_balance', 'available_balance', 'total'].includes(recordType)) continue;

    const sourceId = get('SOURCE_ID');
    const description = get('DESCRIPTION');
    const currency = record[currencyIndex]?.trim().toUpperCase();
    const date = releaseDay(get('DATE'));
    const amounts = (['GROSS_AMOUNT', 'MP_FEE_AMOUNT', 'NET_CREDIT_AMOUNT', 'NET_DEBIT_AMOUNT'] as const)
      .map((name) => ({ raw: get(name), cents: moneyCents(get(name)) }));
    const [gross, fee, credit, debit] = amounts;
    if (!recordType || !date || (currency && currency !== 'BRL') ||
        amounts.some(({ raw, cents }) => raw !== '' && cents === null) ||
        (credit.cents === null && debit.cents === null)) {
      invalidRows += 1;
      continue;
    }

    const identity = JSON.stringify([recordType, sourceId, get('DATE'), description, ...amounts.map(({ cents }) => cents)]);
    if (sourceId && seen.has(identity)) {
      duplicateRows += 1;
      continue;
    }
    if (sourceId) seen.add(identity);

    const kind = description.toLowerCase() === 'payment' && recordType === 'release'
      ? 'payment'
      : description.toLowerCase() === 'payout' && sourceId && debit.cents && !credit.cents
        ? 'payout'
        : 'other';
    rows.push({
      sourceId, date, kind, description,
      grossCents: gross.cents, feeCents: fee.cents,
      creditCents: credit.cents, debitCents: debit.cents,
    });
  }

  return { rows, duplicateRows, invalidRows };
}
