import type { PieceFileNavigationShortcutRepository } from '@/application/ports/piece-file-navigation-shortcut-repository';
import { Result } from '@/domain/shared';

/** O leitor não cria mais atalhos; programas e setlists antigos ainda apontam para eles. */
export async function listPieceFileNavigationShortcuts(
  shortcutRepo: PieceFileNavigationShortcutRepository,
  organizationId: string,
  pieceFileId: string,
) {
  const shortcuts = await shortcutRepo.listForFile(organizationId, pieceFileId);
  return Result.ok(shortcuts);
}
