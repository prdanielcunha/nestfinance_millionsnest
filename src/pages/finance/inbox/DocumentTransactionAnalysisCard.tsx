import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, ArrowRight, BadgeCheck, FileSearch, ShieldCheck, Sparkles } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { APP_ROUTES } from '@/src/app/router/routes';
import { Button, Surface } from '@/src/components/foundation';
import { useAuth } from '@/src/hooks/useAuth';
import { useFinanceEntity } from '@/src/contexts/FinanceEntityContext';
import { useLanguage } from '@/src/contexts/LanguageContext';
import { hasEffectiveCapability } from '@/src/lib/permissions';
import { transactionsService } from '@/src/services/transactionsService';
import {
  universalEvidenceInboxService,
  type UniversalEvidenceDetail,
} from '@/src/services/universalEvidenceInboxService';
import { generateLedgerId } from '@/shared/finance/ledger/ids';
import { extractPixEndToEndId } from '@/shared/finance/pixEndToEndId';
import { formatCnpj } from '@/shared/finance/taxId';
import { formatTransactionInputAmount } from '../transactions/transactionCreateModel';
import { DOCUMENT_ANALYSIS_COPY } from './documentAnalysisCopy';

type Props = {
  evidence: UniversalEvidenceDetail;
  canCreateDraft: boolean;
  onChanged: () => Promise<void> | void;
  previewAction?: { label: string; href: string; open: () => void; loading: boolean };
};

const REVIEW_GUIDANCE = {
  PT: { checkAmount: 'Confira o valor no comprovante.', accountNext: 'Você pode escolher a conta na próxima etapa.', pixId: 'Código da transação Pix (opcional)', pixHint: 'Confira ou copie o código que começa com E no comprovante. Ele ajuda a localizar o Pix no extrato.', pixInvalid: 'Confira o código Pix no comprovante. Ele tem 32 caracteres.' },
  EN: { checkAmount: 'Check the amount on the receipt.', accountNext: 'You can choose the account in the next step.', pixId: 'Pix transaction ID (optional)', pixHint: 'Check or copy the code starting with E on the receipt. It helps find this Pix payment on the statement.', pixInvalid: 'Check the Pix transaction ID on the receipt. It has 32 characters.' },
  ES: { checkAmount: 'Comprueba el importe en el comprobante.', accountNext: 'Puedes elegir la cuenta en el siguiente paso.', pixId: 'Código de la transacción Pix (opcional)', pixHint: 'Comprueba o copia el código que empieza con E. Ayuda a encontrar este Pix en el extracto.', pixInvalid: 'Comprueba el código Pix en el comprobante. Tiene 32 caracteres.' },
} as const;

const PAYMENT_LABELS = {
  PT: {
    cash: 'Dinheiro',
    pix: 'Pix',
    bank_transfer: 'Transferência bancária',
    bank_deposit: 'Depósito bancário',
    debit_card: 'Cartão de débito',
    credit_card: 'Cartão de crédito',
    prepaid_card: 'Cartão pré-pago',
    bank_slip: 'Boleto',
    check: 'Cheque',
    automatic_debit: 'Débito automático',
    other: 'Outro',
    unknown: 'Não identificado',
  },
  EN: {
    cash: 'Cash',
    pix: 'Pix',
    bank_transfer: 'Bank transfer',
    bank_deposit: 'Bank deposit',
    debit_card: 'Debit card',
    credit_card: 'Credit card',
    prepaid_card: 'Prepaid card',
    bank_slip: 'Bank slip',
    check: 'Check',
    automatic_debit: 'Automatic debit',
    other: 'Other',
    unknown: 'Not identified',
  },
  ES: {
    cash: 'Efectivo',
    pix: 'Pix',
    bank_transfer: 'Transferencia bancaria',
    bank_deposit: 'Depósito bancario',
    debit_card: 'Tarjeta de débito',
    credit_card: 'Tarjeta de crédito',
    prepaid_card: 'Tarjeta prepaga',
    bank_slip: 'Boleto',
    check: 'Cheque',
    automatic_debit: 'Débito automático',
    other: 'Otro',
    unknown: 'No identificado',
  },
} as const;

