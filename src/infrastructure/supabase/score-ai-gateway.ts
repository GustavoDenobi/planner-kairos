import type { AiSuggestionError, ScoreAiGateway } from '@/application/ports';
import type { PartNameMatch, PartSplitSegment, SuggestedPieceDetails } from '@/domain/repertoire';
import { Result } from '@/domain/shared';
import { aiErrorFromBody, invokeAiFunction } from './ai-function-client';

function textOrNull(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const text = value.trim();
  return text ? text : null;
}

function idOrNull(value: unknown): string | null {
  return typeof value === 'string' && value ? value : null;
}

function stringList(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string' && item.trim() !== '').map((item) => item.trim())
    : [];
}

export function mapPartSplitResponse(body: unknown): Result<PartSplitSegment[], AiSuggestionError> {
  const record = body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
  if (!Array.isArray(record.segments)) {
    return Result.fail(aiErrorFromBody(body));
  }
  const segments: PartSplitSegment[] = [];
  for (const item of record.segments) {
    if (!item || typeof item !== 'object') {
      continue;
    }
    const segment = item as Record<string, unknown>;
    const startPage = segment.startPage;
    const endPage = segment.endPage;
    if (
      typeof startPage !== 'number' ||
      !Number.isInteger(startPage) ||
      startPage < 1 ||
      typeof endPage !== 'number' ||
      !Number.isInteger(endPage)
    ) {
      continue;
    }
    const partId = idOrNull(segment.partId);
    segments.push({
      label: textOrNull(segment.label) ?? `Páginas ${startPage}–${endPage}`,
      startPage,
      endPage: Math.max(endPage, startPage),
      partId,
      partDivisionId: partId ? idOrNull(segment.partDivisionId) : null,
    });
  }
  return Result.ok(segments);
}

export function mapPieceDetailsResponse(
  body: unknown,
): Result<SuggestedPieceDetails, AiSuggestionError> {
  const record = body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
  const details = record.details;
  if (!details || typeof details !== 'object') {
    return Result.fail(aiErrorFromBody(body));
  }
  const raw = details as Record<string, unknown>;
  return Result.ok({
    title: textOrNull(raw.title),
    composer: textOrNull(raw.composer),
    arranger: textOrNull(raw.arranger),
    aliases: stringList(raw.aliases),
    instrumentation: textOrNull(raw.instrumentation),
    key: textOrNull(raw.key),
    tempo: textOrNull(raw.tempo),
    duration: textOrNull(raw.duration),
    categoryId: idOrNull(raw.categoryId),
    themeIds: stringList(raw.themeIds),
  });
}

export function mapFilePartResponse(
  body: unknown,
): Result<PartNameMatch | null, AiSuggestionError> {
  const record = body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
  if (!('part' in record)) {
    return Result.fail(aiErrorFromBody(body));
  }
  const part = record.part && typeof record.part === 'object' ? (record.part as Record<string, unknown>) : null;
  const partId = idOrNull(part?.partId);
  return Result.ok(partId ? { partId, partDivisionId: idOrNull(part?.partDivisionId) } : null);
}

async function blobToBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = '';
  const chunk = 0x8000;
  for (let index = 0; index < bytes.length; index += chunk) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunk));
  }
  return btoa(binary);
}

export function createScoreAiGateway(): ScoreAiGateway {
  return {
    async suggestPartSplit(pieceFileId) {
      try {
        return mapPartSplitResponse(await invokeAiFunction('suggest-part-split', { pieceFileId }));
      } catch {
        return Result.fail('suggestion_failed');
      }
    },
    async suggestPieceDetails(pieceFileId) {
      try {
        return mapPieceDetailsResponse(
          await invokeAiFunction('suggest-piece-details', { pieceFileId }),
        );
      } catch {
        return Result.fail('suggestion_failed');
      }
    },
    async suggestFilePart(organizationId, firstPagePdf, contentHash) {
      try {
        return mapFilePartResponse(
          await invokeAiFunction('suggest-file-part', {
            organizationId,
            contentHash,
            firstPagePdf: await blobToBase64(firstPagePdf),
          }),
        );
      } catch {
        return Result.fail('suggestion_failed');
      }
    },
  };
}
