// Suggests the lessons (table of contents) of a score PDF using Gemini.
//
// Request: POST with the user's JWT in `Authorization` and body `{ "pieceFileId": "<uuid>" }`.
// Responses:
//   200 { lessons: { label, lessonNumber, pageNumber, targetX, targetY }[] }
//       targetX/targetY are 0..1 (center of the lesson title on the page) or null.
//   400 { error: 'invalid_request' | 'not_a_pdf' }
//   401 { error: 'not_authenticated' }
//   403 { error: 'forbidden' }            -- caller cannot edit this file's table of contents
//   404 { error: 'not_found' }
//   413 { error: 'too_large' }
//   429 { error: 'rate_limited' }
//   500 { error: 'not_configured' | 'ai_failed' | 'internal_error' }
//   503 { error: 'ai_busy' }               -- Gemini overloaded even after retries
//
// Nothing is saved here: the client shows the suggestions as a draft that the teacher reviews.
// Secrets: GEMINI_API_KEY (required), GEMINI_MODEL (optional, default below),
// GEMINI_FALLBACK_MODEL (optional: tried when the main model stays overloaded).
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';
import { consumeRateLimit } from '../_shared/rate-limit.ts';

const DEFAULT_MODEL = 'gemini-3.1-flash-lite';
const GEMINI_BASE = 'https://generativelanguage.googleapis.com';
const STORAGE_BUCKET = 'org-assets';

/** Inline requests are capped at 20 MB; base64 adds a third, so larger files go through the File API. */
const MAX_INLINE_BYTES = 14 * 1024 * 1024;
const MAX_FILE_BYTES = 50 * 1024 * 1024;
const MAX_LESSONS = 500;
const MAX_LABEL_LENGTH = 200;

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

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

/** Gemini answers 429/5xx when overloaded ("high demand"); those are worth retrying. */
const RETRYABLE_STATUSES = new Set([429, 500, 503, 504]);
const RETRY_DELAYS_MS = [0, 2000, 5000];

class GeminiBusyError extends Error {}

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

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let index = 0; index < bytes.length; index += chunk) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunk));
  }
  return btoa(binary);
}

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

async function uploadToGemini(apiKey: string, bytes: Uint8Array<ArrayBuffer>): Promise<{ name: string; uri: string }> {
  const start = await fetch(`${GEMINI_BASE}/upload/v1beta/files`, {
    method: 'POST',
    headers: {
      'x-goog-api-key': apiKey,
      'X-Goog-Upload-Protocol': 'resumable',
      'X-Goog-Upload-Command': 'start',
      'X-Goog-Upload-Header-Content-Length': String(bytes.length),
      'X-Goog-Upload-Header-Content-Type': 'application/pdf',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ file: { display_name: 'score.pdf' } }),
  });
  const uploadUrl = start.headers.get('x-goog-upload-url');
  if (!start.ok || !uploadUrl) {
    throw new Error(`gemini_upload_start_${start.status}`);
  }

  const upload = await fetch(uploadUrl, {
    method: 'POST',
    headers: {
      'Content-Length': String(bytes.length),
      'X-Goog-Upload-Offset': '0',
      'X-Goog-Upload-Command': 'upload, finalize',
    },
    body: bytes,
  });
  const uploaded = (await upload.json().catch(() => null)) as
    | { file?: { name?: string; uri?: string; state?: string } }
    | null;
  const file = uploaded?.file;
  if (!upload.ok || !file?.name || !file.uri) {
    throw new Error(`gemini_upload_${upload.status}`);
  }

  let state = file.state;
  for (let attempt = 0; state === 'PROCESSING' && attempt < 30; attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    const check = await fetch(`${GEMINI_BASE}/v1beta/${file.name}`, {
      headers: { 'x-goog-api-key': apiKey },
    });
    const body = (await check.json().catch(() => null)) as { state?: string } | null;
    state = body?.state;
  }
  if (state && state !== 'ACTIVE') {
    throw new Error(`gemini_file_${state}`);
  }

  return { name: file.name, uri: file.uri };
}

