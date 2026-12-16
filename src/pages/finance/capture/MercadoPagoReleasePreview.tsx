import { useRef, useState } from 'react';
import { FileSpreadsheet } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { APP_ROUTES } from '@/src/app/router/routes';
import { Button, Surface } from '@/src/components/foundation';
import { useLanguage } from '@/src/contexts/LanguageContext';
import type {
  MercadoPagoReleasePreview as ReleasePreview,
  MercadoPagoReleaseRow,
} from '@/shared/finance/mercadoPagoReleases';
import { formatTransactionCurrency, getTransactionCreateLocale } from '../transactions/transactionCreateModel';

const COPY = {
  PT: {
    title: 'Conferir relatório do Mercado Pago',
    intro: 'Escolha o CSV de Liberações em reais para ver valores, tarifas e datas.',
    choose: 'Escolher CSV', change: 'Trocar CSV', clear: 'Fechar prévia', loading: 'Lendo arquivo…',
    invalid: 'Não foi possível ler este arquivo. Exporte de novo o CSV de Liberações, com os cabeçalhos originais.',
    tooLarge: 'O arquivo passa de 2 MB. Exporte um período menor no Mercado Pago.',
    entries: (n: number) => n === 1 ? '1 movimentação para conferir' : `${n} movimentações para conferir`,
    skipped: (n: number) => `Fora da prévia por dados inválidos ou outra moeda: ${n}.`,
    duplicates: (n: number) => n === 1 ? '1 linha repetida foi ignorada.' : `${n} linhas repetidas foram ignoradas.`,
    noItems: 'Este arquivo não tem movimentações que possam ser exibidas.',
    gross: 'Valor bruto', fee: 'Tarifa Mercado Pago', credit: 'Líquido creditado', debit: 'Líquido debitado',
    payment: 'Pagamento liberado', payout: 'Saque ou repasse', other: 'Outra operação',
    transfer: 'Preparar transferência', transferHint: 'Use quando o saldo foi para outra conta da igreja. Confira a data e o valor que o banco recebeu.',
    transferDescription: 'Repasse Mercado Pago',
    privacy: 'O arquivo fica no seu aparelho. A prévia não cria lançamentos.',
    previous: 'Anterior', next: 'Próxima',
    page: (current: number, total: number) => `Página ${current} de ${total}`,
  },
  EN: {
    title: 'Review a Mercado Pago report',
    intro: 'Choose a Releases CSV in Brazilian reais to see amounts, fees and dates.',
    choose: 'Choose CSV', change: 'Replace CSV', clear: 'Close preview', loading: 'Reading file…',
    invalid: 'Could not read this file. Export the Releases CSV again with its original headers.',
    tooLarge: 'The file exceeds 2 MB. Export a shorter period in Mercado Pago.',
    entries: (n: number) => n === 1 ? '1 transaction to review' : `${n} transactions to review`,
    skipped: (n: number) => `Skipped due to invalid data or a different currency: ${n}.`,
    duplicates: (n: number) => n === 1 ? '1 repeated row was skipped.' : `${n} repeated rows were skipped.`,
    noItems: 'This file has no transactions to display.',
    gross: 'Gross amount', fee: 'Mercado Pago fee', credit: 'Net credit', debit: 'Net debit',
    payment: 'Released payment', payout: 'Withdrawal or payout', other: 'Other transaction',
    transfer: 'Prepare transfer', transferHint: 'Use this when funds moved to another church account. Check the date and amount the bank received.',
    transferDescription: 'Mercado Pago payout',
    privacy: 'The file stays on your device. The preview creates no entries.',
    previous: 'Previous', next: 'Next',
    page: (current: number, total: number) => `Page ${current} of ${total}`,
  },
  ES: {
    title: 'Revisar el informe de Mercado Pago',
    intro: 'Elige el CSV de Liberaciones en reales para ver importes, comisiones y fechas.',
    choose: 'Elegir CSV', change: 'Cambiar CSV', clear: 'Cerrar vista previa', loading: 'Leyendo archivo…',
    invalid: 'No se pudo leer el archivo. Vuelve a exportar el CSV de Liberaciones con los encabezados originales.',
    tooLarge: 'El archivo supera 2 MB. Exporta un período más corto en Mercado Pago.',
    entries: (n: number) => n === 1 ? '1 movimiento para revisar' : `${n} movimientos para revisar`,
    skipped: (n: number) => `Filas omitidas por datos inválidos u otra moneda: ${n}.`,
    duplicates: (n: number) => n === 1 ? 'Se omitió 1 fila repetida.' : `Se omitieron ${n} filas repetidas.`,
    noItems: 'Este archivo no tiene movimientos para mostrar.',
    gross: 'Importe bruto', fee: 'Comisión Mercado Pago', credit: 'Crédito neto', debit: 'Débito neto',
    payment: 'Pago liberado', payout: 'Retiro o traspaso', other: 'Otra operación',
    transfer: 'Preparar transferencia', transferHint: 'Úsalo cuando el dinero pasó a otra cuenta de la iglesia. Comprueba la fecha y el importe que recibió el banco.',
    transferDescription: 'Traspaso de Mercado Pago',
    privacy: 'El archivo queda en tu dispositivo. La vista previa no crea movimientos.',
    previous: 'Anterior', next: 'Siguiente',
    page: (current: number, total: number) => `Página ${current} de ${total}`,
  },
} as const;

const PAGE_SIZE = 6;

