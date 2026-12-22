import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import type { InstrumentDetail } from '@/application/instruments';
import type { PartWithDivisions } from '@/application/ports/part-repository';
import { instrumentDisplayStatus, isOpenLoan } from '@/domain/instruments';
import { useEnsemble, useInstruments } from '@/ui/app/AppServicesContext';
import { useOrg } from '@/ui/app/OrgProvider';
import { LoanFlowHelp } from '@/ui/features/instruments/InstrumentHelp';
import { useLoadingBar } from '@kairos/ui/useLoadingBar';
import { BackButton } from '@kairos/ui/BackButton';
import { ConfirmModal } from '@kairos/ui/ConfirmModal';
import { IconPencil } from '@kairos/ui/icons';
import { CreateLoanModal } from '@/ui/features/instruments/CreateLoanModal';
import { InstrumentStatusBadge } from '@/ui/features/instruments/InstrumentBadges';
import { InstrumentFormModal } from '@/ui/features/instruments/InstrumentFormModal';
import { InstrumentPhotoGallery } from '@/ui/features/instruments/InstrumentPhotoGallery';
import { LoanCard } from '@/ui/features/instruments/LoanCard';
import { instrumentLoanPath } from '@/ui/features/instruments/instrument-routes';
import {
  conditionLabel,
  formatLocalDate,
  formatMoney,
  instrumentErrorMessage,
} from '@/ui/features/instruments/instrument-labels';
import { useOrgToday } from '@/ui/features/instruments/useOrgToday';
import { useIsOrgAdmin } from '@/ui/hooks/useIsOrgAdmin';
import {
  pageContentClass,
  scrollContentEndPaddingClass,
} from '@kairos/ui/ListPageLayout';

function Field({ label, value }: { label: string; value: string | null }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="mt-0.5 break-words text-sm text-text">{value || '—'}</dd>
    </div>
  );
}

