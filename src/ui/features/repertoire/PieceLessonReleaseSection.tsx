import { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  LessonUnit,
  PieceDetail,
  PieceFileTocEntry,
  PieceLessonRelease,
  PieceLessonReleaseTarget,
} from '@/domain/repertoire';
import {
  buildLessonSequence,
  lessonKey,
  releaseMatchesTarget,
  summarizeLessonReleases,
} from '@/domain/repertoire';
import { useEnsemble, useRepertoire } from '@/ui/app/AppServicesContext';
import {
  IconCheck,
  IconChevronRight,
  IconLock,
  IconUnlock,
  IconUsers,
} from '@/ui/components/icons';
import { Modal } from '@/ui/components/Modal';
import { repertoireErrorMessage } from '@/ui/features/repertoire/repertoire-labels';
import { scrollContentEndPaddingClass } from '@/ui/layouts/OrgListPageLayout';

type PieceLessonReleaseSectionProps = {
  organizationId: string;
  piece: PieceDetail;
  online: boolean;
};

type StudentRow = {
  musicianId: string;
  name: string;
  groupIds: string[];
};

/** Quem recebe a liberação, com os grupos que também valem para ele. */
type ReleaseSubject = {
  key: string;
  name: string;
  target: PieceLessonReleaseTarget;
  /** Para alunos: grupos da obra de que ele faz parte. */
  groupIds: string[];
};

const cardClass = 'space-y-3 rounded-xl border border-border bg-surface p-4';

const releaseDateFormatter = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: '2-digit',
  year: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
});

function formatReleaseDate(iso: string): string {
  return releaseDateFormatter.format(new Date(iso));
}

function lessonPagesLabel(lesson: LessonUnit): string | null {
  if (lesson.startPage == null) {
    return null;
  }
  if (lesson.endPage == null) {
    return `p. ${lesson.startPage}+`;
  }
  if (lesson.endPage === lesson.startPage) {
    return `p. ${lesson.startPage}`;
  }
  return `p. ${lesson.startPage}–${lesson.endPage}`;
}

function subjectReleases(
  releases: readonly PieceLessonRelease[],
  subject: ReleaseSubject,
): { own: PieceLessonRelease[]; viaGroups: PieceLessonRelease[] } {
  const own = releases.filter((release) => releaseMatchesTarget(release, subject.target));
  const viaGroups = releases.filter(
    (release) => release.groupId !== null && subject.groupIds.includes(release.groupId),
  );
  return { own, viaGroups };
}

function SubjectRow({
  subject,
  lessons,
  releases,
  groupNameById,
  onOpen,
}: {
  subject: ReleaseSubject;
  lessons: LessonUnit[];
  releases: PieceLessonRelease[];
  groupNameById: Map<string, string>;
  onOpen: () => void;
}) {
  const { own, viaGroups } = subjectReleases(releases, subject);
  const summary = summarizeLessonReleases(lessons, [...own, ...viaGroups]);
  const ownKeys = new Set(own.map(lessonKey));
  const viaGroupOnly = new Set(
    viaGroups.map(lessonKey).filter((key) => !ownKeys.has(key)),
  ).size;
  const groupNames = subject.groupIds
    .map((groupId) => groupNameById.get(groupId))
    .filter(Boolean)
    .join(', ');
  const complete = summary.total > 0 && summary.released === summary.total;

  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        className="flex w-full items-center gap-3 rounded-lg bg-bg px-3 py-2.5 text-left hover:bg-surface-muted"
      >
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium text-text">{subject.name}</p>
          <p className="text-xs text-muted">
            <span className={complete ? 'font-medium text-primary' : 'font-medium text-text'}>
              {summary.released} de {summary.total} lições liberadas
            </span>
            {viaGroupOnly > 0 && ` · ${viaGroupOnly} pelo grupo ${groupNames}`}
          </p>
          <p className="text-xs text-muted">
            {summary.lastReleasedAt
              ? `Última liberação em ${formatReleaseDate(summary.lastReleasedAt)}`
              : 'Nenhuma lição liberada ainda'}
          </p>
        </div>
        <span className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-primary px-3 py-1.5 text-sm font-medium text-white">
          Liberar
          <IconChevronRight className="h-4 w-4" />
        </span>
      </button>
    </li>
  );
}

