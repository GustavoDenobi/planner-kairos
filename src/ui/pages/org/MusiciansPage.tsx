import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { arrangeMusicians } from '@/application/offline/musician-cache-use-cases';
import type {
  MusicianSortDirection,
  MusicianSortField,
} from '@/application/ports/musician-repository';
import type { PartWithDivisions } from '@/application/ports/part-repository';
import {
  normalizePhone,
  type EnsembleRole,
  type GroupListItem,
  type MusicianListItem,
  type SectionListItem,
} from '@/domain/ensemble';
import { useEnsemble, useOffline } from '@/ui/app/AppServicesContext';
import { useAuth } from '@/ui/app/auth/AuthProvider';
import { useOrg } from '@/ui/app/OrgProvider';
import { useLoadingBar } from '@kairos/ui/useLoadingBar';
import { Modal } from '@kairos/ui/Modal';
import { MusicianListRowsSkeleton } from '@/ui/components/skeletons/page-list-skeletons';
import { MusicianClaimLinkCopyButton } from '@/ui/components/MusicianClaimLinkCopyButton';
import { IconArrowUpDown, IconFilter, IconWhatsApp } from '@kairos/ui/icons';
import { ENSEMBLE_ROLE_OPTIONS, formatAssignmentSummaryLabel } from '@/ui/features/ensemble/ensemble-labels';
import { describeMusicianList } from '@/ui/features/ensemble/ensemble-view';
import { UpdateNotice } from '@/ui/features/pwa/UpdateNotice';
import { useLocalFirst } from '@/ui/features/pwa/useLocalFirst';
import { useConnectionStatus } from '@/ui/features/pwa/useOnlineStatus';
import { useRefreshOnReturn } from '@/ui/features/pwa/useRefreshOnReturn';
import { ListPageLayout } from '@kairos/ui/ListPageLayout';
import { normalizeSearchText } from '@kairos/ui/normalize-search-text';
import { PartSelect } from '@kairos/ui/PartSelect';

const PAGE_SIZE = 30;
const NO_MUSICIANS: MusicianListItem[] = [];

type SortOption = {
  field: MusicianSortField;
  direction: MusicianSortDirection;
  label: string;
};

const SORT_OPTIONS: SortOption[] = [
  { field: 'created_at', direction: 'desc', label: 'Cadastro (mais recente)' },
  { field: 'created_at', direction: 'asc', label: 'Cadastro (mais antigo)' },
  { field: 'name', direction: 'asc', label: 'Nome (A–Z)' },
  { field: 'name', direction: 'desc', label: 'Nome (Z–A)' },
];

const filterSelectClass =
  'w-full rounded-lg border border-border bg-bg px-3 py-2 text-sm text-text';

function isSameSort(
  a: { field: MusicianSortField; direction: MusicianSortDirection },
  b: { field: MusicianSortField; direction: MusicianSortDirection },
) {
  return a.field === b.field && a.direction === b.direction;
}

function musicianWhatsAppUrl(phone: string | null): string | null {
  if (!phone) {
    return null;
  }
  const digits = normalizePhone(phone);
  if (digits.length === 0) {
    return null;
  }
  return `https://wa.me/55${digits}`;
}

