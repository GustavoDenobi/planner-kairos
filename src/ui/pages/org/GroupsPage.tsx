import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import type { GroupKind, GroupListItem } from '@/domain/ensemble';
import { useEnsemble, useOffline } from '@/ui/app/AppServicesContext';
import { useAuth } from '@/ui/app/auth/AuthProvider';
import { useOrg } from '@/ui/app/OrgProvider';
import { useLoadingBar } from '@kairos/ui/useLoadingBar';
import { Modal } from '@kairos/ui/Modal';
import { OrgListRowsSkeleton } from '@/ui/components/skeletons/page-list-skeletons';
import { IconUsers } from '@kairos/ui/icons';
import { SortableDragHandle, SortableList, type SortableDragHandleProps } from '@kairos/ui/SortableList';
import { GROUP_KIND_OPTIONS } from '@/ui/features/ensemble/group-labels';
import { GroupKindIcon } from '@/ui/features/ensemble/group-icons';
import { describeGroupList, sortGroups } from '@/ui/features/ensemble/ensemble-view';
import { UpdateNotice } from '@/ui/features/pwa/UpdateNotice';
import { useLocalFirst } from '@/ui/features/pwa/useLocalFirst';
import { useConnectionStatus } from '@/ui/features/pwa/useOnlineStatus';
import { useRefreshOnReturn } from '@/ui/features/pwa/useRefreshOnReturn';
import { ListPageLayout } from '@kairos/ui/ListPageLayout';
import { matchesSearchText, normalizeSearchText } from '@kairos/ui/normalize-search-text';

const NO_GROUPS: GroupListItem[] = [];

