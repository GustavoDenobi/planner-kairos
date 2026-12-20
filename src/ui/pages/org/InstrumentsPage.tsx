import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import type { PartWithDivisions } from '@/application/ports/part-repository';
import type { InstrumentDisplayStatus, InstrumentListItem } from '@/domain/instruments';
import { instrumentDisplayStatus, isLoanOverdue } from '@/domain/instruments';
import { LoadFailure } from '@/ui/features/pwa/LoadFailure';
import { useEnsemble, useInstruments } from '@/ui/app/AppServicesContext';
import { useAuth } from '@/ui/app/auth/AuthProvider';
import { useOrg } from '@/ui/app/OrgProvider';
import { useLoadingBar } from '@kairos/ui/useLoadingBar';
import { IconChevronRight, IconTrumpet } from '@kairos/ui/icons';
import { Tabs } from '@kairos/ui/Tabs';
import { InstrumentStatusBadge, LoanStatusBadge } from '@/ui/features/instruments/InstrumentBadges';
import { InstrumentFormModal } from '@/ui/features/instruments/InstrumentFormModal';
import { MyInstrumentLoansSection } from '@/ui/features/instruments/MyInstrumentLoansSection';
import { instrumentPath } from '@/ui/features/instruments/instrument-routes';
import {
  conditionLabel,
  formatLocalDate,
} from '@/ui/features/instruments/instrument-labels';
import { useOrgToday } from '@/ui/features/instruments/useOrgToday';
import { useIsOrgAdmin } from '@/ui/hooks/useIsOrgAdmin';
import {
  pageContentClass,
  scrollContentEndPaddingClass,
} from '@kairos/ui/ListPageLayout';
import { matchesSearchText } from '@kairos/ui/normalize-search-text';

type StatusFilter = 'all' | 'overdue' | InstrumentDisplayStatus;

const FILTERS: { id: StatusFilter; label: string }[] = [
  { id: 'all', label: 'Todos' },
  { id: 'available', label: 'Disponíveis' },
  { id: 'on_loan', label: 'Emprestados' },
  { id: 'reserved', label: 'Aguardando aceite' },
  { id: 'overdue', label: 'Atrasados' },
  { id: 'maintenance', label: 'Em manutenção' },
  { id: 'retired', label: 'Baixados' },
];

function matchesFilter(item: InstrumentListItem, filter: StatusFilter, today: string) {
  if (filter === 'all') {
    return instrumentDisplayStatus(item.status, item.openLoan) !== 'retired';
  }
  if (filter === 'overdue') {
    return item.openLoan !== null && isLoanOverdue(item.openLoan, today);
  }
  return instrumentDisplayStatus(item.status, item.openLoan) === filter;
}

