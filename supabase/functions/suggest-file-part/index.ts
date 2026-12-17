// Suggests which part (instrument or voice) a score belongs to, from its first page.
// Used in the upload list, before the file is stored: the client sends only the
// first page as a small PDF, plus the SHA-256 of the whole file for the cache.
//
// Request: POST with the user's JWT in `Authorization` and body
//   { "organizationId": "<uuid>", "contentHash": "<sha256 hex>", "firstPagePdf": "<base64>" }
// Responses:
//   200 { part: { partId, partDivisionId, printedName } | null, cached }
//       part null = the page names no part of this ensemble (cover, full score...).
//   400 { error: 'invalid_request' | 'too_large' }
//   401 { error: 'not_authenticated' }
//   403 { error: 'forbidden' | 'ai_disabled' }    -- only owners/admins upload files
//   429 { error: 'rate_limited' | 'quota_exceeded' }
//   500 { error: 'not_configured' | 'ai_failed' | 'internal_error' }
//   503 { error: 'ai_busy' }
import {
  cacheKeyOf,
  isOrgAdmin,
  jsonResponse,
  openAiRequest,
  readUuid,
  runAiAnalysis,
} from '../_shared/ai-analysis.ts';
import { generateJsonFromPdf } from '../_shared/gemini.ts';
import { loadPartOptions, numberedPartOptions, type PartOption } from '../_shared/part-options.ts';

/** One page is enough; a scanned page rarely passes a few MB. */
const MAX_PAGE_BYTES = 8 * 1024 * 1024;
const MAX_LABEL_LENGTH = 120;

export type SuggestedFilePart = {
  partId: string;
  partDivisionId: string | null;
  printedName: string | null;
} | null;

const RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    printed_name: { type: 'string' },
    option_number: { type: 'integer' },
  },
  required: ['printed_name', 'option_number'],
  propertyOrdering: ['printed_name', 'option_number'],
};

function buildPrompt(options: PartOption[]): string {
  return `This is the first page of one part of a musical work (an instrumental or vocal part), or possibly a cover or a full score.
Find the instrument or voice name printed on it, usually at the top-left (e.g. "Flute 1", "Clarinet in Bb 2", "Violino II", "Soprano").
- printed_name: the part name as printed, in the original language; empty when there is none.
- option_number: the number of the matching part in the list below, or 0 when none matches (cover, full score, an instrument this ensemble does not have). When the page says which player or desk (e.g. "Clarinet 2"), prefer the specific entry ("Clarinete › 2") over the general one. Transposition spellings ("in Bb", "em Si♭", "Sib") refer to the same instrument.

Parts of this ensemble:
${numberedPartOptions(options)}`;
}

/** Validates the model output: only parts that were offered. */
export function mapGeminiFilePart(raw: unknown, options: PartOption[]): SuggestedFilePart {
  const record = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const number = typeof record.option_number === 'number' ? Math.trunc(record.option_number) : 0;
  const option = number >= 1 ? options[number - 1] : undefined;
  if (!option) {
    return null;
  }
  const printed =
    typeof record.printed_name === 'string'
      ? record.printed_name.replace(/\s+/g, ' ').trim().slice(0, MAX_LABEL_LENGTH)
      : '';
  return {
    partId: option.partId,
    partDivisionId: option.partDivisionId,
    printedName: printed || null,
  };
}

function fromBase64(value: string): Uint8Array<ArrayBuffer> | null {
  try {
    const binary = atob(value);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) {
      bytes[index] = binary.charCodeAt(index);
    }
    return bytes;
  } catch {
    return null;
  }
}

Deno.serve(async (req) => {
  try {
    const ctx = await openAiRequest(req);
    if (ctx instanceof Response) {
      return ctx;
    }

    const organizationId = readUuid(ctx.body, 'organizationId');
    const contentHash =
      typeof ctx.body.contentHash === 'string' && /^[0-9a-f]{64}$/i.test(ctx.body.contentHash)
        ? ctx.body.contentHash.toLowerCase()
        : null;
    const encoded = typeof ctx.body.firstPagePdf === 'string' ? ctx.body.firstPagePdf : '';
    if (!organizationId || !contentHash || !encoded) {
      return jsonResponse({ error: 'invalid_request' }, 400);
    }
    if (encoded.length > Math.ceil((MAX_PAGE_BYTES * 4) / 3) + 4) {
      return jsonResponse({ error: 'too_large' }, 400);
    }
    if (!(await isOrgAdmin(ctx, organizationId))) {
      return jsonResponse({ error: 'forbidden' }, 403);
    }

    const options = await loadPartOptions(ctx.adminClient, organizationId);
    const inputKey = await cacheKeyOf(options);

    // Wrapped in an object so that "no part" (null) is cached too.
    return await runAiAnalysis<{ part: SuggestedFilePart }>(ctx, {
      feature: 'suggest_file_part',
      file: { id: null, organization_id: organizationId, content_hash: contentHash },
      inputKey,
      toBody: (result, cached) => ({ part: result.part, cached }),
      analyze: async (config) => {
        const page = fromBase64(encoded);
        if (!page || page.length < 5 || new TextDecoder().decode(page.subarray(0, 5)) !== '%PDF-') {
          throw new Error('invalid_pdf_page');
        }
        const output = await generateJsonFromPdf(
          config,
          page,
          buildPrompt(options),
          RESPONSE_SCHEMA,
          'suggest-file-part',
        );
        return { ...output, result: { part: mapGeminiFilePart(output.data, options) } };
      },
    });
  } catch (error) {
    console.error('suggest-file-part', error instanceof Error ? error.message : error);
    return jsonResponse({ error: 'internal_error' }, 500);
  }
});
