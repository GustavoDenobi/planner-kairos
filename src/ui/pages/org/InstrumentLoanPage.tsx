import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import type { InstrumentPhotoWithUrl } from '@/application/instruments';
import type { InstrumentCondition, InstrumentLoanWithInstrument } from '@/domain/instruments';
import { canEditLoanPhotos, isLoanOverdue } from '@/domain/instruments';
import { useEnsemble, useInstruments } from '@/ui/app/AppServicesContext';
import { useAuth } from '@/ui/app/auth/AuthProvider';
import { useOrg } from '@/ui/app/OrgProvider';
import { LoanFlowHelp } from '@/ui/features/instruments/InstrumentHelp';
import { useLoadingBar } from '@kairos/ui/useLoadingBar';
import { BackButton } from '@kairos/ui/BackButton';
import { ConfirmModal } from '@kairos/ui/ConfirmModal';
import { FieldHelp } from '@kairos/ui/FieldHelp';
import { MarkdownContent } from '@kairos/ui/MarkdownContent';
import { Modal } from '@kairos/ui/Modal';
import { IconDownload } from '@kairos/ui/icons';
import { InstrumentPhotoGallery } from '@/ui/features/instruments/InstrumentPhotoGallery';
import { LoanStatusBadge } from '@/ui/features/instruments/InstrumentBadges';
import { instrumentPath } from '@/ui/features/instruments/instrument-routes';
import {
  INSTRUMENT_CONDITION_OPTIONS,
  conditionLabel,
  formatDateTime,
  formatLocalDate,
  instrumentDescription,
  instrumentErrorMessage,
} from '@/ui/features/instruments/instrument-labels';
import { buildLoanPdf, loanPdfFilename } from '@/ui/features/instruments/loan-pdf-export';
import { useOrgToday } from '@/ui/features/instruments/useOrgToday';
import { downloadBlob } from '@kairos/ui/download-url';
import { useIsOrgAdmin } from '@/ui/hooks/useIsOrgAdmin';
import {
  pageContentClass,
  scrollContentEndPaddingClass,
} from '@kairos/ui/ListPageLayout';

const inputClass =
  'w-full rounded-lg border border-border bg-bg px-3 py-2 text-text outline-none focus:border-primary';
const primaryButton =
  'rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50';
const secondaryButton =
  'rounded-lg border border-border bg-surface px-4 py-2 text-sm font-medium text-text hover:bg-bg disabled:opacity-50';

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 sm:flex-row sm:gap-3">
      <dt className="shrink-0 text-muted sm:w-44">{label}</dt>
      <dd className="min-w-0 break-words text-text">{children}</dd>
    </div>
  );
}

