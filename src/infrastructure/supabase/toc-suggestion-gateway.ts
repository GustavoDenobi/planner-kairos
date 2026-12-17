import type {
  SuggestedTocEntry,
  TocSuggestionError,
  TocSuggestionGateway,
} from '@/application/ports';
import { Result } from '@/domain/shared';
import { aiErrorFromBody, invokeAiFunction } from './ai-function-client';

function unitOrNull(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1
    ? value
    : null;
}

export function mapTocSuggestionResponse(
  body: unknown,
): Result<SuggestedTocEntry[], TocSuggestionError> {
  const record = body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
  if (!Array.isArray(record.lessons)) {
    return Result.fail(aiErrorFromBody(body));
  }

  const entries: SuggestedTocEntry[] = [];
  for (const item of record.lessons) {
    if (!item || typeof item !== 'object') {
      continue;
    }
    const lesson = item as Record<string, unknown>;
    const label = typeof lesson.label === 'string' ? lesson.label.trim() : '';
    const pageNumber = lesson.pageNumber;
    if (!label || typeof pageNumber !== 'number' || !Number.isInteger(pageNumber) || pageNumber < 1) {
      continue;
    }
    const targetX = unitOrNull(lesson.targetX);
    const targetY = unitOrNull(lesson.targetY);
    entries.push({
      label,
      lessonNumber: typeof lesson.lessonNumber === 'number' ? lesson.lessonNumber : null,
      pageNumber,
      targetX: targetX === null || targetY === null ? null : targetX,
      targetY: targetX === null || targetY === null ? null : targetY,
    });
  }
  return Result.ok(entries);
}

export function createTocSuggestionGateway(): TocSuggestionGateway {
  return {
    async suggestForFile(pieceFileId) {
      try {
        return mapTocSuggestionResponse(await invokeAiFunction('suggest-toc', { pieceFileId }));
      } catch {
        return Result.fail('suggestion_failed');
      }
    },
  };
}
