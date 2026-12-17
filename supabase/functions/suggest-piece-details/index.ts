// Suggests the details of a piece (title, composer, arranger, instrumentation...)
// from the first pages of one of its score PDFs.
//
// Request: POST with the user's JWT in `Authorization` and body `{ "pieceFileId": "<uuid>" }`.
// Responses:
//   200 { details: { title, composer, arranger, aliases, instrumentation, key, tempo,
//                    duration, categoryId, themeIds }, cached }
//       Text fields are null when not printed; categoryId/themeIds come from the
//       organization's own lists.
//   400 { error: 'invalid_request' | 'not_a_pdf' }
//   401 { error: 'not_authenticated' }
//   403 { error: 'forbidden' | 'ai_disabled' }    -- only owners/admins change pieces
//   404 { error: 'not_found' }
//   413 { error: 'too_large' }
//   429 { error: 'rate_limited' | 'quota_exceeded' }
//   500 { error: 'not_configured' | 'ai_failed' | 'internal_error' }
//   503 { error: 'ai_busy' }
//
// Nothing is saved here: the client shows the suggestions next to the current values.
import { PDFDocument } from 'https://esm.sh/pdf-lib@1.17.1';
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

/** Title pages are enough: sending only these keeps the analysis cheap. */
const PAGES_TO_READ = 3;
/** Above this size the PDF is sent whole instead of parsed here (edge memory). */
const MAX_BYTES_TO_TRIM = 30 * 1024 * 1024;
const MAX_TEXT = 200;
const MAX_ALIASES = 5;

type NamedOption = { id: string; name: string };

export type SuggestedPieceDetails = {
  title: string | null;
  composer: string | null;
  arranger: string | null;
  aliases: string[];
  instrumentation: string | null;
  key: string | null;
  tempo: string | null;
  duration: string | null;
  categoryId: string | null;
  themeIds: string[];
};

const RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    title: { type: 'string' },
    composer: { type: 'string' },
    arranger: { type: 'string' },
    other_titles: { type: 'array', items: { type: 'string' } },
    instrumentation: { type: 'string' },
    key: { type: 'string' },
    tempo: { type: 'string' },
    duration: { type: 'string' },
    category_number: { type: 'integer' },
    theme_numbers: { type: 'array', items: { type: 'integer' } },
  },
  required: ['title', 'category_number', 'theme_numbers'],
  propertyOrdering: [
    'title',
    'composer',
    'arranger',
    'other_titles',
    'instrumentation',
    'key',
    'tempo',
    'duration',
    'category_number',
    'theme_numbers',
  ],
};

function numbered(options: NamedOption[]): string {
  return options.length
    ? options.map((option, index) => `${index + 1}. ${option.name}`).join('\n')
    : '(none)';
}

function buildPrompt(categories: NamedOption[], themes: NamedOption[]): string {
  return `These are the first pages of a music score (it may be a full score, a single part or a method book).
Read what is printed and fill in the details of the work. Leave a field as an empty string when it is not printed; do not guess names that are not on the page.
- title: the title of the work as printed, without the instrument name of the part.
- composer: who composed it (only the name, without "Music by").
- arranger: who arranged or orchestrated it, when printed ("arr.", "arranjo", "orquestração").
- other_titles: subtitles or the title in another language, when printed.
- instrumentation: the ensemble or instruments the score is written for, in Portuguese (e.g. "Orquestra de cordas", "Banda sinfônica", "Coro SATB e piano").
- key: the key, in Portuguese (e.g. "Ré maior"), only when clear from the title or the key signature with the first chord.
- tempo: the tempo marking as printed (e.g. "Allegro moderato ♩= 112").
- duration: the duration, only when printed (e.g. "ca. 4'30\\"").
- category_number: the number of the best category from the list below, or 0 when none fits.
- theme_numbers: numbers of the themes from the list below that clearly apply (e.g. a Christmas carol → the Christmas theme); empty when none.

Categories:
${numbered(categories)}

Themes:
${numbered(themes)}`;
}

