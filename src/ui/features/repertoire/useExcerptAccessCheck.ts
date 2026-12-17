import { useCallback, useEffect, useState } from 'react';
import type { GroupFileAccessSettings } from '@/domain/ensemble';
import { resolvePracticeTaskStudents } from '@/domain/practice';
import {
  musiciansBlockedFromExcerpts,
  type ExcerptBlockedMusician,
  type PieceDetail,
  type PieceFileTocEntry,
  type PieceLessonRelease,
  type ScoreExcerpt,
} from '@/domain/repertoire';
import { useEnsemble, useIdentity, useRepertoire } from '@/ui/app/AppServicesContext';

export type ExcerptAccessItem = {
  key: string;
  pieceId: string;
  /** Vazio: confere só a obra. */
  excerpts: ScoreExcerpt[];
};

export type ExcerptAccessResult = {
  piece: PieceDetail;
  blocked: ExcerptBlockedMusician[];
  /** O usuário pode liberar lições desta obra. */
  canReleaseLessons: boolean;
};

export type ExcerptAccessCheck = {
  byKey: Record<string, ExcerptAccessResult>;
  /** Ainda conferindo. */
  isChecking: boolean;
  /** Confere de novo (depois de compartilhar a obra ou liberar lições). */
  recheck: () => void;
};

/**
 * Quem do público (grupos + músicos indicados) não chegaria aos trechos
 * escolhidos, com o motivo: obra não compartilhada, partitura de outra parte ou
 * lição ainda não liberada. Professores e regentes dos grupos ficam de fora;
 * com `skipOrgAdmins`, também owners e admins (que veem todo o repertório).
 * Usado pela programação do evento e pela tarefa de estudo.
 */