export function MusiciansPage() {
  const { orgSlug } = useParams();
  const navigate = useNavigate();
  const ensemble = useEnsemble();
  const offline = useOffline();
  const { userId, isOfflineSession } = useAuth();
  const connection = useConnectionStatus();
  // Sem a sessão confirmada, o servidor responderia como a um visitante.
  const canAskServer = connection === 'online' && !isOfflineSession;
  const { organizations } = useOrg();
  const org = organizations.find((o) => o.slug === orgSlug);
  const isAdmin = org?.accessRole === 'admin' || org?.accessRole === 'owner';
  const isOfflineReadOnly = connection === 'offline';
  const organizationId = org?.id;

  const [offlineCachedAt, setOfflineCachedAt] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortField, setSortField] = useState<MusicianSortField>('created_at');
  const [sortDirection, setSortDirection] = useState<MusicianSortDirection>('desc');
  const [optionsModalOpen, setOptionsModalOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [filterGroupId, setFilterGroupId] = useState('');
  const [filterSectionId, setFilterSectionId] = useState('');
  const [filterPartId, setFilterPartId] = useState('');
  const [filterRole, setFilterRole] = useState<EnsembleRole | ''>('');
  const [groups, setGroups] = useState<GroupListItem[]>([]);
  const [parts, setParts] = useState<PartWithDivisions[]>([]);
  const [sections, setSections] = useState<SectionListItem[]>([]);
  const filtersPanelId = useId();

  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [createFullName, setCreateFullName] = useState('');
  const [createPhone, setCreatePhone] = useState('');
  const [createEmail, setCreateEmail] = useState('');
  const [createBirthDate, setCreateBirthDate] = useState('');
  const [createError, setCreateError] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);

  const loadGenerationRef = useRef(0);
  const lastServerLoadRef = useRef(0);
  const scrollRef = useRef<HTMLDivElement>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);

  // A lista inteira fica no aparelho: buscar, filtrar e ordenar não dependem do servidor.
  const arrange = useCallback(
    (items: MusicianListItem[]) =>
      arrangeMusicians(items, {
        query: searchQuery,
        sortBy: sortField,
        sortDirection,
        groupId: filterGroupId || undefined,
        sectionId: filterSectionId || undefined,
        partId: filterPartId || undefined,
        ensembleRole: filterRole || undefined,
      }),
    [
      searchQuery,
      sortField,
      sortDirection,
      filterGroupId,
      filterSectionId,
      filterPartId,
      filterRole,
    ],
  );
  const describe = useCallback(
    (items: MusicianListItem[]) =>
      describeMusicianList(arrange(items).slice(0, visibleCount)),
    [arrange, visibleCount],
  );
  const viewContext = JSON.stringify([organizationId, userId]);
  const { shown, hasPending, highlightedKeys, isShowing, showLocal, receive, applyPending } =
    useLocalFirst<MusicianListItem[]>(describe);
  const shownMusicians = shown?.context === viewContext ? shown.value : null;
  const allMusicians = shownMusicians ?? NO_MUSICIANS;
  const matchingMusicians = useMemo(() => arrange(allMusicians), [arrange, allMusicians]);
  const musicians = matchingMusicians.slice(0, visibleCount);
  const hasMore = matchingMusicians.length > visibleCount;
  const isLoading = !shownMusicians && !loadError;
  useLoadingBar('musicians', isLoading);

  const loadMusicians = useCallback(async () => {
    if (!organizationId || !userId || !isAdmin) {
      return;
    }
    const generation = ++loadGenerationRef.current;
    const isCurrent = () => generation === loadGenerationRef.current;

    // 1. O que está salvo no aparelho, na hora.
    if (!isShowing(viewContext)) {
      const copy = await offline
        .listCachedMusicians(organizationId, userId, { limit: Number.POSITIVE_INFINITY })
        .catch(() => null);
      if (!isCurrent()) {
        return;
      }
      if (copy?.cachedAt) {
        setLoadError(null);
        setOfflineCachedAt(copy.cachedAt);
        showLocal(viewContext, copy.items);
      } else {
        setLoadError(
          connection === 'offline'
            ? 'Nenhum músico salvo neste aparelho. A lista é salva quando houver conexão.'
            : null,
        );
      }
    }

    // 2. O servidor, quando ele responder.
    if (!canAskServer) {
      return;
    }
    lastServerLoadRef.current = Date.now();
    const result = await ensemble.listAllMusicians(organizationId);
    if (!isCurrent()) {
      return;
    }
    if (!result.ok) {
      if (!isShowing(viewContext)) {
        setLoadError('Não foi possível carregar os músicos. Verifique a conexão e tente novamente.');
      }
      return;
    }
    setLoadError(null);
    void offline.saveMusiciansToCopy(organizationId, userId, result.value).catch(() => {});
    const outcome = receive(viewContext, result.value);
    if (outcome.result === 'same') {
      // O que mudou está fora do que se vê: entra sem aviso, pronto para outro filtro.
      receive(viewContext, result.value, { quiet: true });
    }
  }, [
    organizationId,
    userId,
    isAdmin,
    ensemble,
    offline,
    connection,
    canAskServer,
    viewContext,
    isShowing,
    showLocal,
    receive,
  ]);

  useEffect(() => {
    void loadMusicians();
    return () => {
      loadGenerationRef.current += 1;
    };
  }, [loadMusicians]);

  useRefreshOnReturn(canAskServer, lastServerLoadRef, loadMusicians);

  useEffect(() => {
    if (!organizationId || !userId) {
      return;
    }
    let cancelled = false;

    async function loadFilterData(organizationId: string, userId: string) {
      const copy = await offline
        .getCachedMusiciansFilterData(organizationId, userId)
        .catch(() => null);
      if (cancelled) {
        return;
      }
      if (copy) {
        setGroups(copy.groups);
        setParts(copy.parts);
        setSections(copy.sections);
      }
      if (!canAskServer) {
        return;
      }

      const [groupsResult, partsResult] = await Promise.all([
        ensemble.listGroups(organizationId),
        ensemble.listParts(organizationId),
      ]);
      if (cancelled) {
        return;
      }
      if (partsResult.ok) {
        setParts(partsResult.value);
      }
      if (!groupsResult.ok) {
        return;
      }
      setGroups(groupsResult.value);

      const sectionResults = await Promise.all(
        groupsResult.value.map((group) => ensemble.listSections(organizationId, group.id)),
      );
      if (!cancelled && sectionResults.every((result) => result.ok)) {
        setSections(sectionResults.flatMap((result) => (result.ok ? result.value : [])));
      }
    }

    void loadFilterData(organizationId, userId);
    return () => {
      cancelled = true;
    };
  }, [canAskServer, ensemble, offline, organizationId, userId]);

  /** A própria pessoa está trocando a lista: o que esperava por "Mostrar" entra junto. */
  function changeList(change: () => void) {
    applyPending();
    setVisibleCount(PAGE_SIZE);
    change();
  }

  const showMore = useCallback(() => setVisibleCount((count) => count + PAGE_SIZE), []);

  useEffect(() => {
    const sentinel = sentinelRef.current;
    const scrollRoot = scrollRef.current;
    if (!hasMore || !sentinel || !scrollRoot) {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          showMore();
        }
      },
      { root: scrollRoot, rootMargin: '200px' },
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMore, showMore, visibleCount]);

  function applySortOption(option: SortOption) {
    changeList(() => {
      setSortField(option.field);
      setSortDirection(option.direction);
    });
    setOptionsModalOpen(false);
  }

  function resetCreateForm() {
    setCreateFullName('');
    setCreatePhone('');
    setCreateEmail('');
    setCreateBirthDate('');
    setCreateError(null);
  }

  function openCreateModal() {
    resetCreateForm();
    setCreateModalOpen(true);
  }

  async function handleCreateMusician(event: React.FormEvent) {
    event.preventDefault();
    if (!org) {
      return;
    }

    setCreateError(null);
    setIsCreating(true);

    const result = await ensemble.createMusician(org.id, {
      fullName: createFullName,
      phone: createPhone || null,
      email: createEmail || null,
      birthDate: createBirthDate || null,
    });

    setIsCreating(false);

    if (!result.ok) {
      if (result.error === 'invalid_name') {
        setCreateError('Informe o nome do músico.');
      } else if (result.error === 'invalid_phone') {
        setCreateError('Telefone inválido.');
      } else if (result.error === 'invalid_email') {
        setCreateError('E-mail inválido.');
      } else {
        setCreateError('Não foi possível cadastrar o músico.');
      }
      return;
    }

    setCreateModalOpen(false);
    navigate(`/${orgSlug}/musicos/${result.value.id}`);
  }

  if (!org) {
    return null;
  }

  if (!isAdmin) {
    return <div className="text-muted">Acesso restrito a administradores.</div>;
  }

  const isSearching = normalizeSearchText(searchQuery).length > 0;
  const extraFiltersActive = Boolean(
    filterGroupId || filterSectionId || filterPartId || filterRole,
  );
  const isFiltering = isSearching || extraFiltersActive;
  const showSearchToolbar = allMusicians.length > 0 || isFiltering;
  const groupNameById = new Map(groups.map((group) => [group.id, group.name]));
  const visibleSections = filterGroupId
    ? sections.filter((section) => section.groupId === filterGroupId)
    : sections;
  const emptyMessage = isFiltering
    ? 'Nenhum músico encontrado.'
    : 'Nenhum músico na organização.';

  return (
    <>
    <ListPageLayout
      scrollRef={scrollRef}
      header={
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold text-text">Músicos</h1>
            {isOfflineReadOnly && (
              <p className="mt-1 text-sm text-muted">
                Modo offline — somente leitura
                {offlineCachedAt
                  ? ` · dados de ${new Intl.DateTimeFormat('pt-BR', {
                      day: 'numeric',
                      month: 'short',
                      hour: '2-digit',
                      minute: '2-digit',
                    }).format(new Date(offlineCachedAt))}`
                  : ''}
              </p>
            )}
          </div>
          {isAdmin && !isOfflineReadOnly && (
            <button
              type="button"
              onClick={openCreateModal}
              className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:opacity-90"
            >
              + Músico
            </button>
          )}
        </div>
      }
      toolbar={
        showSearchToolbar ? (
          <div className="flex flex-col gap-2">
            <div className="flex gap-2">
              <label className="flex min-w-0 flex-1 flex-col gap-1 text-sm">
                <span className="sr-only">Buscar músicos</span>
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(event) => {
                    const query = event.target.value;
                    changeList(() => setSearchQuery(query));
                  }}
                  placeholder="Buscar por nome ou telefone…"
                  className="rounded-lg border border-border bg-bg px-3 py-2 text-text outline-none focus:border-primary"
                />
              </label>
              <button
                type="button"
                onClick={() => setFiltersOpen((current) => !current)}
                className={`relative inline-flex shrink-0 items-center justify-center rounded-lg border px-3 py-2 transition-colors ${
                  filtersOpen
                    ? 'border-primary bg-primary/10 text-primary'
                    : 'border-border bg-bg text-muted hover:bg-surface hover:text-text'
                }`}
                aria-label={filtersOpen ? 'Ocultar filtros' : 'Mostrar filtros'}
                aria-expanded={filtersOpen}
                aria-controls={filtersPanelId}
              >
                <IconFilter className="h-5 w-5" />
                {extraFiltersActive && !filtersOpen && (
                  <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-primary" />
                )}
              </button>
              <button
                type="button"
                onClick={() => setOptionsModalOpen(true)}
                aria-label="Ordenar"
                className="inline-flex shrink-0 items-center justify-center rounded-lg border border-border bg-bg px-3 py-2 text-muted transition-colors hover:bg-surface hover:text-text"
              >
                <IconArrowUpDown className="h-5 w-5" />
              </button>
            </div>
            {filtersOpen && (
              <div id={filtersPanelId} className="grid grid-cols-2 gap-2 lg:grid-cols-4">
                <label className="min-w-0">
                  <span className="sr-only">Grupo</span>
                  <select
                    aria-label="Grupo"
                    value={filterGroupId}
                    onChange={(event) => {
                      const nextGroupId = event.target.value;
                      changeList(() => setFilterGroupId(nextGroupId));
                      const selectedSection = sections.find((section) => section.id === filterSectionId);
                      if (
                        nextGroupId &&
                        selectedSection &&
                        selectedSection.groupId !== nextGroupId
                      ) {
                        setFilterSectionId('');
                      }
                    }}
                    className={filterSelectClass}
                  >
                    <option value="">Todos os grupos</option>
                    {groups.map((group) => (
                      <option key={group.id} value={group.id}>
                        {group.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="min-w-0">
                  <span className="sr-only">Naipe</span>
                  <select
                    aria-label="Naipe"
                    value={filterSectionId}
                    onChange={(event) => {
                      const sectionId = event.target.value;
                      changeList(() => setFilterSectionId(sectionId));
                    }}
                    className={filterSelectClass}
                  >
                    <option value="">Todos os naipes</option>
                    {visibleSections.map((section) => (
                      <option key={section.id} value={section.id}>
                        {filterGroupId
                          ? section.name
                          : `${groupNameById.get(section.groupId) ?? ''} — ${section.name}`}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="min-w-0">
                  <span className="sr-only">Parte</span>
                  <PartSelect
                    aria-label="Parte"
                    value={filterPartId}
                    onChange={(partId) => changeList(() => setFilterPartId(partId))}
                    options={parts}
                    emptyLabel="Todas as partes"
                    className={filterSelectClass}
                  />
                </label>
                <label className="min-w-0">
                  <span className="sr-only">Papel</span>
                  <select
                    aria-label="Papel"
                    value={filterRole}
                    onChange={(event) => {
                      const role = event.target.value as EnsembleRole | '';
                      changeList(() => setFilterRole(role));
                    }}
                    className={filterSelectClass}
                  >
                    <option value="">Todos os papéis</option>
                    {ENSEMBLE_ROLE_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            )}
          </div>
        ) : undefined
      }
    >
      <UpdateNotice
        message={hasPending ? 'Músicos atualizados' : null}
        actionLabel="Mostrar"
        onAction={applyPending}
      />
      {isLoading ? (
        <MusicianListRowsSkeleton />
      ) : !shownMusicians ? (
        <p className="text-sm text-muted">{loadError}</p>
      ) : musicians.length === 0 ? (
        <p className="text-sm text-muted">{emptyMessage}</p>
      ) : (
        <>
          <ul className="flex flex-col gap-2">
            {musicians.map((musician) => {
              const whatsappUrl = musicianWhatsAppUrl(musician.phone);

              return (
                <li key={musician.id}>
                  <div
                    className={`flex items-center rounded-xl border border-border bg-surface transition-colors hover:bg-bg ${
                      highlightedKeys.has(musician.id) ? 'update-highlight' : ''
                    }`}
                  >
                    <Link
                      to={`/${orgSlug}/musicos/${musician.id}`}
                      className="min-w-0 flex-1 px-4 py-3"
                    >
                      <p className="font-medium text-text">{musician.fullName}</p>
                      {musician.assignments.length > 0 && (
                        <ul className="mt-0.5 space-y-0.5 text-sm text-muted">
                          {musician.assignments.map((assignment) => (
                            <li
                              key={assignment.id}
                            >
                              {formatAssignmentSummaryLabel(assignment)}
                            </li>
                          ))}
                        </ul>
                      )}
                    </Link>
                    {!musician.userId && (
                      <MusicianClaimLinkCopyButton
                        musicianId={musician.id}
                        musicianName={musician.fullName}
                        className={`inline-flex shrink-0 items-center justify-center rounded-lg border border-border p-2 text-muted transition-colors hover:bg-bg hover:text-text ${
                          whatsappUrl ? 'mr-2' : 'mr-3'
                        }`}
                      />
                    )}
                    {whatsappUrl && (
                      <a
                        href={whatsappUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Abrir WhatsApp de ${musician.fullName}`}
                        className="mr-3 inline-flex shrink-0 items-center justify-center rounded-lg bg-[#25D366] p-2 text-white transition-opacity hover:opacity-90"
                      >
                        <IconWhatsApp className="h-5 w-5" />
                      </a>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>

          <div ref={sentinelRef} className="h-1" aria-hidden />
        </>
      )}
    </ListPageLayout>

    <Modal
        open={optionsModalOpen}
        onClose={() => setOptionsModalOpen(false)}
        title="Ordenar"
      >
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-sm font-medium text-text">Ordenar por</legend>
          {SORT_OPTIONS.map((option) => {
            const selected = isSameSort(
              { field: sortField, direction: sortDirection },
              option,
            );

            return (
              <label
                key={option.label}
                className={`flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2 text-sm transition-colors ${
                  selected
                    ? 'border-primary bg-primary/5 text-text'
                    : 'border-border bg-bg text-text hover:bg-surface'
                }`}
              >
                <input
                  type="radio"
                  name="musician-sort"
                  checked={selected}
                  onChange={() => applySortOption(option)}
                  className="accent-primary"
                />
                {option.label}
              </label>
            );
          })}
        </fieldset>
      </Modal>

      <Modal
        open={createModalOpen}
        onClose={() => {
          if (!isCreating) {
            setCreateModalOpen(false);
          }
        }}
        title="Adicionar músico"
      >
        <form className="flex flex-col gap-4" onSubmit={handleCreateMusician}>
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium text-text">Nome completo</span>
            <input
              type="text"
              value={createFullName}
              onChange={(e) => setCreateFullName(e.target.value)}
              required
              className="rounded-lg border border-border bg-bg px-3 py-2 text-text outline-none focus:border-primary"
            />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium text-text">Telefone (opcional)</span>
            <input
              type="tel"
              value={createPhone}
              onChange={(e) => setCreatePhone(e.target.value)}
              className="rounded-lg border border-border bg-bg px-3 py-2 text-text outline-none focus:border-primary"
            />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium text-text">E-mail (opcional)</span>
            <input
              type="email"
              value={createEmail}
              onChange={(e) => setCreateEmail(e.target.value)}
              className="rounded-lg border border-border bg-bg px-3 py-2 text-text outline-none focus:border-primary"
            />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium text-text">Data de nascimento (opcional)</span>
            <input
              type="date"
              value={createBirthDate}
              onChange={(e) => setCreateBirthDate(e.target.value)}
              className="rounded-lg border border-border bg-bg px-3 py-2 text-text outline-none focus:border-primary"
            />
          </label>
          {createError && <p className="text-sm text-red-600">{createError}</p>}
          <button
            type="submit"
            disabled={isCreating}
            className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50"
          >
            {isCreating ? 'Cadastrando…' : 'Cadastrar'}
          </button>
        </form>
      </Modal>
    </>
  );
}

