import {
  EMPTY_MEASURE_LAYOUT,
  mergeMeasureLayouts,
  sameMeasureLayout,
  type MeasureLayout,
} from '@kairos/reader/measures/layout';
import type {
  LocalMeasureLayout,
  OfflineMeasureLayoutStore,
} from '@/application/ports/offline-measure-layout-store';
import type {
  PieceFileMeasureLayoutRepository,
  SharedMeasureLayout,
} from '@/application/ports/piece-file-measure-layout-repository';
import { Result } from '@/domain/shared';
import { isBrowserOnline } from './file-cache-use-cases';

/** Vezes que o envio junta mudanças de outra pessoa antes de deixar para depois. */
const MAX_CONFLICTS = 5;

type SendOutcome = 'sent' | 'pending' | 'forbidden';

/** Uma partitura por vez: ler, juntar e gravar a cópia não pode se intercalar. */
const queues = new Map<string, Promise<unknown>>();

function inOrder<T>(key: string, task: () => Promise<T>): Promise<T> {
  const previous = queues.get(key) ?? Promise.resolve();
  const next = previous.then(task, task);
  queues.set(key, next);
  const release = () => {
    if (queues.get(key) === next) queues.delete(key);
  };
  next.then(release, release);
  return next;
}

/** Traz a versão do servidor para a cópia, mantendo o que ainda não foi enviado. */
async function takeServerVersion(
  store: OfflineMeasureLayoutStore,
  organizationId: string,
  pieceFileId: string,
  server: SharedMeasureLayout,
): Promise<LocalMeasureLayout> {
  const local = await store.get(pieceFileId);
  if (local && local.revision > server.revision) return local;
  const layout = local?.pending
    ? mergeMeasureLayouts(local.base, local.layout, server.layout)
    : server.layout;
  const record: LocalMeasureLayout = {
    pieceFileId,
    organizationId,
    layout,
    base: server.layout,
    revision: server.revision,
    pending: Boolean(local?.pending) && !sameMeasureLayout(layout, server.layout),
  };
  await store.put(record);
  return record;
}

/** Envia o que está na cópia; quem edita não espera a rede. */
function sendPending(
  repo: PieceFileMeasureLayoutRepository,
  store: OfflineMeasureLayoutStore,
  pieceFileId: string,
): Promise<SendOutcome> {
  return inOrder(`send:${pieceFileId}`, async () => {
    let conflicts = 0;
    for (;;) {
      const sent = await store.get(pieceFileId);
      if (!sent?.pending) return 'sent';
      if (!isBrowserOnline()) return 'pending';
      const { organizationId, layout } = sent;
      let result;
      try {
        result = await repo.save(organizationId, pieceFileId, layout, sent.revision);
      } catch {
        return 'pending';
      }
      if (result.status === 'saved') {
        const { revision } = result;
        await inOrder(pieceFileId, async () => {
          const now = await store.get(pieceFileId);
          // Já chegou uma versão ainda mais nova: ela inclui este envio.
          if (!now || now.revision > revision) return;
          // Mudou de novo durante o envio: o que falta segue na próxima volta.
          const pending = !sameMeasureLayout(now.layout, layout);
          await store.put({ ...now, base: layout, revision, pending });
        });
      } else if (result.status === 'conflict') {
        const { current } = result;
        await inOrder(pieceFileId, async () => {
          if (current.revision > 0) {
            await takeServerVersion(store, organizationId, pieceFileId, current);
            return;
          }
          // O servidor não tem mais nada deste arquivo: a cópia vai como nova.
          const now = await store.get(pieceFileId);
          if (now) await store.put({ ...now, revision: 0 });
        });
        conflicts += 1;
        if (conflicts >= MAX_CONFLICTS) return 'pending';
      } else {
        // Sem permissão, insistir não adianta: volta ao que o servidor tinha.
        await inOrder(pieceFileId, async () => {
          const now = await store.get(pieceFileId);
          if (now) await store.put({ ...now, layout: now.base, pending: false });
        });
        return 'forbidden';
      }
    }
  });
}

/** Guarda a versão do servidor no aparelho; sem resposta, a cópia fica como está. */
export async function cacheMeasureLayout(
  repo: PieceFileMeasureLayoutRepository,
  store: OfflineMeasureLayoutStore,
  organizationId: string,
  pieceFileId: string,
): Promise<void> {
  try {
    const server = await repo.get(organizationId, pieceFileId);
    await inOrder(pieceFileId, () =>
      takeServerVersion(store, organizationId, pieceFileId, server),
    );
  } catch {
    /* A partitura abre com a cópia, ou sem os compassos. */
  }
}

export async function getMeasureLayoutForReading(
  repo: PieceFileMeasureLayoutRepository,
  store: OfflineMeasureLayoutStore,
  organizationId: string,
  pieceFileId: string,
): Promise<MeasureLayout> {
  if (isBrowserOnline()) {
    await cacheMeasureLayout(repo, store, organizationId, pieceFileId);
  }
  try {
    const local = await store.get(pieceFileId);
    if (local?.pending) void sendPending(repo, store, pieceFileId);
    return local?.layout ?? EMPTY_MEASURE_LAYOUT;
  } catch {
    return EMPTY_MEASURE_LAYOUT;
  }
}

/**
 * Guarda uma mudança feita na partitura (de `previous` para `next`) e tenta
 * enviá-la. A tela pode estar atrás da cópia, que já juntou mudanças de outra
 * pessoa: por isso vem o que mudou, e não só o resultado.
 *
 * Sem conexão dá certo: vai depois. `forbidden`: foi desfeita.
 */
export async function saveMeasureLayoutChange(
  repo: PieceFileMeasureLayoutRepository,
  store: OfflineMeasureLayoutStore,
  organizationId: string,
  pieceFileId: string,
  previous: MeasureLayout,
  next: MeasureLayout,
): Promise<Result<void, 'forbidden' | 'not_stored'>> {
  try {
    await inOrder(pieceFileId, async () => {
      const local = await store.get(pieceFileId);
      const base = local?.base ?? EMPTY_MEASURE_LAYOUT;
      const layout = mergeMeasureLayouts(previous, next, local?.layout ?? EMPTY_MEASURE_LAYOUT);
      await store.put({
        pieceFileId,
        organizationId,
        layout,
        base,
        revision: local?.revision ?? 0,
        pending: !sameMeasureLayout(layout, base),
      });
    });
    const outcome = await sendPending(repo, store, pieceFileId);
    return outcome === 'forbidden' ? Result.fail('forbidden') : Result.ok(undefined);
  } catch {
    return Result.fail('not_stored');
  }
}

export async function syncPendingMeasureLayouts(
  repo: PieceFileMeasureLayoutRepository,
  store: OfflineMeasureLayoutStore,
): Promise<{ synced: number; failed: number }> {
  let synced = 0;
  let failed = 0;
  if (!isBrowserOnline()) return { synced, failed };
  for (const { pieceFileId } of await store.listPending()) {
    if ((await sendPending(repo, store, pieceFileId)) === 'sent') synced += 1;
    else failed += 1;
  }
  return { synced, failed };
}