export function InstrumentLoanPage() {
  const { orgSlug, loanId } = useParams();
  const { organizations } = useOrg();
  const { userId } = useAuth();
  const org = organizations.find((o) => o.slug === orgSlug);
  const isAdmin = useIsOrgAdmin(org);
  const today = useOrgToday(org?.timeZone);
  const instruments = useInstruments();
  const ensemble = useEnsemble();

  const [loan, setLoan] = useState<InstrumentLoanWithInstrument | null>(null);
  const [myMusicianId, setMyMusicianId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  const [agreed, setAgreed] = useState(false);
  const [inPersonOpen, setInPersonOpen] = useState(false);
  const [signerName, setSignerName] = useState('');
  const [returnOpen, setReturnOpen] = useState(false);
  const [returnCondition, setReturnCondition] = useState<InstrumentCondition>('good');
  const [returnNotes, setReturnNotes] = useState('');
  const [sendToMaintenance, setSendToMaintenance] = useState(false);
  const [dueOpen, setDueOpen] = useState(false);
  const [dueOn, setDueOn] = useState('');
  const [cancelOpen, setCancelOpen] = useState(false);
  const [checkoutPhotos, setCheckoutPhotos] = useState<InstrumentPhotoWithUrl[]>([]);
  const [returnPhotos, setReturnPhotos] = useState<InstrumentPhotoWithUrl[]>([]);
  const [isExporting, setIsExporting] = useState(false);
  useLoadingBar('instrument-loan', isLoading);

  const load = useCallback(async () => {
    if (!org || !loanId) {
      return;
    }
    const result = await instruments.getLoan(org.id, loanId);
    setIsLoading(false);
    if (result.ok) {
      setLoan(result.value);
      setLoadError(null);
    } else {
      setLoadError(
        result.error === 'not_found'
          ? 'Empréstimo não encontrado, ou você não tem acesso a ele.'
          : instrumentErrorMessage(result.error),
      );
    }
  }, [instruments, org, loanId]);

  useEffect(() => {
    setIsLoading(true);
    void load();
  }, [load]);

  useEffect(() => {
    if (!org || !userId) {
      return;
    }
    void ensemble.getMyMusician(org.id, userId).then((result) => {
      setMyMusicianId(result.ok ? result.value.id : null);
    });
  }, [ensemble, org, userId]);

  if (!org || !orgSlug) {
    return null;
  }

  const isRecipient = Boolean(loan?.musicianId) && loan?.musicianId === myMusicianId;
  const backTo = isAdmin && loan ? instrumentPath(orgSlug, loan.instrumentId) : `/${orgSlug}/instrumentos`;

  async function run(action: () => Promise<{ ok: boolean; error?: unknown }>, onDone?: () => void) {
    setActionError(null);
    setIsBusy(true);
    const result = await action();
    setIsBusy(false);
    if (!result.ok) {
      setActionError(instrumentErrorMessage(result.error as Parameters<typeof instrumentErrorMessage>[0]));
      return;
    }
    onDone?.();
    await load();
  }

  async function exportPdf() {
    if (!loan || !org) {
      return;
    }
    setActionError(null);
    setIsExporting(true);
    try {
      const bytes = await buildLoanPdf({
        organizationName: org.name,
        loan,
        checkoutPhotos,
        returnPhotos,
      });
      await downloadBlob(new Blob([bytes], { type: 'application/pdf' }), loanPdfFilename(loan));
    } catch (error) {
      console.error('loan pdf export failed:', error);
      setActionError('Não foi possível gerar o PDF. Tente de novo.');
    } finally {
      setIsExporting(false);
    }
  }

  function openReturn() {
    if (!loan) {
      return;
    }
    setReturnCondition(loan.checkoutCondition);
    setReturnNotes('');
    setSendToMaintenance(false);
    setActionError(null);
    setReturnOpen(true);
  }

  return (
    <div className={`flex min-h-0 flex-1 flex-col ${pageContentClass}`}>
      <div className="flex shrink-0 items-center gap-2">
        <BackButton fallbackTo={backTo} />
        <h1 className="min-w-0 truncate text-2xl font-semibold text-text">Empréstimo</h1>
        {loan && <LoanStatusBadge status={loan.status} overdue={isLoanOverdue(loan, today)} />}
        {loan && (
          <button
            type="button"
            disabled={isExporting}
            onClick={() => void exportPdf()}
            className={`ml-auto flex shrink-0 items-center gap-1.5 ${secondaryButton}`}
          >
            <IconDownload className="h-4 w-4" />
            {isExporting ? 'Gerando…' : 'Exportar PDF'}
          </button>
        )}
      </div>

      <div
        className={`mt-6 min-h-0 flex-1 overflow-y-auto overscroll-contain ${scrollContentEndPaddingClass}`}
      >
        {isLoading && !loan ? (
          <p className="text-sm text-muted">Carregando…</p>
        ) : loadError || !loan ? (
          <div className="rounded-xl border border-border bg-surface p-4 text-sm text-muted">
            {loadError}
          </div>
        ) : (
          <div className="flex flex-col gap-6">
            {actionError && !inPersonOpen && !returnOpen && !dueOpen && (
              <p className="text-sm text-red-600">{actionError}</p>
            )}

            {isAdmin && (loan.status === 'pending_acceptance' || loan.status === 'active') && (
              <section className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-4">
                <h2 className="flex items-center gap-1.5 text-sm font-semibold text-text">
                  {loan.status === 'pending_acceptance' ? 'Aguardando aceite' : 'Em andamento'}
                  <LoanFlowHelp />
                </h2>
                <p className="text-sm text-muted">
                  {loan.status === 'pending_acceptance'
                    ? loan.musicianId
                      ? 'O músico aceita o termo pelo app, em Instrumentos. Se ele assinou em papel, registre o aceite presencial.'
                      : 'Registre o aceite presencial quando o termo for assinado.'
                    : 'Quando o instrumento voltar, confira o estado e registre a devolução.'}
                </p>
                <div className="flex flex-wrap gap-2">
                  {loan.status === 'pending_acceptance' ? (
                    <>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => {
                          setSignerName(loan.musicianName);
                          setActionError(null);
                          setInPersonOpen(true);
                        }}
                        className={primaryButton}
                      >
                        Registrar aceite presencial
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => setCancelOpen(true)}
                        className={secondaryButton}
                      >
                        Cancelar empréstimo
                      </button>
                    </>
                  ) : (
                    <button type="button" disabled={isBusy} onClick={openReturn} className={primaryButton}>
                      Registrar devolução
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => {
                      setDueOn(loan.dueOn ?? '');
                      setActionError(null);
                      setDueOpen(true);
                    }}
                    className={secondaryButton}
                  >
                    Alterar prazo
                  </button>
                </div>
              </section>
            )}

            <section className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-4">
              <h2 className="text-sm font-semibold text-text">Resumo</h2>
              <dl className="flex flex-col gap-2 text-sm">
                <Row label="Instrumento">
                  {isAdmin ? (
                    <Link to={instrumentPath(orgSlug, loan.instrumentId)} className="text-primary hover:underline">
                      {instrumentDescription(loan.instrument)}
                    </Link>
                  ) : (
                    instrumentDescription(loan.instrument)
                  )}
                </Row>
                <Row label="Músico">
                  {isAdmin && loan.musicianId ? (
                    <Link
                      to={`/${orgSlug}/musicos/${loan.musicianId}?aba=instrumentos`}
                      className="text-primary hover:underline"
                    >
                      {loan.musicianName}
                    </Link>
                  ) : (
                    loan.musicianName
                  )}
                </Row>
                <Row label="Estado na entrega">{conditionLabel(loan.checkoutCondition)}</Row>
                {loan.checkoutNotes && (
                  <Row label="Observações da entrega">
                    <span className="whitespace-pre-line">{loan.checkoutNotes}</span>
                  </Row>
                )}
                <Row label="Devolução prevista">
                  {loan.dueOn ? formatLocalDate(loan.dueOn) : 'Quando a organização solicitar'}
                </Row>
                {loan.activatedAt && <Row label="Entregue em">{formatDateTime(loan.activatedAt)}</Row>}
                {loan.returnedAt && (
                  <>
                    <Row label="Devolvido em">{formatDateTime(loan.returnedAt)}</Row>
                    <Row label="Estado na devolução">
                      {loan.returnCondition ? conditionLabel(loan.returnCondition) : '—'}
                    </Row>
                    {loan.returnNotes && (
                      <Row label="Observações da devolução">
                        <span className="whitespace-pre-line">{loan.returnNotes}</span>
                      </Row>
                    )}
                  </>
                )}
                {loan.cancelledAt && <Row label="Cancelado em">{formatDateTime(loan.cancelledAt)}</Row>}
              </dl>
            </section>

            <InstrumentPhotoGallery
              organizationId={org.id}
              instrumentId={loan.instrumentId}
              loanId={loan.id}
              stage="checkout"
              title="Fotos da entrega"
              help="Estado do instrumento ao sair. Podem ser adicionadas até o aceite; depois disso fazem parte do que o músico aceitou e ficam travadas."
              canEdit={isAdmin && canEditLoanPhotos('checkout', loan.status)}
              emptyText={
                isAdmin && loan.status === 'pending_acceptance'
                  ? 'Fotografe o instrumento antes do aceite: arranhões, cordas, estojo e acessórios.'
                  : 'Nenhuma foto registrada na entrega.'
              }
              onChange={setCheckoutPhotos}
            />

            {(loan.status === 'returned' || (isAdmin && loan.status === 'active')) && (
              <InstrumentPhotoGallery
                organizationId={org.id}
                instrumentId={loan.instrumentId}
                loanId={loan.id}
                stage="return"
                title="Fotos da devolução"
                help="Estado do instrumento ao voltar. Compare com as fotos da entrega."
                canEdit={isAdmin && canEditLoanPhotos('return', loan.status)}
                emptyText={
                  isAdmin
                    ? 'Ao receber o instrumento, fotografe o estado em que ele voltou.'
                    : 'Nenhuma foto registrada na devolução.'
                }
                onChange={setReturnPhotos}
              />
            )}

            <section className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-4">
              <h2 className="text-base font-semibold text-text">{loan.termTitle}</h2>
              <MarkdownContent markdown={loan.termMarkdown} className="text-text" />

              {loan.acceptance ? (
                <div className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
                  <p className="font-medium">
                    {loan.acceptance.method === 'digital' ? 'Aceito pelo app' : 'Assinado presencialmente'}{' '}
                    por {loan.acceptance.signerName} em {formatDateTime(loan.acceptance.acceptedAt)}.
                  </p>
                  <p className="mt-0.5 flex items-center gap-1.5 text-xs">
                    Código do termo: {loan.acceptance.termHash.slice(0, 12)}
                    <FieldHelp label="Código do termo">
                      Resumo criptográfico do texto aceito. Se o texto acima mudasse, o código
                      também mudaria: serve para provar que foi este o texto aceito.
                    </FieldHelp>
                  </p>
                </div>
              ) : loan.status === 'pending_acceptance' && isRecipient ? (
                <div className="flex flex-col gap-3 border-t border-border pt-3">
                  <label className="flex items-start gap-2 text-sm text-text">
                    <input
                      type="checkbox"
                      checked={agreed}
                      onChange={(e) => setAgreed(e.target.checked)}
                      className="mt-0.5"
                    />
                    Li o termo e aceito as condições do empréstimo.
                  </label>
                  <button
                    type="button"
                    disabled={!agreed || isBusy}
                    onClick={() => void run(() => instruments.acceptLoan(loan.id))}
                    className={`w-fit ${primaryButton}`}
                  >
                    {isBusy ? 'Registrando…' : 'Aceitar termo'}
                  </button>
                </div>
              ) : loan.status === 'pending_acceptance' ? (
                <p className="rounded-lg bg-bg px-3 py-2 text-sm text-muted">Termo ainda não aceito.</p>
              ) : null}
            </section>
          </div>
        )}
      </div>

      <Modal open={inPersonOpen} onClose={() => !isBusy && setInPersonOpen(false)} title="Aceite presencial">
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            void run(
              () => instruments.registerInPersonAcceptance(loan!.id, signerName),
              () => setInPersonOpen(false),
            );
          }}
        >
          <p className="text-sm text-muted">
            Use quando o termo foi assinado em papel. Guarde a via assinada.
          </p>
          <label className="flex flex-col gap-1 text-sm">
            <span className="flex items-center gap-1.5 font-medium text-text">
              Quem assinou
              <FieldHelp label="Quem assinou">
                Nome de quem assinou o termo. Para menores de idade, o nome do responsável legal.
              </FieldHelp>
            </span>
            <input
              type="text"
              required
              value={signerName}
              onChange={(e) => setSignerName(e.target.value)}
              className={inputClass}
            />
          </label>
          {actionError && <p className="text-sm text-red-600">{actionError}</p>}
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={isBusy} className={primaryButton}>
              {isBusy ? 'Registrando…' : 'Registrar aceite'}
            </button>
            <button type="button" disabled={isBusy} onClick={() => setInPersonOpen(false)} className={secondaryButton}>
              Cancelar
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={returnOpen} onClose={() => !isBusy && setReturnOpen(false)} title="Registrar devolução">
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            void run(
              () =>
                instruments.returnLoan({
                  loanId: loan!.id,
                  returnCondition,
                  returnNotes,
                  sendToMaintenance,
                }),
              () => setReturnOpen(false),
            );
          }}
        >
          {loan && (
            <p className="rounded-lg bg-bg px-3 py-2 text-sm text-text">
              Saiu em estado <strong>{conditionLabel(loan.checkoutCondition)}</strong>
              {loan.checkoutNotes ? `. ${loan.checkoutNotes}` : '.'}
            </p>
          )}
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium text-text">Estado na devolução</span>
            <select
              value={returnCondition}
              onChange={(e) => {
                const value = e.target.value as InstrumentCondition;
                setReturnCondition(value);
                if (value === 'needs_repair') {
                  setSendToMaintenance(true);
                }
              }}
              className={inputClass}
            >
              {INSTRUMENT_CONDITION_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium text-text">Observações da devolução</span>
            <textarea
              rows={3}
              value={returnNotes}
              onChange={(e) => setReturnNotes(e.target.value)}
              placeholder="Faltou o breu. Corda lá trocada."
              className={inputClass}
            />
          </label>
          <label className="flex items-center gap-2 text-sm text-text">
            <input
              type="checkbox"
              checked={sendToMaintenance}
              onChange={(e) => setSendToMaintenance(e.target.checked)}
            />
            Enviar para manutenção
          </label>
          {actionError && <p className="text-sm text-red-600">{actionError}</p>}
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={isBusy} className={primaryButton}>
              {isBusy ? 'Registrando…' : 'Registrar devolução'}
            </button>
            <button type="button" disabled={isBusy} onClick={() => setReturnOpen(false)} className={secondaryButton}>
              Cancelar
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={dueOpen} onClose={() => !isBusy && setDueOpen(false)} title="Alterar prazo">
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            void run(
              () => instruments.setLoanDueOn(loan!.id, dueOn || null),
              () => setDueOpen(false),
            );
          }}
        >
          <label className="flex flex-col gap-1 text-sm">
            <span className="flex items-center gap-1.5 font-medium text-text">
              Devolução prevista
              <FieldHelp label="Devolução prevista">
                Deixe em branco para &quot;quando a organização solicitar&quot;. O texto do termo já
                aceito não muda.
              </FieldHelp>
            </span>
            <input type="date" value={dueOn} onChange={(e) => setDueOn(e.target.value)} className={inputClass} />
          </label>
          {actionError && <p className="text-sm text-red-600">{actionError}</p>}
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={isBusy} className={primaryButton}>
              Salvar
            </button>
            <button type="button" disabled={isBusy} onClick={() => setDueOpen(false)} className={secondaryButton}>
              Cancelar
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        open={cancelOpen}
        title="Cancelar empréstimo"
        message="O instrumento volta a ficar disponível e o termo não poderá mais ser aceito. Deseja continuar?"
        confirmLabel="Cancelar empréstimo"
        cancelLabel="Voltar"
        isConfirming={isBusy}
        onConfirm={() => void run(() => instruments.cancelLoan(loan!.id), () => setCancelOpen(false))}
        onClose={() => !isBusy && setCancelOpen(false)}
      />
    </div>
  );
}
