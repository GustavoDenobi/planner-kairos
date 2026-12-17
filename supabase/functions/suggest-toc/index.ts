// Suggests the lessons (table of contents) of a score PDF using Gemini.
//
// Request: POST with the user's JWT in `Authorization` and body `{ "pieceFileId": "<uuid>" }`.
// Responses:
//   200 { lessons: { label, lessonNumber, pageNumber, targetX, targetY }[], cached }
//       targetX/targetY are 0..1 (center of the lesson title on the page) or null.
//   400 { error: 'invalid_request' | 'not_a_pdf' }
//   401 { error: 'not_authenticated' }
//   403 { error: 'forbidden' | 'ai_disabled' }
//   404 { error: 'not_found' }
//   413 { error: 'too_large' }
//   429 { error: 'rate_limited' | 'quota_exceeded' }
//   500 { error: 'not_configured' | 'ai_failed' | 'internal_error' }
//   503 { error: 'ai_busy' }
//
// Nothing is saved here: the client shows the suggestions as a draft that the teacher reviews.
// Quota, cache and Gemini secrets: see ../_shared/ai-analysis.ts and ../_shared/gemini.ts.
import {
  downloadPdf,
  jsonResponse,
  loadPdfFileRow,
  openAiRequest,
  readUuid,
  runAiAnalysis,
} from '../_shared/ai-analysis.ts';
import { generateJsonFromPdf } from '../_shared/gemini.ts';

const MAX_LESSONS = 500;
const MAX_LABEL_LENGTH = 200;

const RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    lessons: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          lesson_title: { type: 'string' },
          lesson_number: { type: 'integer' },
          pdf_page: { type: 'integer' },
          title_center_1000: { type: 'array', items: { type: 'integer' } },
        },
        required: ['lesson_title', 'pdf_page', 'title_center_1000'],
        propertyOrdering: ['lesson_title', 'lesson_number', 'pdf_page', 'title_center_1000'],
      },
    },
  },
  required: ['lessons'],
  propertyOrdering: ['lessons'],
};

const PROMPT = `This PDF is a music score or method book. List every lesson in reading order.
A lesson is each numbered or titled unit the student studies on its own (lesson, exercise, study, etude, piece).
Skip the cover, preface, instructions, table of contents, index and blank pages.
For each lesson:
- lesson_title: the title as printed, in the original language (e.g. "Lição 4 - Escala de Dó").
- lesson_number: the printed lesson number, when there is one.
- pdf_page: the 1-based page index inside this PDF file where the lesson starts (not the printed page number).
- title_center_1000: [y, x] of the center of the lesson title on that page, normalized to 0-1000, with y measured from the top.`;

type GeminiLesson = {
  lesson_title?: unknown;
  lesson_number?: unknown;
  pdf_page?: unknown;
  title_center_1000?: unknown;
};

type SuggestedLesson = {
  label: string;
  lessonNumber: number | null;
  pageNumber: number;
  targetX: number | null;
  targetY: number | null;
};

function normalizedCoordinate(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return null;
  }
  return Math.min(1000, Math.max(0, value)) / 1000;
}

/** Validates and cleans the model output; anything malformed is dropped, not trusted. */
export function mapGeminiLessons(raw: unknown): SuggestedLesson[] {
  const list =
    raw && typeof raw === 'object' && Array.isArray((raw as { lessons?: unknown }).lessons)
      ? ((raw as { lessons: unknown[] }).lessons as GeminiLesson[])
      : [];

  const seen = new Set<string>();
  const lessons: SuggestedLesson[] = [];
  for (const item of list.slice(0, MAX_LESSONS)) {
    if (!item || typeof item !== 'object') {
      continue;
    }
    const label =
      typeof item.lesson_title === 'string'
        ? item.lesson_title.trim().slice(0, MAX_LABEL_LENGTH)
        : '';
    const page = typeof item.pdf_page === 'number' ? Math.trunc(item.pdf_page) : NaN;
    if (!label || !Number.isFinite(page) || page < 1) {
      continue;
    }
    const center = Array.isArray(item.title_center_1000) ? item.title_center_1000 : [];
    const targetY = center.length === 2 ? normalizedCoordinate(center[0]) : null;
    const targetX = center.length === 2 ? normalizedCoordinate(center[1]) : null;
    const key = `${page}:${label.toLowerCase()}`;
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    lessons.push({
      label,
      lessonNumber:
        typeof item.lesson_number === 'number' && Number.isInteger(item.lesson_number)
          ? item.lesson_number
          : null,
      pageNumber: page,
      targetX: targetY === null ? null : targetX,
      targetY: targetX === null ? null : targetY,
    });
  }

  return lessons.sort(
    (left, right) =>
      left.pageNumber - right.pageNumber || (left.targetY ?? 0) - (right.targetY ?? 0),
  );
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

    // Same rule as the table-of-contents RLS: only who can edit the TOC may ask for suggestions.
    const { data: canManage, error: permissionError } = await ctx.userClient.rpc(
      'can_manage_piece_file_toc_entries',
      { p_piece_file_id: pieceFileId },
    );
    if (permissionError) {
      return jsonResponse({ error: 'internal_error' }, 500);
    }
    if (canManage !== true) {
      return jsonResponse({ error: 'forbidden' }, 403);
    }

    const file = await loadPdfFileRow(ctx.adminClient, pieceFileId);
    if (file instanceof Response) {
      return file;
    }

    return await runAiAnalysis<SuggestedLesson[]>(ctx, {
      feature: 'suggest_toc',
      file,
      toBody: (lessons, cached) => ({ lessons, cached }),
      analyze: async (config) => {
        const pdf = await downloadPdf(ctx.adminClient, file);
        const output = await generateJsonFromPdf(config, pdf, PROMPT, RESPONSE_SCHEMA, 'suggest-toc');
        return { ...output, result: mapGeminiLessons(output.data) };
      },
    });
  } catch {
    return jsonResponse({ error: 'internal_error' }, 500);
  }
});
