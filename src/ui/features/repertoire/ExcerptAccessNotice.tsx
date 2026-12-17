import { useState } from 'react';
import type { ExcerptBlockedMusician } from '@/domain/repertoire';
import { useRepertoire } from '@/ui/app/AppServicesContext';
import type { ExcerptAccessResult } from '@/ui/features/repertoire/useExcerptAccessCheck';

type ExcerptAccessNoticeProps = {
  organizationId: string;
  result: ExcerptAccessResult | undefined;
  /** Administrador da organização: só ele muda o público da obra. */
  isAdmin: boolean;
  /** Público do evento ou da tarefa: entra no público da obra ao compartilhar. */
  audienceGroupIds: string[];
  audienceMusicianIds: string[];
  /** "alunos" na tarefa e na aula, "músicos" nos demais eventos. */
  people?: 'alunos' | 'músicos';
  /** O que acontece se ninguém corrigir: completa a frase "e não conseguiria(m) …". */
  consequence: string;
  /** Chamado depois de compartilhar ou liberar, para conferir de novo. */
  onChanged: () => void;
  disabled?: boolean;
};

const actionButtonClass =
  'rounded-lg bg-primary px-3 py-1.5 text-sm font-medium text-white shadow-sm hover:opacity-90 disabled:opacity-50';

function unique(ids: string[]): string[] {
  return [...new Set(ids)];
}

function NameList({ musicians }: { musicians: ExcerptBlockedMusician[] }) {
  return (
    <ul className="list-disc space-y-0.5 pl-5">
      {musicians.map((musician) => (
        <li key={musician.musicianId}>
          {musician.musicianName}
          {musician.lessons.length > 0 ? (
            <span className="opacity-75">
              {' '}
              ({musician.lessons.map((lesson) => lesson.label).join(', ')})
            </span>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

/**
 * Quem não chegaria aos trechos escolhidos, com a correção ali mesmo:
 * compartilhar a obra (administradores) ou liberar as lições (quem gerencia a
 * liberação gradual da obra). Mesma experiência na programação do evento e na
 * tarefa de estudo.
 */
export function ExcerptAccessNotice({
  organizationId,
  result,
  isAdmin,
  audienceGroupIds,
  audienceMusicianIds,
  people = 'alunos',
  consequence,
  onChanged,
  disabled = false,
}: ExcerptAccessNoticeProps) {
  const repertoire = useRepertoire();
  const [busy, setBusy] = useState<'share' | 'release' | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!result || result.blocked.length === 0) {
    return null;
  }
  const { piece, blocked } = result;
  const notShared = blocked.filter((musician) => musician.reason === 'not_shared');
  const otherPart = blocked.filter((musician) => musician.reason === 'other_part');
  const locked = blocked.filter((musician) => musician.reason === 'lesson_locked');
  const singular = people === 'alunos' ? 'aluno' : 'músico';

  async function share() {
    setBusy('share');
    setError(null);
    // Os grupos do público entram no público da obra; dos indicados um a um,
    // só os que estão sem acesso.
    const directBlocked = notShared
      .map((musician) => musician.musicianId)
      .filter((musicianId) => audienceMusicianIds.includes(musicianId));
    const shareResult = await repertoire.updatePieceAccess(organizationId, piece.id, {
      groupIds: unique([...piece.groups.map((group) => group.id), ...audienceGroupIds]),
      musicianIds: unique([...piece.musicians.map((musician) => musician.id), ...directBlocked]),
      fileAccessScope: piece.fileAccessScope,
      allowFileDownload: piece.allowFileDownload,
      audioAccessScope: piece.audioAccessScope,
      audioAllowDownload: piece.audioAllowDownload,
    });
    setBusy(null);
    if (!shareResult.ok) {
      setError('Não foi possível compartilhar a obra. Tente de novo.');
      return;
    }
    onChanged();
  }

  async function release() {
    setBusy('release');
    setError(null);
    const results = await Promise.all(
      locked.map((musician) =>
        repertoire.releasePieceLessons(
          organizationId,
          piece.id,
          { kind: 'musician', musicianId: musician.musicianId },
          musician.lessons.map((lesson) => ({
            pieceFileId: lesson.pieceFileId,
            tocEntryId: lesson.tocEntryId,
          })),
        ),
      ),
    );
    setBusy(null);
    if (results.some((item) => !item.ok)) {
      setError('Não foi possível liberar as lições para todos. Tente de novo.');
    }
    onChanged();
  }

  return (
    <div className="space-y-3 rounded-lg bg-amber-50 px-3 py-3 text-sm text-amber-950 dark:bg-amber-950/40 dark:text-amber-100">
      {notShared.length > 0 ? (
        <div className="space-y-2">
          <p>
            {notShared.length === 1
              ? `A obra não foi compartilhada com este ${singular}, que não conseguiria ${consequence}:`
              : `A obra não foi compartilhada com estes ${people}, que não conseguiriam ${consequence}:`}
          </p>
          <NameList musicians={notShared} />
          {isAdmin ? (
            <button
              type="button"
              onClick={() => void share()}
              disabled={disabled || busy !== null}
              className={actionButtonClass}
            >
              {busy === 'share'
                ? 'Compartilhando…'
                : notShared.length === 1
                  ? `Compartilhar a obra com este ${singular}`
                  : `Compartilhar a obra com estes ${people}`}
            </button>
          ) : (
            <p>Peça a um administrador da organização para compartilhar a obra.</p>
          )}
        </div>
      ) : null}

      {otherPart.length > 0 ? (
        <div className="space-y-2">
          <p>
            {otherPart.length === 1
              ? `A obra foi compartilhada com este ${singular}, mas a partitura não é da parte dele:`
              : `A obra foi compartilhada com estes ${people}, mas a partitura não é da parte deles:`}
          </p>
          <NameList musicians={otherPart} />
          <p>
            Escolha a partitura da parte de cada um, ou marque a parte na partitura pela página da
            obra.
          </p>
        </div>
      ) : null}

      {locked.length > 0 ? (
        <div className="space-y-2">
          <p>
            {locked.length === 1
              ? `A lição deste trecho ainda não foi liberada para este ${singular}:`
              : `A lição deste trecho ainda não foi liberada para estes ${people}:`}
          </p>
          <NameList musicians={locked} />
          {result.canReleaseLessons ? (
            <button
              type="button"
              onClick={() => void release()}
              disabled={disabled || busy !== null}
              className={actionButtonClass}
            >
              {busy === 'release' ? 'Liberando…' : 'Liberar a lição'}
            </button>
          ) : (
            <p>Peça a quem gerencia as lições da obra para liberar, ou escolha outro trecho.</p>
          )}
        </div>
      ) : null}

      {error ? <p className="font-medium text-red-700 dark:text-red-300">{error}</p> : null}
    </div>
  );
}