function LessonReleaseModal({
  subject,
  lessons,
  releases,
  groupNameById,
  online,
  busyKeys,
  onToggle,
  onReleaseAll,
  onClose,
  error,
}: {
  subject: ReleaseSubject | null;
  lessons: LessonUnit[];
  releases: PieceLessonRelease[];
  groupNameById: Map<string, string>;
  online: boolean;
  busyKeys: ReadonlySet<string>;
  onToggle: (subject: ReleaseSubject, lesson: LessonUnit, released: boolean) => void;
  onReleaseAll: (subject: ReleaseSubject, lessons: LessonUnit[]) => void;
  onClose: () => void;
  error: string | null;
}) {
  if (!subject) {
    return null;
  }

  const { own, viaGroups } = subjectReleases(releases, subject);
  const ownByKey = new Map(own.map((release) => [lessonKey(release), release]));
  const groupByKey = new Map<string, PieceLessonRelease>();
  for (const release of viaGroups) {
    const key = lessonKey(release);
    const current = groupByKey.get(key);
    if (!current || release.releasedAt < current.releasedAt) {
      groupByKey.set(key, release);
    }
  }
  const pending = lessons.filter((lesson) => {
    const key = lessonKey(lesson);
    return !ownByKey.has(key) && !groupByKey.has(key);
  });
  const releasingAll = busyKeys.has('all');

  return (
    <Modal open onClose={onClose} title={`Lições — ${subject.name}`}>
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-muted">Toque numa lição para liberar ou bloquear.</p>
          <button
            type="button"
            onClick={() => onReleaseAll(subject, pending)}
            disabled={!online || pending.length === 0 || releasingAll}
            className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-sm font-medium text-white disabled:opacity-50"
          >
            <IconUnlock className="h-4 w-4" />
            {pending.length === 0 ? 'Todas liberadas' : 'Liberar todas'}
          </button>
        </div>

        {!online && (
          <p className="text-sm text-muted">Conecte-se à internet para liberar lições.</p>
        )}
        {error && <p className="text-sm text-red-600">{error}</p>}

        <ol className="max-h-[60vh] space-y-1.5 overflow-y-auto">
          {lessons.map((lesson) => {
            const key = lessonKey(lesson);
            const ownRelease = ownByKey.get(key);
            const groupRelease = groupByKey.get(key);
            const released = Boolean(ownRelease || groupRelease);
            const lockedByGroup = !ownRelease && Boolean(groupRelease);
            const busy = busyKeys.has(key) || releasingAll;
            const pages = lessonPagesLabel(lesson);

            if (lockedByGroup && groupRelease) {
              const groupName = groupNameById.get(groupRelease.groupId ?? '') ?? 'grupo';
              return (
                <li key={key}>
                  <div
                    className="flex w-full items-center gap-3 rounded-lg bg-primary/5 px-3 py-2.5"
                    title={`Liberada para o grupo ${groupName}. Para bloquear, abra o grupo.`}
                  >
                    <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/20 text-primary">
                      <IconUsers className="h-4 w-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline gap-2">
                        <span className="shrink-0 text-sm text-muted">{lesson.index + 1}.</span>
                        <span className="truncate text-sm font-medium text-text">
                          {lesson.label}
                        </span>
                        {pages && <span className="shrink-0 text-xs text-muted">{pages}</span>}
                      </span>
                      <span className="block text-xs text-muted">
                        Liberada em {formatReleaseDate(groupRelease.releasedAt)}
                      </span>
                    </span>
                    <span className="shrink-0 rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">
                      {groupName}
                    </span>
                  </div>
                </li>
              );
            }

            const detail = ownRelease
              ? `Liberada em ${formatReleaseDate(ownRelease.releasedAt)}`
              : 'Bloqueada';

            return (
              <li key={key}>
                <button
                  type="button"
                  onClick={() => onToggle(subject, lesson, !released)}
                  disabled={!online || busy}
                  title={released ? 'Bloquear esta lição' : 'Liberar esta lição'}
                  className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-colors disabled:cursor-not-allowed ${
                    released ? 'bg-primary/10' : 'bg-bg hover:bg-surface-muted'
                  } ${busy ? 'opacity-60' : ''}`}
                >
                  <span
                    className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
                      released ? 'bg-primary text-white' : 'bg-surface text-muted'
                    }`}
                  >
                    {released ? <IconCheck className="h-4 w-4" /> : <IconLock className="h-4 w-4" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline gap-2">
                      <span className="shrink-0 text-sm text-muted">{lesson.index + 1}.</span>
                      <span className="truncate text-sm font-medium text-text">{lesson.label}</span>
                      {pages && <span className="shrink-0 text-xs text-muted">{pages}</span>}
                    </span>
                    <span
                      className={`block text-xs ${released ? 'text-primary' : 'text-muted'}`}
                    >
                      {detail}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </div>
    </Modal>
  );
}

export function PieceLessonReleaseSection({
  organizationId,
  piece,
  online,
}: PieceLessonReleaseSectionProps) {
  const repertoire = useRepertoire();
  const ensemble = useEnsemble();

  const [tocEntries, setTocEntries] = useState<PieceFileTocEntry[]>([]);
  const [releases, setReleases] = useState<PieceLessonRelease[]>([]);
  const [students, setStudents] = useState<StudentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyKeys, setBusyKeys] = useState<Set<string>>(new Set());
  const [openSubjectKey, setOpenSubjectKey] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setLoadError(null);

      const [tocResult, releasesResult, groupResults] = await Promise.all([
        repertoire.listPieceTocEntries(organizationId, piece.id),
        repertoire.listPieceLessonReleases(organizationId, piece.id),
        Promise.all(
          piece.groups.map(async (group) => ({
            groupId: group.id,
            result: await ensemble.listAssignmentsForGroup(organizationId, group.id),
          })),
        ),
      ]);
      if (cancelled) {
        return;
      }

      if (tocResult.ok) {
        setTocEntries(tocResult.value);
      }
      if (releasesResult.ok) {
        setReleases(releasesResult.value);
      } else {
        setLoadError(repertoireErrorMessage(releasesResult.error));
      }

      const byMusician = new Map<string, StudentRow>();
      for (const musician of piece.musicians) {
        byMusician.set(musician.id, {
          musicianId: musician.id,
          name: musician.fullName,
          groupIds: [],
        });
      }
      for (const { groupId, result } of groupResults) {
        if (!result.ok) {
          continue;
        }
        for (const assignment of result.value) {
          if (assignment.ensembleRole === 'teacher' || assignment.ensembleRole === 'conductor') {
            continue;
          }
          const row = byMusician.get(assignment.musicianId) ?? {
            musicianId: assignment.musicianId,
            name: assignment.musicianName,
            groupIds: [],
          };
          if (!row.groupIds.includes(groupId)) {
            row.groupIds.push(groupId);
          }
          byMusician.set(assignment.musicianId, row);
        }
      }
      setStudents(
        [...byMusician.values()].sort((left, right) => left.name.localeCompare(right.name)),
      );
      setLoading(false);
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [repertoire, ensemble, organizationId, piece.id, piece.groups, piece.musicians]);

  const lessons = useMemo(
    () => buildLessonSequence(piece.files, tocEntries),
    [piece.files, tocEntries],
  );

  const groupNameById = useMemo(
    () => new Map(piece.groups.map((group) => [group.id, group.name])),
    [piece.groups],
  );

  const groupSubjects = useMemo<ReleaseSubject[]>(
    () =>
      piece.groups.map((group) => ({
        key: `g:${group.id}`,
        name: group.name,
        target: { kind: 'group', groupId: group.id },
        groupIds: [],
      })),
    [piece.groups],
  );
  const studentSubjects = useMemo<ReleaseSubject[]>(
    () =>
      students.map((student) => ({
        key: `m:${student.musicianId}`,
        name: student.name,
        target: { kind: 'musician', musicianId: student.musicianId },
        groupIds: student.groupIds,
      })),
    [students],
  );
  const openSubject =
    [...groupSubjects, ...studentSubjects].find((subject) => subject.key === openSubjectKey) ??
    null;

  const setBusy = useCallback((key: string, busy: boolean) => {
    setBusyKeys((current) => {
      const next = new Set(current);
      if (busy) {
        next.add(key);
      } else {
        next.delete(key);
      }
      return next;
    });
  }, []);

  const handleToggle = useCallback(
    async (subject: ReleaseSubject, lesson: LessonUnit, release: boolean) => {
      const key = lessonKey(lesson);
      const ref = { pieceFileId: lesson.pieceFileId, tocEntryId: lesson.tocEntryId };
      setBusy(key, true);
      setActionError(null);

      if (release) {
        const result = await repertoire.releasePieceLessons(
          organizationId,
          piece.id,
          subject.target,
          [ref],
        );
        setBusy(key, false);
        if (!result.ok) {
          setActionError(repertoireErrorMessage(result.error));
          return;
        }
        setReleases((current) => [...current, ...result.value]);
        return;
      }

      const result = await repertoire.revokePieceLesson(
        organizationId,
        piece.id,
        subject.target,
        ref,
      );
      setBusy(key, false);
      if (!result.ok) {
        setActionError(repertoireErrorMessage(result.error));
        return;
      }
      setReleases((current) =>
        current.filter(
          (item) => !(releaseMatchesTarget(item, subject.target) && lessonKey(item) === key),
        ),
      );
    },
    [repertoire, organizationId, piece.id, setBusy],
  );

  const handleReleaseAll = useCallback(
    async (subject: ReleaseSubject, pending: LessonUnit[]) => {
      setBusy('all', true);
      setActionError(null);
      const result = await repertoire.releasePieceLessons(
        organizationId,
        piece.id,
        subject.target,
        pending.map((lesson) => ({
          pieceFileId: lesson.pieceFileId,
          tocEntryId: lesson.tocEntryId,
        })),
      );
      setBusy('all', false);
      if (!result.ok) {
        setActionError(repertoireErrorMessage(result.error));
        return;
      }
      setReleases((current) => [...current, ...result.value]);
    },
    [repertoire, organizationId, piece.id, setBusy],
  );

  const total = lessons.length;

  return (
    <div className={`min-h-0 flex-1 space-y-4 overflow-y-auto ${scrollContentEndPaddingClass}`}>
      {loading ? (
        <section className={cardClass}>
          <p className="text-sm text-muted">Carregando lições…</p>
        </section>
      ) : total === 0 ? (
        <section className={cardClass}>
          <h3 className="font-semibold text-text">Nenhuma lição encontrada</h3>
          <p className="text-sm text-muted">
            Adicione partituras na aba Arquivos ou configure o sumário do PDF no leitor (botão de
            sumário na barra de páginas). Cada entrada do sumário vira uma lição.
          </p>
        </section>
      ) : (
        <>
          {loadError && (
            <section className={cardClass}>
              <p className="text-sm text-red-600">{loadError}</p>
            </section>
          )}

          {groupSubjects.length > 0 && (
            <section className={cardClass}>
              <div className="space-y-1">
                <h3 className="font-semibold text-text">Grupos</h3>
                <p className="text-sm text-muted">
                  O que você libera para o grupo vale para todos os alunos dele.
                </p>
              </div>
              <ul className="space-y-2">
                {groupSubjects.map((subject) => (
                  <SubjectRow
                    key={subject.key}
                    subject={subject}
                    lessons={lessons}
                    releases={releases}
                    groupNameById={groupNameById}
                    onOpen={() => {
                      setActionError(null);
                      setOpenSubjectKey(subject.key);
                    }}
                  />
                ))}
              </ul>
            </section>
          )}

          <section className={cardClass}>
            <div className="space-y-1">
              <h3 className="font-semibold text-text">Alunos</h3>
              <p className="text-sm text-muted">
                Cada aluno vê as lições liberadas para ele e para os grupos dele.
              </p>
            </div>
            {studentSubjects.length === 0 ? (
              <p className="text-sm text-muted">
                Esta obra ainda não está visível para nenhum aluno. Defina quem vê a obra em
                Editar › Acesso.
              </p>
            ) : (
              <ul className="space-y-2">
                {studentSubjects.map((subject) => (
                  <SubjectRow
                    key={subject.key}
                    subject={subject}
                    lessons={lessons}
                    releases={releases}
                    groupNameById={groupNameById}
                    onOpen={() => {
                      setActionError(null);
                      setOpenSubjectKey(subject.key);
                    }}
                  />
                ))}
              </ul>
            )}
          </section>
        </>
      )}

      <LessonReleaseModal
        subject={openSubject}
        lessons={lessons}
        releases={releases}
        groupNameById={groupNameById}
        online={online}
        busyKeys={busyKeys}
        onToggle={(subject, lesson, release) => void handleToggle(subject, lesson, release)}
        onReleaseAll={(subject, pending) => void handleReleaseAll(subject, pending)}
        onClose={() => setOpenSubjectKey(null)}
        error={actionError}
      />
    </div>
  );
}