export function MercadoPagoReleasePreview({ organizationId, financeEntityId }: {
  organizationId: string;
  financeEntityId: string;
}) {
  const { language } = useLanguage();
  const navigate = useNavigate();
  const copy = COPY[language];
  const input = useRef<HTMLInputElement>(null);
  const chooseButton = useRef<HTMLButtonElement>(null);
  const version = useRef(0);
  const [preview, setPreview] = useState<ReleasePreview | null>(null);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function load(file: File) {
    const requestVersion = ++version.current;
    setPreview(null);
    setError('');
    setPage(0);
    setLoading(true);
    try {
      const { MERCADO_PAGO_MAX_CSV_BYTES, previewMercadoPagoReleases } = await import('@/shared/finance/mercadoPagoReleases');
      if (version.current !== requestVersion) return;
      if (file.size > MERCADO_PAGO_MAX_CSV_BYTES) {
        setError(copy.tooLarge);
        return;
      }
      const result = previewMercadoPagoReleases(await file.text());
      if (version.current === requestVersion) setPreview(result);
    } catch {
      if (version.current === requestVersion) setError(copy.invalid);
    } finally {
      if (version.current === requestVersion) setLoading(false);
    }
  }

  function prepareTransfer(row: MercadoPagoReleaseRow) {
    if (row.kind !== 'payout' || !row.debitCents || !row.sourceId) return;
    navigate(`${APP_ROUTES.transactionCreate}?direction=transfer`, {
      state: {
        mercadoPagoTransfer: {
          organizationId,
          financeEntityId,
          amountCents: Math.abs(row.debitCents),
          date: row.date,
          description: `${copy.transferDescription} · ${row.sourceId}`.slice(0, 180),
        },
      },
    });
  }

  const totalPages = Math.ceil((preview?.rows.length ?? 0) / PAGE_SIZE);
  const dateFormat = new Intl.DateTimeFormat(getTransactionCreateLocale(language), { dateStyle: 'medium', timeZone: 'UTC' });

  return (
    <Surface variant="elevated" radius="xl" className="mt-5 p-5 sm:p-6">
      <input ref={input} hidden type="file" accept=".csv,text/csv" onChange={(event) => {
        const file = event.currentTarget.files?.[0];
        event.currentTarget.value = '';
        if (file) void load(file);
      }} />
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-text-primary">{copy.title}</h2>
          <p className="mt-1 text-sm leading-relaxed text-text-secondary">{copy.intro}</p>
          <p className="mt-1 text-sm text-text-muted">{copy.privacy}</p>
        </div>
        <Button ref={chooseButton} variant="secondary" size="lg"
          leadingIcon={<FileSpreadsheet className="h-5 w-5" />} onClick={() => input.current?.click()} disabled={loading}>
          {loading ? copy.loading : preview ? copy.change : copy.choose}
        </Button>
      </div>
      {error ? <p role="alert" className="mt-4 text-sm font-medium text-semantic-danger">{error}</p> : null}
      {preview ? (
        <div className="mt-5 space-y-4 border-t border-border-subtle pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p role="status" className="font-semibold text-text-primary">{copy.entries(preview.rows.length)}</p>
            <Button variant="ghost" onClick={() => { setPreview(null); chooseButton.current?.focus(); }}>{copy.clear}</Button>
          </div>
          {preview.invalidRows > 0 ? <p className="text-sm text-semantic-warning">{copy.skipped(preview.invalidRows)}</p> : null}
          {preview.duplicateRows > 0 ? <p className="text-sm text-text-secondary">{copy.duplicates(preview.duplicateRows)}</p> : null}
          {preview.rows.length === 0 ? <p className="text-sm text-text-secondary">{copy.noItems}</p> : null}
          <ol className="space-y-2">
            {preview.rows.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE).map((row, index) => (
              <li key={page * PAGE_SIZE + index} className="rounded-xl border border-border-subtle p-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="font-medium text-text-primary">{copy[row.kind]}</p>
                  <time dateTime={row.date} className="text-sm text-text-secondary">{dateFormat.format(new Date(row.date))}</time>
                </div>
                {row.description && row.kind === 'other' ? <p className="mt-1 break-words text-sm text-text-muted">{row.description}</p> : null}
                {row.sourceId ? <p className="mt-1 break-all text-sm text-text-muted">{row.sourceId}</p> : null}
                <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {([
                    [copy.gross, row.grossCents], [copy.fee, row.feeCents],
                    [copy.credit, row.creditCents === 0 && row.debitCents ? null : row.creditCents],
                    [copy.debit, row.debitCents === 0 && row.creditCents ? null : row.debitCents],
                  ] as const).map(([label, cents]) => cents === null ? null : (
                    <div key={label}>
                      <dt className="text-sm text-text-secondary">{label}</dt>
                      <dd className="mt-1 font-semibold tabular-nums text-text-primary">{formatTransactionCurrency(cents, language)}</dd>
                    </div>
                  ))}
                </dl>
                {row.kind === 'payout' ? (
                  <div className="mt-3 flex flex-col gap-2 sm:items-start">
                    <p className="text-sm text-text-secondary">{copy.transferHint}</p>
                    <Button variant="secondary" onClick={() => prepareTransfer(row)}>{copy.transfer}</Button>
                  </div>
                ) : null}
              </li>
            ))}
          </ol>
          {totalPages > 1 ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Button variant="secondary" disabled={page === 0} onClick={() => setPage(page - 1)}>{copy.previous}</Button>
              <span aria-live="polite" className="text-sm text-text-secondary">{copy.page(page + 1, totalPages)}</span>
              <Button variant="secondary" disabled={page + 1 === totalPages} onClick={() => setPage(page + 1)}>{copy.next}</Button>
            </div>
          ) : null}
        </div>
      ) : null}
    </Surface>
  );
}