export function useExcerptAccessCheck(input: {
  organizationId: string;
  groupIds: string[];
  musicians: Array<{ id: string; name: string }>;
  items: ExcerptAccessItem[];
  enabled?: boolean;
  skipOrgAdmins?: boolean;
}): ExcerptAccessCheck {
  const ensemble = useEnsemble();
  const repertoire = useRepertoire();
  const identity = useIdentity();
  const {
    organizationId,
    groupIds,
    musicians,
    items,
    enabled = true,
    skipOrgAdmins = false,
  } = input;
  const [byKey, setByKey] = useState<Record<string, ExcerptAccessResult>>({});
  const [isChecking, setIsChecking] = useState(false);
  const [checkCount, setCheckCount] = useState(0);
  const [groupSettingsById, setGroupSettingsById] = useState<Map<
    string,
    GroupFileAccessSettings
  > | null>(null);

  useEffect(() => {
    if (!enabled) {
      return;
    }
    let cancelled = false;
    void ensemble.listGroups(organizationId, { includeArchived: true }).then((result) => {
      if (cancelled) {
        return;
      }
      setGroupSettingsById(
        new Map(
          (result.ok ? result.value : []).map((group) => [
            group.id,
            {
              fileAccessScope: group.fileAccessScope,
              allowFileDownload: group.allowFileDownload,
              audioAccessScope: group.audioAccessScope,
              audioAllowDownload: group.audioAllowDownload,
              allowPieceAccessOverride: group.allowPieceAccessOverride,
            },
          ]),
        ),
      );
    });
    return () => {
      cancelled = true;
    };
  }, [enabled, ensemble, organizationId]);

  const groupKey = groupIds.join('\0');
  const musicianKey = musicians.map((musician) => `${musician.id}:${musician.name}`).join('\0');
  const itemKey = JSON.stringify(items);

  useEffect(() => {
    const currentItems = JSON.parse(itemKey) as ExcerptAccessItem[];
    const hasAudience = groupKey.length > 0 || musicianKey.length > 0;
    if (!enabled || !groupSettingsById || currentItems.length === 0 || !hasAudience) {
      setByKey({});
      setIsChecking(false);
      return;
    }

    const groupSettings = groupSettingsById;
    const currentGroupIds = groupKey ? groupKey.split('\0') : [];
    let cancelled = false;
    setIsChecking(true);

    async function load() {
      const groupResults = await Promise.all(
        currentGroupIds.map((groupId) => ensemble.listAssignmentsForGroup(organizationId, groupId)),
      );
      if (cancelled) {
        return;
      }

      let audience = resolvePracticeTaskStudents({
        groupIds: currentGroupIds,
        directMusicians: musicians.map((musician) => ({
          musicianId: musician.id,
          musicianName: musician.name,
        })),
        groupMembers: groupResults.flatMap((result) =>
          result.ok
            ? result.value.map((row) => ({
                musicianId: row.musicianId,
                musicianName: row.musicianName,
                groupId: row.groupId,
                ensembleRole: row.ensembleRole,
              }))
            : [],
        ),
      }).filter((student) => student.musicianName.trim().length > 0);

      if (skipOrgAdmins) {
        const adminFlags = await Promise.all(
          audience.map(async (student) => {
            const musicianResult = await ensemble.getMusician(organizationId, student.musicianId);
            const userId = musicianResult.ok ? musicianResult.value.userId : null;
            if (!userId) {
              return false;
            }
            const roleResult = await identity.getMembershipAccessRole(organizationId, userId);
            return roleResult.ok && (roleResult.value === 'owner' || roleResult.value === 'admin');
          }),
        );
        audience = audience.filter((_, index) => !adminFlags[index]);
      }
      if (cancelled) {
        return;
      }

      const assignmentsResult =
        audience.length > 0
          ? await ensemble.listAssignmentsForMusicians(
              organizationId,
              audience.map((student) => student.musicianId),
            )
          : null;
      if (cancelled) {
        return;
      }
      if (!assignmentsResult || !assignmentsResult.ok) {
        // Sem público para conferir (ou sem como conferir aqui).
        setByKey({});
        setIsChecking(false);
        return;
      }

      const subjects = audience.map((student) => ({
        musicianId: student.musicianId,
        musicianName: student.musicianName,
        assignments: assignmentsResult.value
          .filter((assignment) => assignment.musicianId === student.musicianId)
          .map((assignment) => ({
            groupId: assignment.groupId,
            ensembleRole: assignment.ensembleRole,
            partId: assignment.partId,
          })),
      }));

      const pieceIds = [...new Set(currentItems.map((item) => item.pieceId))];
      const pieces = new Map<
        string,
        {
          piece: PieceDetail;
          canRelease: boolean;
          releases: PieceLessonRelease[] | undefined;
        } | null
      >();
      await Promise.all(
        pieceIds.map(async (pieceId) => {
          const pieceResult = await repertoire.getPiece(organizationId, pieceId);
          if (!pieceResult.ok) {
            pieces.set(pieceId, null);
            return;
          }
          const piece = pieceResult.value;
          if (!piece.gradualRelease.enabled) {
            pieces.set(pieceId, { piece, canRelease: false, releases: undefined });
            return;
          }
          const [releasesResult, stateResult] = await Promise.all([
            repertoire.listPieceLessonReleases(organizationId, pieceId),
            repertoire.getMyLessonReleaseState(organizationId, pieceId),
          ]);
          pieces.set(pieceId, {
            piece,
            canRelease: stateResult.ok && stateResult.value.canManage,
            releases: releasesResult.ok ? releasesResult.value : undefined,
          });
        }),
      );

      const fileIds = [
        ...new Set(
          currentItems.flatMap((item) =>
            pieces.get(item.pieceId)?.piece.gradualRelease.enabled
              ? item.excerpts.map((excerpt) => excerpt.pieceFileId)
              : [],
          ),
        ),
      ];
      const tocEntriesByFileId = new Map<string, PieceFileTocEntry[]>();
      await Promise.all(
        fileIds.map(async (fileId) => {
          const result = await repertoire.listPieceFileTocEntries(organizationId, fileId);
          tocEntriesByFileId.set(fileId, result.ok ? result.value : []);
        }),
      );
      if (cancelled) {
        return;
      }

      const next: Record<string, ExcerptAccessResult> = {};
      for (const item of currentItems) {
        const loaded = pieces.get(item.pieceId);
        if (!loaded) {
          continue;
        }
        next[item.key] = {
          piece: loaded.piece,
          canReleaseLessons: loaded.canRelease,
          blocked: musiciansBlockedFromExcerpts({
            piece: loaded.piece,
            excerpts: item.excerpts,
            groupSettingsById: groupSettings,
            musicians: subjects,
            tocEntriesByFileId,
            releases: loaded.releases,
          }),
        };
      }
      setByKey(next);
      setIsChecking(false);
    }

    void load();
    return () => {
      cancelled = true;
    };
    // `musicians` entra pela chave (musicianKey).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    checkCount,
    enabled,
    ensemble,
    groupKey,
    groupSettingsById,
    identity,
    itemKey,
    musicianKey,
    organizationId,
    repertoire,
    skipOrgAdmins,
  ]);

  const recheck = useCallback(() => setCheckCount((count) => count + 1), []);
  return { byKey, isChecking, recheck };
}