function cleanText(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const text = value.replace(/\s+/g, ' ').trim().slice(0, MAX_TEXT);
  return text ? text : null;
}

/** Validates the model output; ids come only from the lists that were offered. */
export function mapGeminiDetails(
  raw: unknown,
  categories: NamedOption[],
  themes: NamedOption[],
): SuggestedPieceDetails {
  const record = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const title = cleanText(record.title);
  const aliases = Array.isArray(record.other_titles)
    ? [...new Set(record.other_titles.map(cleanText).filter((alias): alias is string => !!alias))]
        .filter((alias) => alias.toLowerCase() !== title?.toLowerCase())
        .slice(0, MAX_ALIASES)
    : [];
  const categoryNumber =
    typeof record.category_number === 'number' ? Math.trunc(record.category_number) : 0;
  const themeIds = Array.isArray(record.theme_numbers)
    ? [
        ...new Set(
          record.theme_numbers
            .filter((value): value is number => typeof value === 'number')
            .map((value) => themes[Math.trunc(value) - 1]?.id)
            .filter((id): id is string => !!id),
        ),
      ]
    : [];

  return {
    title,
    composer: cleanText(record.composer),
    arranger: cleanText(record.arranger),
    aliases,
    instrumentation: cleanText(record.instrumentation),
    key: cleanText(record.key),
    tempo: cleanText(record.tempo),
    duration: cleanText(record.duration),
    categoryId: categoryNumber >= 1 ? (categories[categoryNumber - 1]?.id ?? null) : null,
    themeIds,
  };
}

/** Keeps only the first pages; falls back to the whole file when it cannot be parsed. */
async function firstPages(pdf: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> {
  if (pdf.length > MAX_BYTES_TO_TRIM) {
    return pdf;
  }
  try {
    const source = await PDFDocument.load(pdf, { ignoreEncryption: true, updateMetadata: false });
    if (source.getPageCount() <= PAGES_TO_READ) {
      return pdf;
    }
    const trimmed = await PDFDocument.create();
    const indexes = Array.from({ length: PAGES_TO_READ }, (_, index) => index);
    const pages = await trimmed.copyPages(source, indexes);
    pages.forEach((page) => trimmed.addPage(page));
    return new Uint8Array(await trimmed.save());
  } catch (error) {
    console.warn('suggest-piece-details trim', error instanceof Error ? error.message : error);
    return pdf;
  }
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

    const [{ data: categoryRows, error: categoriesError }, { data: themeRows, error: themesError }] =
      await Promise.all([
        ctx.adminClient
          .from('piece_categories')
          .select('id, name')
          .eq('organization_id', file.organization_id)
          .order('sort_order')
          .order('name'),
        ctx.adminClient
          .from('piece_themes')
          .select('id, name')
          .eq('organization_id', file.organization_id)
          .order('sort_order')
          .order('name'),
      ]);
    if (categoriesError || themesError) {
      return jsonResponse({ error: 'internal_error' }, 500);
    }
    const categories = (categoryRows ?? []) as NamedOption[];
    const themes = (themeRows ?? []) as NamedOption[];
    const inputKey = await cacheKeyOf([categories, themes]);

    return await runAiAnalysis<SuggestedPieceDetails>(ctx, {
      feature: 'suggest_piece_details',
      file,
      inputKey,
      toBody: (details, cached) => ({ details, cached }),
      analyze: async (config) => {
        const pdf = await firstPages(await downloadPdf(ctx.adminClient, file));
        const output = await generateJsonFromPdf(
          config,
          pdf,
          buildPrompt(categories, themes),
          RESPONSE_SCHEMA,
          'suggest-piece-details',
        );
        return { ...output, result: mapGeminiDetails(output.data, categories, themes) };
      },
    });
  } catch (error) {
    console.error('suggest-piece-details', error instanceof Error ? error.message : error);
    return jsonResponse({ error: 'internal_error' }, 500);
  }
});