export function DocumentTransactionAnalysisCard({
  evidence,
  canCreateDraft,
  onChanged,
  previewAction,
}: Props) {
  const navigate = useNavigate();
  const { accessState } = useAuth();
  const { activeFinanceEntityId } = useFinanceEntity();
  const { language } = useLanguage();
  const copy = DOCUMENT_ANALYSIS_COPY[language];
  const guidance = REVIEW_GUIDANCE[language];
  const analysisEnvelope = evidence.transactionAnalysis;
  const analysis = analysisEnvelope?.analysis || null;
  const organizationId = accessState.organizationId || '';
  const canManageIntelligence = hasEffectiveCapability(accessState, 'finance.manage');
  const rememberedDirection = analysisEnvelope?.governance?.correctionHints.find((hint) => hint.fieldKey === 'transaction_kind')?.correctedValue;
  const originalDirection = analysis?.transactionKind.value === 'income' || analysis?.transactionKind.value === 'expense'
    ? analysis.transactionKind.value
    : '';

  const [analyzing, setAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState(false);
  const [creating, setCreating] = useState(false);
  const [draftError, setDraftError] = useState(false);
  const [ackTax, setAckTax] = useState(false);
  const [direction, setDirection] = useState<'income' | 'expense' | ''>('');
  const [amountRaw, setAmountRaw] = useState('');
  const [occurredAt, setOccurredAt] = useState('');
  const [counterparty, setCounterparty] = useState('');
  const [description, setDescription] = useState('');
  const [pixCode, setPixCode] = useState('');
  const [rememberDirectionCorrection, setRememberDirectionCorrection] = useState(false);
  const draftAttemptRef = useRef<{ fingerprint: string; key: string } | null>(null);

  useEffect(() => {
    setPixCode('');
    if (!analysis) {
      setDirection('');
      setAmountRaw('');
      setOccurredAt('');
      setCounterparty('');
      setDescription('');
      setAckTax(false);
      draftAttemptRef.current = null;
      return;
    }
    setDirection(
      rememberedDirection === 'income' || rememberedDirection === 'expense'
        ? rememberedDirection
        : analysis.transactionKind.value === 'income' || analysis.transactionKind.value === 'expense'
          ? analysis.transactionKind.value
          : '',
    );
    setAmountRaw(
      analysis.totalAmountCents.value !== null
        ? String(analysis.totalAmountCents.value)
        : '',
    );
    setOccurredAt(analysis.occurredAt.value || '');
    setCounterparty(analysis.counterpartyName.value || '');
    setDescription(analysis.description.value || '');
    if (analysis.paymentMethod.value === 'pix') {
      setPixCode(extractPixEndToEndId(analysis.documentNumber.value) ?? '');
    }
    setAckTax(false);
    setRememberDirectionCorrection(false);
    setDraftError(false);
    draftAttemptRef.current = null;
  }, [analysisEnvelope?.generatedAt, evidence.evidenceId, evidence.version]);

  const analyze = async () => {
    if (!organizationId || !activeFinanceEntityId || analyzing || !canCreateDraft) return;
    setAnalyzing(true);
    setAnalysisError(false);
    try {
      await universalEvidenceInboxService.analyzeTransaction(
        organizationId,
        activeFinanceEntityId,
        {
          evidenceId: evidence.evidenceId,
          expectedVersion: evidence.version,
          locale: language,
          idempotencyKey: generateLedgerId('idem'),
          requestId: generateLedgerId('req'),
        },
      );
      await onChanged();
    } catch {
      setAnalysisError(true);
    } finally {
      setAnalyzing(false);
    }
  };

  const amountCents = useMemo(() => {
    const digits = amountRaw.replace(/\D/gu, '');
    const value = Number.parseInt(digits || '0', 10);
    return Number.isSafeInteger(value) ? value : 0;
  }, [amountRaw]);

  const taxNeedsAcknowledgement = Boolean(
    analysis &&
    analysis.entityTaxIdCheck !== 'match' &&
    analysis.entityTaxIdCheck !== 'mismatch',
  );
  const hardBlocked = Boolean(
    analysis &&
    (
      analysis.entityTaxIdCheck === 'mismatch' ||
      analysis.documentMultiplicity.value === 'multiple' ||
      analysis.analysisStatus === 'not_settled' ||
      analysis.analysisStatus === 'unsupported_currency' ||
      analysis.analysisStatus === 'unsupported_transaction_kind'
    ),
  );
  const pixId = analysis?.paymentMethod.value === 'pix' ? pixCode.trim() : '';
  const pixCodeInvalid = Boolean(pixId && extractPixEndToEndId(pixId) !== pixId);
  const ready = Boolean(
    analysis &&
    !hardBlocked &&
    !pixCodeInvalid &&
    direction &&
    amountCents > 0 &&
    occurredAt &&
    analysis.currency.value === 'BRL' &&
    analysis.settlementState.value === 'paid' &&
    (!taxNeedsAcknowledgement || ackTax),
  );

  const createDraft = async () => {
    if (
      !analysis ||
      !ready ||
      !organizationId ||
      !activeFinanceEntityId ||
      !canCreateDraft ||
      creating
    ) return;

    const categoryId =
      analysis.categoryId.value &&
      analysis.transactionKind.value === direction
        ? analysis.categoryId.value
        : null;
    const paymentMethod =
      analysis.paymentMethod.value && analysis.paymentMethod.value !== 'unknown'
        ? analysis.paymentMethod.value
        : undefined;

    const payload = {
      direction,
      amountCents,
      occurredAt,
      paymentMethod,
      description: pixId && extractPixEndToEndId(description) !== pixId
        ? `Pix ${pixId} ${description.replace(/\bE[0-9]{20}[A-Za-z0-9]{11}\b/g, '').trim()}`.trim().slice(0, 180)
        : description.trim() || undefined,
      counterparty: counterparty.trim() || undefined,
      allocations: categoryId
        ? [{ categoryId, amountCents, fundId: '', costCenterId: '' }]
        : [],
      evidenceIds: [evidence.evidenceId],
      sourceContext: 'document_intelligence',
    };

    const fingerprint = JSON.stringify(payload);
    if (!draftAttemptRef.current || draftAttemptRef.current.fingerprint !== fingerprint) {
      draftAttemptRef.current = {
        fingerprint,
        key: generateLedgerId('idem'),
      };
    }

    setCreating(true);
    setDraftError(false);
    try {
      const result = await transactionsService.createDraft(
        organizationId,
        activeFinanceEntityId,
        payload,
        draftAttemptRef.current.key,
        generateLedgerId('req'),
      );
      draftAttemptRef.current = null;
      navigate(APP_ROUTES.transactionEdit.replace(':transactionId', result.transactionId));
    } catch {
      setDraftError(true);
    } finally {
      setCreating(false);
    }
  };

  if (
    evidence.processingState !== 'accepted' ||
    evidence.duplicate ||
    !canCreateDraft
  ) return null;

  if (!analysis) {
    return (
      <Surface variant="elevated" radius="xl" className="p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-accent-primary/10 text-accent-primary">
            <Sparkles className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-semibold text-text-primary">{copy.title}</h2>
            <p className="mt-1 text-sm leading-relaxed text-text-muted">{copy.subtitle}</p>
          </div>
        </div>
        {analysisError ? (
          <div className="mt-4 rounded-xl border border-semantic-warning/25 bg-semantic-warning/10 p-4">
            <p className="font-medium text-text-primary">{copy.unavailableTitle}</p>
            <p className="mt-1 text-sm leading-relaxed text-text-muted">{copy.unavailableBody}</p>
          </div>
        ) : null}
        <Button className="mt-5" size="lg" fullWidth disabled={analyzing} onClick={() => void analyze()}>
          <FileSearch className="h-5 w-5" aria-hidden="true" />
          {analyzing ? copy.analyzing : analysisError ? copy.retry : copy.analyze}
        </Button>
        <p className="mt-3 text-xs leading-relaxed text-text-muted">{copy.sourceNote}</p>
      </Surface>
    );
  }

  const taxPresentation =
    analysis.entityTaxIdCheck === 'match'
      ? { text: copy.taxMatch, tone: 'border-semantic-success/25 bg-semantic-success/10 text-semantic-success', icon: BadgeCheck }
      : analysis.entityTaxIdCheck === 'mismatch'
        ? { text: copy.taxMismatch, tone: 'border-semantic-danger/25 bg-semantic-danger/10 text-semantic-danger', icon: AlertTriangle }
        : analysis.entityTaxIdCheck === 'absent'
          ? { text: copy.taxAbsent, tone: 'border-border-subtle bg-surface-secondary text-text-secondary', icon: ShieldCheck }
          : analysis.entityTaxIdCheck === 'entity_tax_id_not_configured'
            ? { text: copy.taxNotConfigured, tone: 'border-semantic-warning/25 bg-semantic-warning/10 text-semantic-warning', icon: AlertTriangle }
            : { text: copy.taxUncertain, tone: 'border-semantic-warning/25 bg-semantic-warning/10 text-semantic-warning', icon: AlertTriangle };
  const TaxIcon = taxPresentation.icon;
  const paymentLabel = analysis.paymentMethod.value
    ? PAYMENT_LABELS[language][analysis.paymentMethod.value]
    : copy.paymentPending;

  return (
    <Surface variant="elevated" radius="xl" className="overflow-hidden p-0">
      <div className="border-b border-border-subtle p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-accent-primary/10 text-accent-primary">
            <Sparkles className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-semibold text-text-primary">{copy.title}</h2>
            <p className="mt-1 text-sm leading-relaxed text-text-muted">{copy.subtitle}</p>
          </div>
        </div>

        <div className={`mt-5 flex items-start gap-3 rounded-xl border p-4 ${taxPresentation.tone}`}>
          <TaxIcon className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <div>
            <p className="text-sm font-semibold">{taxPresentation.text}</p>
            {analysis.entityTaxIdCheck === 'mismatch' ? (
              <p className="mt-1 text-xs leading-relaxed opacity-90">{copy.taxMismatchBody}</p>
            ) : null}
          </div>
        </div>

        {analysis.documentMultiplicity.value === 'multiple' ? (
          <WarningBlock title={copy.multipleDocs} body={copy.multipleDocsBody} />
        ) : null}
        {analysis.analysisStatus === 'not_settled' ? (
          <WarningBlock title={copy.unpaidTitle} body={copy.unpaidBody} />
        ) : null}
        {analysis.analysisStatus === 'unsupported_currency' ? (
          <WarningBlock title={copy.currencyTitle} body={copy.currencyBody} />
        ) : null}
        {analysis.analysisStatus === 'unsupported_transaction_kind' ? (
          <WarningBlock title={copy.unsupportedKindTitle} body={copy.unsupportedKindBody} />
        ) : null}
      </div>

      <div className="p-5 sm:p-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="text-xs font-semibold uppercase tracking-[0.08em] text-text-muted">{copy.suggestion}</span>
            <select
              value={direction}
              onChange={(event) => {
                setDirection(event.target.value as 'income' | 'expense' | '');
                draftAttemptRef.current = null;
              }}
              className="mt-2 min-h-12 w-full rounded-xl border border-border-subtle bg-surface-base px-3 text-sm text-text-primary outline-none focus:border-accent-primary"
            >
              <option value="">{copy.unknown}</option>
              <option value="expense">{copy.expense}</option>
              <option value="income">{copy.income}</option>
            </select>
          </label>

          {rememberedDirection === 'income' || rememberedDirection === 'expense' ? (
            <p className="sm:col-span-2 rounded-xl border border-accent-primary/20 bg-accent-primary/5 p-3 text-sm text-text-secondary">
              {language === 'PT' ? 'Aplicamos uma correção que você pediu para lembrar. Revise antes de continuar.' : language === 'ES' ? 'Aplicamos una corrección que pediste recordar. Revísala antes de continuar.' : 'A correction you asked us to remember was applied. Review it before continuing.'}
            </p>
          ) : null}

          <label className="block">
            <span className="text-xs font-semibold uppercase tracking-[0.08em] text-text-muted">{copy.amount}</span>
            <div className="relative mt-2">
              <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm text-text-muted">R$</span>
              <input
                inputMode="numeric"
                aria-describedby={analysis.totalAmountCents.state !== 'recognized' ? `review-amount-${evidence.evidenceId}` : undefined}
                value={formatTransactionInputAmount(amountRaw || '0', language)}
                onChange={(event) => {
                  setAmountRaw(event.target.value.replace(/\D/gu, ''));
                  draftAttemptRef.current = null;
                }}
                className="min-h-12 w-full rounded-xl border border-border-subtle bg-surface-base pl-10 pr-3 text-base font-semibold tabular-nums text-text-primary outline-none focus:border-accent-primary"
              />
            </div>
            {analysis.totalAmountCents.state !== 'recognized' ? (
              <span id={`review-amount-${evidence.evidenceId}`} className="mt-2 block text-sm font-medium text-semantic-warning">{guidance.checkAmount}</span>
            ) : null}
          </label>

          <label className="block">
            <span className="text-xs font-semibold uppercase tracking-[0.08em] text-text-muted">{copy.date}</span>
            <input
              type="date"
              value={occurredAt}
              onChange={(event) => {
                setOccurredAt(event.target.value);
                draftAttemptRef.current = null;
              }}
              className="mt-2 min-h-12 w-full rounded-xl border border-border-subtle bg-surface-base px-3 text-sm text-text-primary outline-none focus:border-accent-primary"
            />
          </label>

          <label className="block">
            <span className="text-xs font-semibold uppercase tracking-[0.08em] text-text-muted">{copy.counterparty}</span>
            <input
              value={counterparty}
              maxLength={160}
              onChange={(event) => {
                setCounterparty(event.target.value);
                draftAttemptRef.current = null;
              }}
              className="mt-2 min-h-12 w-full rounded-xl border border-border-subtle bg-surface-base px-3 text-sm text-text-primary outline-none focus:border-accent-primary"
              placeholder={copy.noValue}
            />
          </label>
        </div>

        {previewAction ? (
          <div className="mt-4">
            {previewAction.href ? (
              <a className="inline-flex min-h-12 items-center text-sm font-semibold text-accent-primary underline underline-offset-4" href={previewAction.href}>{previewAction.label}</a>
            ) : (
              <Button variant="secondary" disabled={previewAction.loading} onClick={previewAction.open}>{previewAction.label}</Button>
            )}
          </div>
        ) : null}
        {analysis.paymentMethod.value === 'pix' ? (
          <label className="mt-4 block text-sm font-medium text-text-primary">
            {guidance.pixId}
            <input value={pixCode} onChange={(event) => setPixCode(event.target.value)} maxLength={32}
              autoCapitalize="none" spellCheck={false} aria-invalid={pixCodeInvalid}
              aria-describedby={`review-pix-${evidence.evidenceId}`}
              className="mt-2 min-h-12 w-full rounded-xl border border-border-subtle bg-surface-base px-3 text-base text-text-primary outline-none focus:border-accent-primary" />
            <span id={`review-pix-${evidence.evidenceId}`} className={`mt-2 block text-sm ${pixCodeInvalid ? 'text-semantic-danger' : 'text-text-muted'}`}>
              {pixCodeInvalid ? guidance.pixInvalid : guidance.pixHint}
            </span>
          </label>
        ) : null}
        <label className="mt-4 block">
          <span className="text-xs font-semibold uppercase tracking-[0.08em] text-text-muted">{copy.description}</span>
          <input
            value={description}
            maxLength={180}
            onChange={(event) => {
              setDescription(event.target.value);
              draftAttemptRef.current = null;
            }}
            className="mt-2 min-h-12 w-full rounded-xl border border-border-subtle bg-surface-base px-3 text-sm text-text-primary outline-none focus:border-accent-primary"
            placeholder={copy.noValue}
          />
        </label>

        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          <InfoRow label={copy.category} value={analysis.suggestedCategoryName || copy.categoryPending} />
          <InfoRow label={copy.paymentMethod} value={paymentLabel} />
          <InfoRow
            label={copy.settlement}
            value={
              analysis.settlementState.value === 'paid'
                ? copy.settledPaid
                : analysis.settlementState.value === 'unpaid'
                  ? copy.settledUnpaid
                  : copy.settledUnknown
            }
          />
          <InfoRow label={copy.currency} value={analysis.currency.value || copy.noValue} />
          {analysis.documentNumber.value ? <InfoRow label={copy.documentNumber} value={analysis.documentNumber.value} /> : null}
          {analysis.dueDate.value ? <InfoRow label={copy.dueDate} value={analysis.dueDate.value} /> : null}
          {analysis.issuerTaxId.value ? <InfoRow label={copy.issuerTaxId} value={formatCnpj(analysis.issuerTaxId.value)} /> : null}
          {analysis.recipientTaxId.value ? <InfoRow label={copy.recipientTaxId} value={formatCnpj(analysis.recipientTaxId.value)} /> : null}
          {analysis.payerTaxId.value ? <InfoRow label={copy.payerTaxId} value={formatCnpj(analysis.payerTaxId.value)} /> : null}
          {analysis.payeeTaxId.value ? <InfoRow label={copy.payeeTaxId} value={formatCnpj(analysis.payeeTaxId.value)} /> : null}
        </div>

        {canManageIntelligence && originalDirection && direction && originalDirection !== direction ? (
          <label className="mt-5 flex min-h-12 items-start gap-3 rounded-xl border border-border-subtle bg-surface-secondary/50 p-4 text-sm text-text-secondary">
            <input
              type="checkbox"
              checked={rememberDirectionCorrection}
              onChange={(event) => setRememberDirectionCorrection(event.target.checked)}
              className="mt-0.5 h-5 w-5 shrink-0"
            />
            <span>{language === 'PT' ? 'Lembrar esta correção para documentos desse tipo. Você pode editar ou remover depois.' : language === 'ES' ? 'Recordar esta corrección para documentos de este tipo. Puedes editarla o eliminarla después.' : 'Remember this correction for documents of this type. You can edit or remove it later.'}</span>
          </label>
        ) : null}

        {taxNeedsAcknowledgement ? (
          <label className="mt-5 flex min-h-12 items-start gap-3 rounded-xl border border-border-subtle bg-surface-secondary/50 p-4 text-sm text-text-secondary">
            <input
              type="checkbox"
              checked={ackTax}
              onChange={(event) => setAckTax(event.target.checked)}
              className="mt-0.5 h-5 w-5 shrink-0"
            />
            <span>{copy.acknowledgeTax}</span>
          </label>
        ) : null}

        {!direction || amountCents <= 0 || !occurredAt ? (
          <p className="mt-4 text-sm font-medium text-semantic-warning">{copy.required}</p>
        ) : null}

        {draftError ? (
          <p className="mt-4 text-sm font-medium text-semantic-danger" role="alert">{copy.draftError}</p>
        ) : null}

        <div className="mt-5 rounded-xl border border-accent-primary/15 bg-accent-primary/5 p-4">
          <p className="text-sm leading-relaxed text-text-secondary">{guidance.accountNext}</p>
          <p className="mt-1 text-xs leading-relaxed text-text-muted">{copy.draftBody}</p>
          <Button
            className="mt-3"
            size="lg"
            fullWidth
            disabled={!ready || creating}
            onClick={() => void createDraft()}
          >
            {creating ? copy.creatingDraft : copy.createDraft}
            {!creating ? <ArrowRight className="h-4 w-4" aria-hidden="true" /> : null}
          </Button>
        </div>

        <p className="mt-4 text-xs leading-relaxed text-text-muted">{copy.sourceNote}</p>
      </div>
    </Surface>
  );
}

function WarningBlock({ title, body }: { title: string; body: string }) {
  return (
    <div className="mt-3 flex items-start gap-3 rounded-xl border border-semantic-danger/25 bg-semantic-danger/10 p-4 text-semantic-danger">
      <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
      <div>
        <p className="text-sm font-semibold">{title}</p>
        <p className="mt-1 text-xs leading-relaxed">{body}</p>
      </div>
    </div>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-border-subtle bg-surface-secondary/50 p-4">
      <p className="text-xs font-semibold uppercase tracking-[0.08em] text-text-muted">{label}</p>
      <p className="mt-1 text-sm font-medium text-text-primary">{value}</p>
    </div>
  );
}
