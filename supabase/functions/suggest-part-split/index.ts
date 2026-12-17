// Suggests how to split a PDF that holds several parts (one after another) into
// one file per part, matching each range to the organization's parts and divisions.
//
// Request: POST with the user's JWT in `Authorization` and body `{ "pieceFileId": "<uuid>" }`.
// Responses:
//   200 { segments: { label, startPage, endPage, partId, partDivisionId }[], cached }
//       pages are 1-based indexes inside the PDF; partId null = no matching part.
//   400 { error: 'invalid_request' | 'not_a_pdf' }
//   401 { error: 'not_authenticated' }
//   403 { error: 'forbidden' | 'ai_disabled' }    -- only owners/admins change files
//   404 { error: 'not_found' }
//   413 { error: 'too_large' }
//   429 { error: 'rate_limited' | 'quota_exceeded' }
//   500 { error: 'not_configured' | 'ai_failed' | 'internal_error' }
//   503 { error: 'ai_busy' }
//
// Nothing is saved here: the client shows the ranges for review and cuts the PDF itself.
import {
  cacheKeyOf,
  downloadPdf,
  isOrgAdmin,
  jsonResponse,
  loadPdfFileRow,
  openAiRequest,
  readUuid,
  runAiAnalysis,
} from '../_shared/ai-analysis.ts';
import { generateJsonFromPdf } from '../_shared/gemini.ts';
import { loadPartOptions, type PartOption } from '../_shared/part-options.ts';

const MAX_SEGMENTS = 200;
const MAX_LABEL_LENGTH = 120;


export type SuggestedSegment = {
  label: string;
  startPage: number;
  endPage: number;
  partId: string | null;
  partDivisionId: string | null;
};

const RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    parts: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          printed_name: { type: 'string' },
          first_page: { type: 'integer' },
          last_page: { type: 'integer' },
          option_number: { type: 'integer' },
        },
        required: ['printed_name', 'first_page', 'last_page', 'option_number'],
        propertyOrdering: ['printed_name', 'first_page', 'last_page', 'option_number'],
      },
    },
  },
  required: ['parts'],
  propertyOrdering: ['parts'],
};

function buildPrompt(options: PartOption[]): string {
  const list = options.length
    ? options.map((option, index) => `${index + 1}. ${option.label}`).join('\n')
    : '(this ensemble has no parts registered: use 0 for every range)';
  return `This PDF holds the parts of one musical work, one after another (instrumental or vocal parts). It may also start with a cover or a full score (conductor's score).
Split it into consecutive page ranges, one per part, in reading order. A new part usually starts on a page whose top-left shows the instrument or voice name (e.g. "Flute 1", "Clarinet in Bb 2", "Violino II", "Soprano"), often with the title of the work repeated.
For each range:
- printed_name: the part name as printed, in the original language (e.g. "Clarinete em Si♭ 1"). Use "Grade" for a full score and "Capa" for a cover.
- first_page, last_page: 1-based page indexes inside this PDF file (not the printed page numbers).
- option_number: the number of the matching part in the list below, or 0 when none matches (cover, full score, an instrument this ensemble does not have). When the printed name says which player or desk (e.g. "Clarinet 2"), prefer the specific entry ("Clarinete › 2") over the general one. Transposition spellings ("in Bb", "em Si♭", "Sib") refer to the same instrument.
Cover every page exactly once, without gaps or overlaps.

Parts of this ensemble:
${list}`;
}

/** Validates the model output: ranges inside the document, in order, without overlaps. */
export function mapGeminiSegments(raw: unknown, options: PartOption[]): SuggestedSegment[] {
  const list =
    raw && typeof raw === 'object' && Array.isArray((raw as { parts?: unknown }).parts)
      ? ((raw as { parts: unknown[] }).parts as Record<string, unknown>[])
      : [];

  const candidates: SuggestedSegment[] = [];
  for (const item of list.slice(0, MAX_SEGMENTS)) {
    if (!item || typeof item !== 'object') {
      continue;
    }
    const start = typeof item.first_page === 'number' ? Math.trunc(item.first_page) : NaN;
    const end = typeof item.last_page === 'number' ? Math.trunc(item.last_page) : NaN;
    if (!Number.isFinite(start) || start < 1) {
      continue;
    }
    const label =
      typeof item.printed_name === 'string' ? item.printed_name.trim().slice(0, MAX_LABEL_LENGTH) : '';
    const optionNumber = typeof item.option_number === 'number' ? Math.trunc(item.option_number) : 0;
    const option = optionNumber >= 1 ? options[optionNumber - 1] : undefined;
    candidates.push({
      label: label || option?.label || `Páginas ${start}`,
      startPage: start,
      endPage: Number.isFinite(end) && end >= start ? end : start,
      partId: option?.partId ?? null,
      partDivisionId: option?.partDivisionId ?? null,
    });
  }

  candidates.sort((left, right) => left.startPage - right.startPage);
  const segments: SuggestedSegment[] = [];
  for (const candidate of candidates) {
    const previous = segments[segments.length - 1];
    if (previous && candidate.startPage <= previous.endPage) {
      // Overlap: keep the earlier range and start this one right after it.
      if (candidate.endPage <= previous.endPage) {
        continue;
      }
      candidate.startPage = previous.endPage + 1;
    }
    segments.push(candidate);
  }
  return segments;
}

Deno.serve(async (req) => {
  try {
    const ctx = await openAiRequest(req);
    if (ctx instanceof Response) {
      return ctx;
    }

    const pieceFileId = readUuid(ctx.body, 'pieceFileId');
    if (!pieceFileId) {
      return jsonResponse({ error: 'invalid_request' }, 400);
    }

    const file = await loadPdfFileRow(ctx.adminClient, pieceFileId);
    if (file instanceof Response) {
      return file;
    }
    if (!(await isOrgAdmin(ctx, file.organization_id))) {
      return jsonResponse({ error: 'forbidden' }, 403);
    }

    const options = await loadPartOptions(ctx.adminClient, file.organization_id);
    // The answer depends on the parts list: a new part means a fresh analysis.
    const inputKey = await cacheKeyOf(options);

    return await runAiAnalysis<SuggestedSegment[]>(ctx, {
      feature: 'suggest_part_split',
      file,
      inputKey,
      toBody: (segments, cached) => ({ segments, cached }),
      analyze: async (config) => {
        const pdf = await downloadPdf(ctx.adminClient, file);
        const output = await generateJsonFromPdf(
          config,
          pdf,
          buildPrompt(options),
          RESPONSE_SCHEMA,
          'suggest-part-split',
        );
        return { ...output, result: mapGeminiSegments(output.data, options) };
      },
    });
  } catch (error) {
    console.error('suggest-part-split', error instanceof Error ? error.message : error);
    return jsonResponse({ error: 'internal_error' }, 500);
  }
});
