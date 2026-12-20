import type { EventRepository } from '@/application/ports/event-repository';
import type { PieceEventHistory } from '@/domain/agenda';
import { Result } from '@/domain/shared';

export async function getPieceEventHistory(
  eventRepo: EventRepository,
  organizationId: string,
  pieceId: string,
) {
  try {
    const history: PieceEventHistory = await eventRepo.getPieceEventHistory(
      organizationId,
      pieceId,
    );
    return Result.ok(history);
  } catch {
    return Result.fail('load_failed');
  }
}