export function InstrumentDetailPage() {
  const { orgSlug, instrumentId } = useParams();
  const { organizations } = useOrg();
  const org = organizations.find((o) => o.slug === orgSlug);
  const isAdmin = useIsOrgAdmin(org);
  const today = useOrgToday(org?.timeZone);
  const instruments = useInstruments();
  const ensemble = useEnsemble();
  const navigate = useNavigate();

  const [detail, setDetail] = useState<InstrumentDetail | null>(null);
  const [parts, setParts] = useState<PartWithDivisions[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [loanOpen, setLoanOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  useLoadingBar('instrument-detail', isLoading);

  const load = useCallback(async () => {
    if (!org || !instrumentId) {
      return;
    }
    const result = await instruments.getInstrumentDetail(org.id, instrumentId);
    setIsLoading(false);
    if (result.ok) {
      setDetail(result.value);
      setError(null);
    } else {
      setError(instrumentErrorMessage(result.error));
    }
  }, [instruments, org, instrumentId]);

  useEffect(() => {
    setIsLoading(true);
    void load();
  }, [load]);

  useEffect(() => {
    if (!org || !isAdmin) {
      return;
    }
    void ensemble.listParts(org.id).then((result) => {
      if (result.ok) {
        setParts(result.value);
      }
    });
  }, [ensemble, org, isAdmin]);

  if (!org || !orgSlug) {
    return null;
  }

  if (!isAdmin) {
    return <div className="text-muted">Acesso restrito a administradores.</div>;
  }

  async function handleDelete() {
    if (!detail) {
      return;
    }
    setIsDeleting(true);
    const result = await instruments.deleteInstrument(org!.id, detail.instrument.id);
    setIsDeleting(false);
    setDeleteOpen(false);
    if (!result.ok) {
      setError(instrumentErrorMessage(result.error));
      return;
    }
    navigate(`/${orgSlug}/instrumentos`);
  }

  const instrument = detail?.instrument ?? null;
  const openLoan = instrument?.openLoan ?? null;
  const history = detail?.loans.filter((loan) => !isOpenLoan(loan)) ?? [];
  const status = instrument ? instrumentDisplayStatus(instrument.status, openLoan) : null;

  return (
    <div className={`flex min-h-0 flex-1 flex-col ${pageContentClass}`}>
      <div className="flex shrink-0 items-center gap-2">
        <BackButton fallbackTo={`/${orgSlug}/instrumentos`} />
        <h1 className="min-w-0 truncate text-2xl font-semibold text-text">
          {instrument?.name ?? 'Instrumento'}
        </h1>
        {status && <InstrumentStatusBadge status={status} />}
      </div>

      <div
        className={`mt-6 min-h-0 flex-1 overflow-y-auto overscroll-contain ${scrollContentEndPaddingClass}`}
      >
        {error && <p className="mb-4 text-sm text-red-600">{error}</p>}
        {isLoading && !instrument ? (
          <p className="text-sm text-muted">Carregando…</p>
        ) : instrument ? (
          <div className="flex flex-col gap-6">
            <section className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="flex items-center gap-1.5 text-sm font-semibold text-text">
                  Empréstimo atual
                  <LoanFlowHelp />
                </h2>
              </div>
              {openLoan ? (
                <>
                  <p className="text-sm text-text">
                    {openLoan.status === 'pending_acceptance'
                      ? `Reservado para ${openLoan.musicianName}, aguardando o aceite do termo.`
                      : `Com ${openLoan.musicianName}${
                          openLoan.dueOn ? `, devolver até ${formatLocalDate(openLoan.dueOn)}` : ''
                        }.`}
                  </p>
                  <Link
                    to={instrumentLoanPath(orgSlug, openLoan.id)}
                    className="w-fit rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:opacity-90"
                  >
                    {openLoan.status === 'pending_acceptance'
                      ? 'Abrir empréstimo'
                      : 'Abrir empréstimo e registrar devolução'}
                  </Link>
                </>
              ) : instrument.status === 'available' ? (
                <>
                  <p className="text-sm text-muted">Disponível para empréstimo.</p>
                  <button
                    type="button"
                    onClick={() => setLoanOpen(true)}
                    className="w-fit rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:opacity-90"
                  >
                    Emprestar
                  </button>
                </>
              ) : (
                <>
                  <p className="text-sm text-muted">
                    {instrument.status === 'maintenance'
                      ? 'Em manutenção. Quando voltar, marque como disponível para poder emprestar.'
                      : 'Baixado do acervo. Não pode ser emprestado.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => setEditOpen(true)}
                    className="w-fit rounded-lg border border-border bg-surface px-4 py-2 text-sm font-medium text-text hover:bg-bg"
                  >
                    Alterar situação
                  </button>
                </>
              )}
            </section>

            <section className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-text">Dados do instrumento</h2>
                <button
                  type="button"
                  onClick={() => setEditOpen(true)}
                  className="flex shrink-0 items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-1.5 text-sm text-text hover:bg-bg"
                >
                  <IconPencil className="h-4 w-4" />
                  Editar
                </button>
              </div>
              <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3">
                <Field label="Parte" value={instrument.partName} />
                <Field label="Nº de patrimônio" value={instrument.assetTag} />
                <Field label="Nº de série" value={instrument.serialNumber} />
                <Field label="Marca" value={instrument.brand} />
                <Field label="Modelo" value={instrument.model} />
                <Field label="Tamanho" value={instrument.size} />
                <Field label="Estado" value={conditionLabel(instrument.condition)} />
                <Field label="Valor estimado" value={formatMoney(instrument.estimatedValue)} />
              </dl>
              {instrument.notes && (
                <p className="whitespace-pre-line rounded-lg bg-bg px-3 py-2 text-sm text-text">
                  {instrument.notes}
                </p>
              )}
            </section>

            <InstrumentPhotoGallery
              organizationId={org.id}
              instrumentId={instrument.id}
              loanId={null}
              stage="catalog"
              title="Fotos do instrumento"
              help="Fotos de referência do acervo: o instrumento inteiro, o nº de série, marcas e detalhes. Contam na cota de armazenamento da organização."
              canEdit={isAdmin}
              emptyText="Nenhuma foto ainda. Fotografe o instrumento inteiro, a etiqueta de patrimônio e o nº de série."
            />

            <section className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-4">
              <h2 className="text-sm font-semibold text-text">Histórico de empréstimos</h2>
              {history.length === 0 ? (
                <p className="text-sm text-muted">Nenhum empréstimo encerrado.</p>
              ) : (
                <ul className="flex flex-col gap-2">
                  {history.map((loan) => (
                    <li key={loan.id}>
                      <LoanCard
                        orgSlug={orgSlug}
                        loan={loan}
                        title={loan.musicianName}
                        today={today}
                      />
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {detail && detail.loans.length === 0 && (
              <div className="flex w-full md:justify-end">
                <button
                  type="button"
                  onClick={() => setDeleteOpen(true)}
                  className="w-full rounded-lg border border-red-600/40 bg-surface px-4 py-2 text-sm font-medium text-red-600 hover:bg-red-600/10 md:w-auto"
                >
                  Excluir instrumento
                </button>
              </div>
            )}
          </div>
        ) : null}
      </div>

      <InstrumentFormModal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        organizationId={org.id}
        parts={parts}
        instrument={instrument}
        onSaved={() => {
          setEditOpen(false);
          void load();
        }}
      />

      {instrument && (
        <CreateLoanModal
          open={loanOpen}
          onClose={() => setLoanOpen(false)}
          organizationId={org.id}
          today={today}
          instrument={instrument}
          onCreated={(loanId) => {
            setLoanOpen(false);
            navigate(instrumentLoanPath(orgSlug, loanId));
          }}
        />
      )}

      <ConfirmModal
        open={deleteOpen}
        title="Excluir instrumento"
        message="O instrumento nunca foi emprestado e será removido do acervo. Deseja continuar?"
        confirmLabel="Excluir"
        onConfirm={() => void handleDelete()}
        onClose={() => !isDeleting && setDeleteOpen(false)}
        isConfirming={isDeleting}
      />
    </div>
  );
}
