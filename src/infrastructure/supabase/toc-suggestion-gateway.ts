import type {
  SuggestedTocEntry,
  TocSuggestionError,
  TocSuggestionGateway,
} from '@/application/ports';
import { Result } from '@/domain/shared';
import { supabase } from './client';

const KNOWN_ERRORS: readonly TocSuggestionError[] = [
  'forbidden',
  'not_found',
  'not_a_pdf',
  'too_large',
  'rate_limited',
  'ai_busy',
  'not_configured',
  'not_authenticated',
];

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
    const code = KNOWN_ERRORS.find((known) => known === record.error) ?? 'suggestion_failed';
    return Result.fail(code);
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

/** Lê o corpo JSON de uma resposta não-2xx da edge function (FunctionsHttpError.context). */
async function readErrorBody(error: unknown): Promise<unknown> {
  const context = (error as { context?: unknown } | null)?.context;
  if (context instanceof Response) {
    try {
      return await context.clone().json();
    } catch {
      return null;
    }
  }
  return null;
}

async function invokeSuggestToc(
  pieceFileId: string,
): Promise<Result<SuggestedTocEntry[], TocSuggestionError>> {
  const { data, error } = await supabase.functions.invoke('suggest-toc', {
    body: { pieceFileId },
  });
  if (error) {
    return mapTocSuggestionResponse(await readErrorBody(error));
  }
  return mapTocSuggestionResponse(data);
}

export function createTocSuggestionGateway(): TocSuggestionGateway {
  return {
    async suggestForFile(pieceFileId) {
      try {
        const result = await invokeSuggestToc(pieceFileId);
        if (result.ok || result.error !== 'not_authenticated') {
          return result;
        }
        // Token ainda válido, mas sessão encerrada no servidor: renova e tenta
        // uma vez. Se a renovação falhar, o supabase-js encerra a sessão local
        // e o app volta para o login.
        const { data: refreshed, error: refreshError } = await supabase.auth.refreshSession();
        if (refreshError || !refreshed.session) {
          return result;
        }
        return await invokeSuggestToc(pieceFileId);
      } catch {
        return Result.fail('suggestion_failed');
      }
    },
  };
}
