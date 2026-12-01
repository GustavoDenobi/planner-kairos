import { useEffect, useState } from 'react';
import type { LessonGate, PieceDetail } from '@/domain/repertoire';
import { buildLessonGate, buildLessonSequence } from '@/domain/repertoire';
import { useRepertoire } from '@/ui/app/AppServicesContext';

/**
 * Bloqueio de lições (liberação gradual) para o usuário atual.
 *
 * `gate` é null quando o usuário vê tudo: obra sem liberação gradual, admin,
 * ou professor/regente de um grupo da obra. Offline, usa o último estado
 * conhecido (localStorage).
 */

type CachedGate = { enabled: boolean; gate: LessonGate | null };

function cacheKey(userId: string, pieceId: string) {
  return `kairos:lesson-gate:v2:${userId}:${pieceId}`;
}

function readCache(userId: string | null, pieceId: string): CachedGate | null {
  if (!userId) {
    return null;
  }
  try {
    const raw = localStorage.getItem(cacheKey(userId, pieceId));
    return raw ? (JSON.parse(raw) as CachedGate) : null;
  } catch {
    return null;
  }
}

function writeCache(userId: string | null, pieceId: string, value: CachedGate) {
  if (!userId) {
    return;
  }
  try {
    localStorage.setItem(cacheKey(userId, pieceId), JSON.stringify(value));
  } catch {
    // Sem espaço ou modo privado: segue sem cache.
  }
}

export type PieceLessonGateState = {
  gate: LessonGate | null;
  ready: boolean;
};

export function usePieceLessonGate(input: {
  organizationId: string | null;
  pieceId: string | null;
  piece: Pick<PieceDetail, 'id' | 'files' | 'gradualRelease'> | null;
  isAdmin: boolean;
  userId: string | null;
  online: boolean;
  reloadKey?: number;
}): PieceLessonGateState {
  const repertoire = useRepertoire();
  const { organizationId, pieceId, piece, isAdmin, userId, online, reloadKey } = input;
  const [state, setState] = useState<PieceLessonGateState>({ gate: null, ready: false });

  useEffect(() => {
    let cancelled = false;

    async function load() {
      if (!pieceId || !organizationId) {
        setState({ gate: null, ready: false });
        return;
      }
      if (isAdmin) {
        setState({ gate: null, ready: true });
        return;
      }

      const cached = readCache(userId, pieceId);

      if (!online || !piece || piece.id !== pieceId) {
        // Sem a obra carregada (offline): último estado conhecido.
        if (!online || cached) {
          setState({ gate: cached?.gate ?? null, ready: true });
        }
        return;
      }

      if (!piece.gradualRelease.enabled) {
        writeCache(userId, pieceId, { enabled: false, gate: null });
        setState({ gate: null, ready: true });
        return;
      }

      const [releaseState, tocResult] = await Promise.all([
        repertoire.getMyLessonReleaseState(organizationId, pieceId),
        repertoire.listPieceTocEntries(organizationId, pieceId),
      ]);
      if (cancelled) {
        return;
      }

      if (!releaseState.ok || !tocResult.ok) {
        setState({ gate: cached?.gate ?? null, ready: true });
        return;
      }

      if (releaseState.value.canManage) {
        writeCache(userId, pieceId, { enabled: true, gate: null });
        setState({ gate: null, ready: true });
        return;
      }

      const gate: LessonGate = buildLessonGate(
        buildLessonSequence(piece.files, tocResult.value),
        releaseState.value.releases,
      );
      writeCache(userId, pieceId, { enabled: true, gate });
      setState({ gate, ready: true });
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [repertoire, organizationId, pieceId, piece, isAdmin, userId, online, reloadKey]);

  return state;
}