function CollectionTab({
  orgSlug,
  organizationId,
  today,
}: {
  orgSlug: string;
  organizationId: string;
  today: string;
}) {
  const instruments = useInstruments();
  const ensemble = useEnsemble();
  const navigate = useNavigate();
  const [items, setItems] = useState<InstrumentListItem[]>([]);
  const [parts, setParts] = useState<PartWithDivisions[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<StatusFilter>('all');
  const [formOpen, setFormOpen] = useState(false);
  useLoadingBar('instruments', isLoading);

  const load = useCallback(async () => {
    const result = await instruments.listInstruments(organizationId);
    setIsLoading(false);
    if (result.ok) {
      setItems(result.value);
    }
    setLoadFailed(!result.ok);
  }, [instruments, organizationId]);

  useEffect(() => {
    setIsLoading(true);
    void load();
    void ensemble.listParts(organizationId).then((result) => {
      if (result.ok) {
        setParts(result.value);
      }
    });
  }, [load, ensemble, organizationId]);

  const counts = useMemo(() => {
    const map = new Map<StatusFilter, number>();
    for (const option of FILTERS) {
      map.set(option.id, items.filter((item) => matchesFilter(item, option.id, today)).length);
    }
    return map;
  }, [items, today]);

  const visible = useMemo(
    () =>
      items.filter(
        (item) =>
          matchesFilter(item, filter, today) &&
          matchesSearchText(
            [
              item.name,
              item.assetTag,
              item.brand,
              item.model,
              item.serialNumber,
              item.partName,
              item.openLoan?.musicianName,
            ]
              .filter(Boolean)
              .join(' '),
            query,
          ),
      ),
    [items, filter, query, today],
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="shrink-0 space-y-3 pb-4">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setFormOpen(true)}
            className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:opacity-90"
          >
            + Instrumento
          </button>
          <Link
            to={`/${orgSlug}/configuracao?aba=termo-emprestimo`}
            className="rounded-lg border border-border bg-surface px-4 py-2 text-sm font-medium text-text hover:bg-bg"
          >
            Termo de empréstimo
          </Link>
        </div>
        {items.length > 0 && (
          <>
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar por nome, patrimônio, marca ou músico…"
              aria-label="Buscar instrumentos"
              className="w-full rounded-lg border border-border bg-bg px-3 py-2 text-sm text-text outline-none focus:border-primary"
            />
            <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar por situação">
              {FILTERS.map((option) => {
                const count = counts.get(option.id) ?? 0;
                const active = filter === option.id;
                if (option.id !== 'all' && count === 0 && !active) {
                  return null;
                }
                return (
                  <button
                    key={option.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setFilter(option.id)}
                    className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                      active
                        ? 'bg-primary text-white'
                        : 'bg-surface text-text ring-1 ring-border hover:bg-bg'
                    }`}
                  >
                    {option.label} · {count}
                  </button>
                );
              })}
            </div>
          </>
        )}
      </div>

      <div className={`min-h-0 flex-1 overflow-y-auto overscroll-contain ${scrollContentEndPaddingClass}`}>
        {isLoading ? (
          <p className="text-sm text-muted">Carregando…</p>
        ) : loadFailed && items.length === 0 ? (
          <LoadFailure what="os instrumentos" onRetry={() => void load()} />
        ) : items.length === 0 ? (
          <div className="rounded-xl border border-border bg-surface p-4 text-sm text-muted">
            Nenhum instrumento cadastrado. Cadastre o acervo da organização para controlar com quem
            está cada instrumento.
          </div>
        ) : visible.length === 0 ? (
          <p className="text-sm text-muted">Nenhum instrumento encontrado.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {visible.map((item) => {
              const status = instrumentDisplayStatus(item.status, item.openLoan);
              const overdue = item.openLoan !== null && isLoanOverdue(item.openLoan, today);
              const details = [item.brand, item.model, item.size].filter(Boolean).join(' ');
              return (
                <li key={item.id}>
                  <Link
                    to={instrumentPath(orgSlug, item.id)}
                    className="flex items-center gap-3 rounded-xl border border-border bg-surface px-4 py-3 text-sm transition-colors hover:bg-bg"
                  >
                    <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-bg text-muted">
                      {item.thumbnailUrl ? (
                        <img
                          src={item.thumbnailUrl}
                          alt=""
                          loading="lazy"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <IconTrumpet className="h-6 w-6" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium text-text">{item.name}</span>
                        {item.assetTag && (
                          <span className="text-xs text-muted">Nº {item.assetTag}</span>
                        )}
                        {overdue ? (
                          <LoanStatusBadge status="active" overdue />
                        ) : (
                          <InstrumentStatusBadge status={status} />
                        )}
                      </div>
                      <p className="mt-0.5 text-muted">
                        {[details || null, `Estado: ${conditionLabel(item.condition)}`]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                      {item.openLoan && (
                        <p className="mt-0.5 text-text">
                          Com {item.openLoan.musicianName}
                          {item.openLoan.dueOn
                            ? ` · devolver até ${formatLocalDate(item.openLoan.dueOn)}`
                            : ''}
                        </p>
                      )}
                    </div>
                    <IconChevronRight className="h-5 w-5 shrink-0 text-muted" />
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <InstrumentFormModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        organizationId={organizationId}
        parts={parts}
        instrument={null}
        onSaved={(instrumentId) => {
          setFormOpen(false);
          navigate(instrumentPath(orgSlug, instrumentId));
        }}
      />
    </div>
  );
}

export function InstrumentsPage() {
  const { orgSlug } = useParams();
  const { organizations } = useOrg();
  const { userId } = useAuth();
  const org = organizations.find((o) => o.slug === orgSlug);
  const isAdmin = useIsOrgAdmin(org);
  const today = useOrgToday(org?.timeZone);

  if (!org || !orgSlug) {
    return null;
  }

  const mine = userId ? (
    <div className={`min-h-0 flex-1 overflow-y-auto overscroll-contain ${scrollContentEndPaddingClass}`}>
      <MyInstrumentLoansSection
        orgSlug={orgSlug}
        organizationId={org.id}
        userId={userId}
        today={today}
      />
    </div>
  ) : null;

  return (
    <div className={`flex min-h-0 flex-1 flex-col ${pageContentClass}`}>
      <h1 className="shrink-0 text-2xl font-semibold text-text">
        {isAdmin ? 'Instrumentos' : 'Meus instrumentos'}
      </h1>
      <div className="mt-6 flex min-h-0 flex-1 flex-col">
        {isAdmin ? (
          <Tabs
            className="flex min-h-0 flex-1 flex-col"
            panelClassName="flex min-h-0 flex-1 flex-col overflow-hidden"
            defaultTab="acervo"
            tabs={[
              {
                id: 'acervo',
                label: 'Acervo',
                content: <CollectionTab orgSlug={orgSlug} organizationId={org.id} today={today} />,
              },
              { id: 'comigo', label: 'Comigo', content: mine },
            ]}
          />
        ) : (
          mine
        )}
      </div>
    </div>
  );
}