async function suggestLessons(
  apiKey: string,
  models: string[],
  bytes: Uint8Array<ArrayBuffer>,
) {
  let uploadedName: string | null = null;
  try {
    let pdfPart: Record<string, unknown>;
    if (bytes.length <= MAX_INLINE_BYTES) {
      pdfPart = { inline_data: { mime_type: 'application/pdf', data: toBase64(bytes) } };
    } else {
      const uploaded = await uploadToGemini(apiKey, bytes);
      uploadedName = uploaded.name;
      pdfPart = { file_data: { mime_type: 'application/pdf', file_uri: uploaded.uri } };
    }

    const requestBody = JSON.stringify({
      contents: [{ role: 'user', parts: [pdfPart, { text: PROMPT }] }],
      generationConfig: {
        responseMimeType: 'application/json',
        responseSchema: RESPONSE_SCHEMA,
        thinkingConfig: { thinkingLevel: 'minimal' },
        mediaResolution: 'MEDIA_RESOLUTION_MEDIUM',
      },
    });

    type GeminiBody = {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
      error?: { message?: string };
    } | null;
    let body: GeminiBody = null;
    let lastBusy = '';
    attempts: for (const candidateModel of models) {
      for (const delay of RETRY_DELAYS_MS) {
        if (delay > 0) {
          await new Promise((resolve) => setTimeout(resolve, delay));
        }
        const response = await fetch(
          `${GEMINI_BASE}/v1beta/models/${candidateModel}:generateContent`,
          {
            method: 'POST',
            headers: { 'x-goog-api-key': apiKey, 'Content-Type': 'application/json' },
            body: requestBody,
          },
        );
        const responseBody = (await response.json().catch(() => null)) as GeminiBody;
        if (response.ok) {
          body = responseBody;
          break attempts;
        }
        const detail = `${candidateModel} ${response.status}: ${responseBody?.error?.message ?? 'unknown'}`;
        if (!RETRYABLE_STATUSES.has(response.status)) {
          throw new Error(`gemini_${detail}`);
        }
        lastBusy = detail;
        console.warn('suggest-toc retry', detail);
      }
    }
    if (!body) {
      throw new GeminiBusyError(lastBusy);
    }

    const text = (body?.candidates?.[0]?.content?.parts ?? [])
      .map((part) => part.text ?? '')
      .join('');
    return mapGeminiLessons(JSON.parse(text));
  } finally {
    if (uploadedName) {
      await fetch(`${GEMINI_BASE}/v1beta/${uploadedName}`, {
        method: 'DELETE',
        headers: { 'x-goog-api-key': apiKey },
      }).catch(() => undefined);
    }
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }
  if (req.method !== 'POST') {
    return jsonResponse({ error: 'method_not_allowed' }, 405);
  }

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return jsonResponse({ error: 'not_authenticated' }, 401);
    }

    const apiKey = Deno.env.get('GEMINI_API_KEY');
    if (!apiKey) {
      return jsonResponse({ error: 'not_configured' }, 500);
    }
    const fallbackModel = Deno.env.get('GEMINI_FALLBACK_MODEL');
    const models = [Deno.env.get('GEMINI_MODEL') || DEFAULT_MODEL];
    if (fallbackModel && !models.includes(fallbackModel)) {
      models.push(fallbackModel);
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userData, error: userError } = await userClient.auth.getUser();
    if (userError || !userData.user) {
      return jsonResponse({ error: 'not_authenticated' }, 401);
    }

    const body = await req.json().catch(() => null);
    const pieceFileId =
      body && typeof body === 'object' && typeof body.pieceFileId === 'string'
        ? body.pieceFileId
        : '';
    if (!/^[0-9a-f-]{36}$/i.test(pieceFileId)) {
      return jsonResponse({ error: 'invalid_request' }, 400);
    }

    // Same rule as the table-of-contents RLS: only who can edit the TOC may ask for suggestions.
    const { data: canManage, error: permissionError } = await userClient.rpc(
      'can_manage_piece_file_toc_entries',
      { p_piece_file_id: pieceFileId },
    );
    if (permissionError) {
      return jsonResponse({ error: 'internal_error' }, 500);
    }
    if (canManage !== true) {
      return jsonResponse({ error: 'forbidden' }, 403);
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const allowed = await consumeRateLimit(
      adminClient,
      'suggest_toc',
      userData.user.id,
      30,
      3600,
    );
    if (!allowed) {
      return jsonResponse({ error: 'rate_limited' }, 429);
    }

    const { data: file, error: fileError } = await adminClient
      .from('piece_files')
      .select('storage_key, mime_type, byte_size')
      .eq('id', pieceFileId)
      .maybeSingle();
    if (fileError) {
      return jsonResponse({ error: 'internal_error' }, 500);
    }
    if (!file) {
      return jsonResponse({ error: 'not_found' }, 404);
    }
    if (file.mime_type !== 'application/pdf') {
      return jsonResponse({ error: 'not_a_pdf' }, 400);
    }
    if (typeof file.byte_size === 'number' && file.byte_size > MAX_FILE_BYTES) {
      return jsonResponse({ error: 'too_large' }, 413);
    }

    const { data: blob, error: downloadError } = await adminClient.storage
      .from(STORAGE_BUCKET)
      .download(file.storage_key);
    if (downloadError || !blob) {
      return jsonResponse({ error: 'not_found' }, 404);
    }
    const bytes = new Uint8Array(await blob.arrayBuffer());
    if (bytes.length > MAX_FILE_BYTES) {
      return jsonResponse({ error: 'too_large' }, 413);
    }

    try {
      const lessons = await suggestLessons(apiKey, models, bytes);
      return jsonResponse({ lessons });
    } catch (error) {
      if (error instanceof GeminiBusyError) {
        console.error('suggest-toc busy', error.message);
        return jsonResponse({ error: 'ai_busy' }, 503);
      }
      console.error('suggest-toc', error instanceof Error ? error.message : error);
      return jsonResponse({ error: 'ai_failed' }, 500);
    }
  } catch {
    return jsonResponse({ error: 'internal_error' }, 500);
  }
});
