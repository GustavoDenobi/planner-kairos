import type { OfflineNavigationShortcutStore } from '@/application/ports/offline-navigation-shortcut-store';
import type { PieceFileNavigationShortcutRepository } from '@/application/ports/piece-file-navigation-shortcut-repository';
import type {
  CreatePdfNavigationShortcutInput,
  PdfNavigationShortcut,
  UpdatePdfNavigationShortcutInput,
} from '@/domain/repertoire';
import { resolveNavigationShortcutColor } from '@/domain/repertoire';
import { Result } from '@/domain/shared';
import { isBrowserOnline } from './file-cache-use-cases';

function toPdfNavigationShortcut(
  local: Omit<PdfNavigationShortcut, never> & { clientId?: string },
): PdfNavigationShortcut {
  return {
    id: local.id,
    organizationId: local.organizationId,
    pieceFileId: local.pieceFileId,
    label: local.label,
    color: resolveNavigationShortcutColor(local.color, local.sortOrder),
    sortOrder: local.sortOrder,
    targetPageNumber: local.targetPageNumber,
    targetX: local.targetX,
    targetY: local.targetY,
    anchorPageNumber: local.anchorPageNumber,
    anchorX: local.anchorX,
    anchorY: local.anchorY,
    authorUserId: local.authorUserId,
    createdAt: local.createdAt,
    updatedAt: local.updatedAt,
  };
}

export async function listNavigationShortcutsForReading(
  shortcutRepo: PieceFileNavigationShortcutRepository,
  shortcutStore: OfflineNavigationShortcutStore,
  organizationId: string,
  pieceFileId: string,
): Promise<Result<PdfNavigationShortcut[], string>> {
  if (isBrowserOnline()) {
    try {
      const serverShortcuts = await shortcutRepo.listForFile(organizationId, pieceFileId);
      for (const shortcut of serverShortcuts) {
        await shortcutStore.upsert({
          clientId: shortcut.id,
          ...shortcut,
          syncStatus: 'synced',
        });
      }
    } catch {
      /* Keep locally cached shortcuts when the server cannot be reached. */
    }
  }

  const local = await shortcutStore.listForFile(organizationId, pieceFileId);
  const pending = await shortcutStore.listPendingForFile(organizationId, pieceFileId);

  const tombstoneIds = new Set(
    (await shortcutStore.listOutbox())
      .filter((item) => item.op === 'shortcut_delete')
      .map((item) => {
        const payload = item.payload as { shortcutId: string; pieceFileId: string };
        return payload.pieceFileId === pieceFileId ? payload.shortcutId : null;
      })
      .filter((id): id is string => Boolean(id)),
  );

  const merged = new Map<string, PdfNavigationShortcut>();
  for (const item of local) {
    if (!tombstoneIds.has(item.id)) {
      merged.set(item.clientId, toPdfNavigationShortcut(item));
    }
  }
  for (const item of pending) {
    merged.set(item.clientId, toPdfNavigationShortcut(item));
  }

  return Result.ok(
    Array.from(merged.values()).sort((a, b) => a.sortOrder - b.sortOrder),
  );
}

/** Envia o que foi gravado sem internet antes de os atalhos saírem do leitor. */
export async function syncPendingNavigationShortcutChanges(
  shortcutRepo: PieceFileNavigationShortcutRepository,
  shortcutStore: OfflineNavigationShortcutStore,
): Promise<{ synced: number; failed: number }> {
  if (!isBrowserOnline()) {
    return { synced: 0, failed: 0 };
  }

  const outbox = await shortcutStore.listOutbox();
  let synced = 0;
  let failed = 0;

  for (const item of outbox) {
    try {
      if (item.op === 'shortcut_create') {
        const payload = item.payload as {
          clientId: string;
          organizationId: string;
          authorUserId: string;
          input: CreatePdfNavigationShortcutInput;
        };
        const created = await shortcutRepo.create(
          payload.organizationId,
          payload.authorUserId,
          payload.input,
        );
        await shortcutStore.replaceClientId(
          payload.clientId,
          created.id,
          created.updatedAt,
        );
        await shortcutStore.removeOutbox(item.id);
        synced += 1;
      } else if (item.op === 'shortcut_update') {
        const payload = item.payload as {
          organizationId: string;
          pieceFileId: string;
          shortcutId: string;
          input: UpdatePdfNavigationShortcutInput;
        };
        const updated = await shortcutRepo.update(
          payload.organizationId,
          payload.pieceFileId,
          payload.shortcutId,
          payload.input,
        );
        if (updated) {
          await shortcutStore.upsert({
            clientId: updated.id,
            ...updated,
            syncStatus: 'synced',
          });
          await shortcutStore.removeOutbox(item.id);
          synced += 1;
        } else {
          failed += 1;
        }
      } else if (item.op === 'shortcut_delete') {
        const payload = item.payload as {
          organizationId: string;
          pieceFileId: string;
          shortcutId: string;
        };
        await shortcutRepo.remove(
          payload.organizationId,
          payload.pieceFileId,
          payload.shortcutId,
        );
        await shortcutStore.removeOutbox(item.id);
        synced += 1;
      } else if (item.op === 'shortcut_reorder') {
        const payload = item.payload as {
          organizationId: string;
          pieceFileId: string;
          orderedIds: string[];
        };
        if (payload.orderedIds.length > 0) {
          await shortcutRepo.reorder(
            payload.organizationId,
            payload.pieceFileId,
            payload.orderedIds,
          );
        }
        await shortcutStore.removeOutbox(item.id);
        synced += 1;
      }
    } catch {
      await shortcutStore.incrementOutboxRetry(item.id);
      failed += 1;
    }
  }

  return { synced, failed };
}