export function GroupsPage() {
  const { orgSlug } = useParams();
  const ensemble = useEnsemble();
  const offline = useOffline();
  const { userId, isOfflineSession } = useAuth();
  const connection = useConnectionStatus();
  // Sem a sessão confirmada, o servidor responderia como a um visitante.
  const canAskServer = connection === 'online' && !isOfflineSession;
  const { organizations } = useOrg();
  const org = organizations.find((o) => o.slug === orgSlug);
  const isOfflineReadOnly = connection === 'offline';
  const organizationId = org?.id;

  const [showArchived, setShowArchived] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [offlineCachedAt, setOfflineCachedAt] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState('');
  const [kind, setKind] = useState<GroupKind>('ensemble');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isReordering, setIsReordering] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const isAdmin = org?.accessRole === 'admin' || org?.accessRole === 'owner';
  const isSearching = normalizeSearchText(searchQuery).length > 0;

  const describe = useCallback(
    (items: GroupListItem[]) => {
      const { active, archived } = sortGroups(items);
      return describeGroupList(
        (showArchived ? [...active, ...archived] : active).filter((group) =>
          matchesSearchText(group.name, searchQuery),
        ),
      );
    },
    [searchQuery, showArchived],
  );
  const viewContext = JSON.stringify([organizationId, userId]);
  const { shown, hasPending, highlightedKeys, isShowing, showLocal, receive, applyPending } =
    useLocalFirst<GroupListItem[]>(describe);
  const shownGroups = shown?.context === viewContext ? shown.value : null;
  const groups = shownGroups ?? NO_GROUPS;
  const isLoading = !shownGroups && !loadError;
  useLoadingBar('groups', isLoading);
  const loadGenerationRef = useRef(0);
  const lastServerLoadRef = useRef(0);

  const { active: activeGroups, archived: archivedGroups } = useMemo(
    () => sortGroups(groups),
    [groups],
  );
  const filteredActiveGroups = useMemo(
    () => activeGroups.filter((group) => matchesSearchText(group.name, searchQuery)),
    [activeGroups, searchQuery],
  );
  const filteredArchivedGroups = useMemo(
    () => archivedGroups.filter((group) => matchesSearchText(group.name, searchQuery)),
    [archivedGroups, searchQuery],
  );

  /** `quiet`: recarga depois de uma mudança do próprio usuário, sem aviso. */
  const loadGroups = useCallback(
    async (options: { quiet?: boolean } = {}) => {
      if (!organizationId || !userId || !isAdmin) {
        return;
      }
      const generation = ++loadGenerationRef.current;
      const isCurrent = () => generation === loadGenerationRef.current;

      // 1. O que está salvo no aparelho, na hora.
      if (!isShowing(viewContext)) {
        const copy = await offline
          .listCachedGroups(organizationId, userId, { includeArchived: true })
          .catch(() => null);
        if (!isCurrent()) {
          return;
        }
        if (copy?.cachedAt) {
          setLoadError(null);
          setOfflineCachedAt(copy.cachedAt);
          showLocal(viewContext, copy.groups);
        } else {
          setLoadError(
            connection === 'offline'
              ? 'Nenhum grupo salvo neste aparelho. A lista é salva quando houver conexão.'
              : null,
          );
        }
      }

      // 2. O servidor, quando ele responder.
      if (!canAskServer) {
        return;
      }
      lastServerLoadRef.current = Date.now();
      const result = await ensemble.listGroups(organizationId, { includeArchived: true });
      if (!isCurrent()) {
        return;
      }
      if (!result.ok) {
        if (!isShowing(viewContext)) {
          setLoadError('Não foi possível carregar os grupos. Verifique a conexão e tente novamente.');
        }
        return;
      }
      setLoadError(null);
      void offline.saveGroupsToCopy(organizationId, userId, result.value).catch(() => {});
      const outcome = receive(viewContext, result.value, options);
      if (outcome.result === 'same') {
        // O que mudou está fora do que se vê: entra sem aviso, pronto para outra busca.
        receive(viewContext, result.value, { quiet: true });
      }
    },
    [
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
    ],
  );

  useEffect(() => {
    void loadGroups();
    return () => {
      loadGenerationRef.current += 1;
    };
  }, [loadGroups]);

  useRefreshOnReturn(canAskServer, lastServerLoadRef, loadGroups);

  /** Mudança feita aqui: entra na hora, e respostas pedidas antes dela não valem mais. */
  function showOwnChange(next: GroupListItem[]) {
    loadGenerationRef.current += 1;
    receive(viewContext, next, { quiet: true });
    if (organizationId && userId) {
      void offline.saveGroupsToCopy(organizationId, userId, next).catch(() => {});
    }
  }

  if (!org) {
    return null;
  }

  if (!isAdmin) {
    return <div className="text-muted">Acesso restrito a administradores.</div>;
  }

  async function handleCreate(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);
    const result = await ensemble.createGroup(org!.id, {
      name,
      kind,
      notes: notes || null,
    });
    setIsSubmitting(false);
    if (!result.ok) {
      setError('Não foi possível criar o grupo. Verifique o nome e tente novamente.');
      return;
    }
    showOwnChange([...groups, { ...result.value, memberCount: 0 }]);
    void loadGroups({ quiet: true });
    setCreateOpen(false);
    setName('');
    setKind('ensemble');
    setNotes('');
  }

  async function handleReorderGroups(reordered: GroupListItem[]) {
    const previous = groups;
    const reorderedWithSortOrder = reordered.map((group, index) => ({
      ...group,
      sortOrder: index + 1,
    }));
    showOwnChange([...reorderedWithSortOrder, ...archivedGroups]);
    setError(null);
    setIsReordering(true);

    const result = await ensemble.reorderGroups(
      org!.id,
      reordered.map((group) => group.id),
    );

    setIsReordering(false);

    if (result.ok) {
      void loadGroups({ quiet: true });
    } else {
      showOwnChange(previous);
      setError('Não foi possível reordenar os grupos. Tente novamente em instantes.');
    }
  }

  function renderGroupItem(
    group: GroupListItem,
    archived: boolean,
    handle?: SortableDragHandleProps,
  ) {
    return (
      <div
        className={`flex items-center justify-between rounded-xl border border-border px-4 py-3 transition-colors ${
          archived ? 'bg-bg text-muted' : 'bg-surface hover:bg-bg'
        } ${highlightedKeys.has(group.id) ? 'update-highlight' : ''}`}
      >
        <div className="flex min-w-0 flex-1 items-center gap-1">
          {handle ? <SortableDragHandle {...handle} label={`Reordenar ${group.name}`} /> : null}
          <Link
            to={`/${orgSlug}/grupos/${group.id}`}
            className="min-w-0 flex-1"
          >
            <p className={`flex items-center gap-2 font-medium ${archived ? 'text-muted' : 'text-text'}`}>
              <GroupKindIcon kind={group.kind} className="h-5 w-5 shrink-0 text-muted" />
              {group.name}
            </p>
            {archived && group.archivedAt && (
              <p className="mt-0.5 text-xs text-muted">
                Arquivado em {group.archivedAt.toLocaleDateString('pt-BR')}
              </p>
            )}
          </Link>
        </div>
        <span className="flex shrink-0 items-center gap-1 text-sm text-muted">
          <IconUsers className="h-4 w-4" />
          {group.memberCount}
        </span>
      </div>
    );
  }

  const visibleGroups = showArchived
    ? [...filteredActiveGroups, ...filteredArchivedGroups]
    : filteredActiveGroups;
  const isEmpty = activeGroups.length === 0 && archivedGroups.length === 0;
  const hasSearchResults = visibleGroups.length > 0;
  const canReorder =
    !isOfflineReadOnly && !isSearching && filteredActiveGroups.length > 0;

  return (
    <>
      <ListPageLayout
        header={
          <div className="flex items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-semibold text-text">Grupos</h1>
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
            {!isOfflineReadOnly && (
              <button
                type="button"
                onClick={() => setCreateOpen(true)}
                className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:opacity-90"
              >
                + Grupo
              </button>
            )}
          </div>
        }
        toolbar={
          !isLoading && !isEmpty ? (
            <>
              {error && !createOpen && (
                <p className="text-sm text-red-600">{error}</p>
              )}
              <label className="flex flex-col gap-1 text-sm">
                <span className="sr-only">Buscar grupos</span>
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => {
                    applyPending();
                    setSearchQuery(e.target.value);
                  }}
                  placeholder="Buscar por nome…"
                  className="rounded-lg border border-border bg-bg px-3 py-2 text-text outline-none focus:border-primary"
                />
              </label>
            </>
          ) : undefined
        }
      >
        <UpdateNotice
          message={hasPending ? 'Grupos atualizados' : null}
          actionLabel="Mostrar"
          onAction={applyPending}
        />
        {isLoading ? (
          <OrgListRowsSkeleton />
        ) : !shownGroups ? (
          <p className="text-sm text-muted">{loadError}</p>
        ) : isEmpty ? (
          <p className="text-sm text-muted">Nenhum grupo cadastrado.</p>
        ) : !hasSearchResults ? (
          <p className="text-sm text-muted">Nenhum grupo encontrado.</p>
        ) : isSearching ? (
          <ul className="flex flex-col gap-2">
            {visibleGroups.map((group) => (
              <li key={group.id}>
                {renderGroupItem(group, group.archivedAt !== null)}
              </li>
            ))}
          </ul>
        ) : (
          <div className="flex flex-col gap-2">
            {canReorder ? (
              <SortableList
                items={filteredActiveGroups}
                onReorder={handleReorderGroups}
                disabled={isReordering}
                ariaLabel="Grupos"
                className="flex flex-col gap-2"
                renderItem={(group, handle) => renderGroupItem(group, false, handle)}
              />
            ) : (
              <ul className="flex flex-col gap-2">
                {filteredActiveGroups.map((group) => (
                  <li key={group.id}>{renderGroupItem(group, false)}</li>
                ))}
              </ul>
            )}
            {showArchived &&
              filteredArchivedGroups.map((group) => (
                <div key={group.id}>{renderGroupItem(group, true)}</div>
              ))}
            {!showArchived && archivedGroups.length > 0 && (
              <div className="pt-2 text-center">
                <button
                  type="button"
                  onClick={() => {
                    applyPending();
                    setShowArchived(true);
                  }}
                  className="text-sm text-muted text-center hover:text-text hover:underline"
                >
                  Mostrar arquivados
                </button>
              </div>
            )}
          </div>
        )}
      </ListPageLayout>

      {!isOfflineReadOnly && (
        <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Novo grupo">
          <form className="flex flex-col gap-4" onSubmit={handleCreate}>
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium text-text">Nome</span>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="rounded-lg border border-border bg-bg px-3 py-2 text-text outline-none focus:border-primary"
              />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium text-text">Tipo</span>
              <select
                value={kind}
                onChange={(e) => setKind(e.target.value as GroupKind)}
                className="rounded-lg border border-border bg-bg px-3 py-2 text-text"
              >
                {GROUP_KIND_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium text-text">Observações</span>
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={3}
                className="rounded-lg border border-border bg-bg px-3 py-2 text-text outline-none focus:border-primary"
              />
            </label>
            {error && <p className="text-sm text-red-600">{error}</p>}
            <button
              type="submit"
              disabled={isSubmitting}
              className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50"
            >
              {isSubmitting ? 'Criando…' : 'Criar grupo'}
            </button>
          </form>
        </Modal>
      )}
    </>
  );
}
