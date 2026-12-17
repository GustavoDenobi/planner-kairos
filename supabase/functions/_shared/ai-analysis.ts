// Request pipeline shared by the AI edge functions (suggest-toc, suggest-part-split,
// suggest-piece-details): authentication, loading the score PDF, result cache,
// per-user rate limit and the organization's monthly quota.
//
// Quota rules (see migration 20261210120000_ai_usage_quotas.sql):
// - each analysis that reaches the AI spends 1 credit of the organization's month;
// - repeating an analysis of the same file content returns the stored result for free;
// - a failed analysis gives the credit back.
// Secrets: AI_DISABLED ("true" turns every AI feature off),
// AI_GLOBAL_DAILY_LIMIT (analyses per 24h across all organizations).
import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';
import { consumeRateLimit } from './rate-limit.ts';
import { GeminiBusyError, type GeminiConfig, readGeminiConfig } from './gemini.ts';

export type AiFeature =
  | 'suggest_toc'
  | 'suggest_part_split'
  | 'suggest_piece_details'
  | 'suggest_file_part';

/** What is being analyzed: a stored piece file, or a file still in the upload list (id null). */
export type AnalysisSubject = {
  id: string | null;
  organization_id: string;
  content_hash: string | null;
};

const STORAGE_BUCKET = 'org-assets';
export const MAX_PDF_BYTES = 50 * 1024 * 1024;

/** Per person, across every AI feature: catches loops and scripts. */
const USER_RATE_LIMIT = 20;
const USER_RATE_WINDOW_SECONDS = 3600;

export const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

export function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

/** Thrown inside an analysis to answer with a specific HTTP error (credit is returned). */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
  ) {
    super(code);
  }
}

export type AiContext = {
  userId: string;
  userClient: SupabaseClient;
  adminClient: SupabaseClient;
  body: Record<string, unknown>;
};

/** Handles CORS/method, validates the JWT and parses the JSON body. */
export async function openAiRequest(req: Request): Promise<AiContext | Response> {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }
  if (req.method !== 'POST') {
    return jsonResponse({ error: 'method_not_allowed' }, 405);
  }
  const authHeader = req.headers.get('Authorization');
  if (!authHeader) {
    return jsonResponse({ error: 'not_authenticated' }, 401);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  const userClient = createClient(supabaseUrl, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: userData, error: userError } = await userClient.auth.getUser();
  if (userError || !userData.user) {
    return jsonResponse({ error: 'not_authenticated' }, 401);
  }

  const adminClient = createClient(supabaseUrl, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const raw = await req.json().catch(() => null);
  const body = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  return { userId: userData.user.id, userClient, adminClient, body };
}

export function readUuid(body: Record<string, unknown>, key: string): string | null {
  const value = body[key];
  return typeof value === 'string' && /^[0-9a-f-]{36}$/i.test(value) ? value : null;
}

/** Owners and admins of the organization (the ones who may change pieces and files). */
export async function isOrgAdmin(ctx: AiContext, organizationId: string): Promise<boolean> {
  const { data, error } = await ctx.userClient.rpc('auth_admin_org_ids');
  return !error && Array.isArray(data) && data.includes(organizationId);
}

export type PdfFileRow = {
  id: string;
  organization_id: string;
  piece_id: string;
  storage_key: string;
  mime_type: string;
  byte_size: number | null;
  content_hash: string | null;
};

/** Loads the piece file row and checks it is a PDF of an acceptable size. */
export async function loadPdfFileRow(
  adminClient: SupabaseClient,
  pieceFileId: string,
): Promise<PdfFileRow | Response> {
  const { data: file, error } = await adminClient
    .from('piece_files')
    .select('id, organization_id, piece_id, storage_key, mime_type, byte_size, content_hash')
    .eq('id', pieceFileId)
    .maybeSingle();
  if (error) {
    return jsonResponse({ error: 'internal_error' }, 500);
  }
  if (!file) {
    return jsonResponse({ error: 'not_found' }, 404);
  }
  if (file.mime_type !== 'application/pdf') {
    return jsonResponse({ error: 'not_a_pdf' }, 400);
  }
  if (typeof file.byte_size === 'number' && file.byte_size > MAX_PDF_BYTES) {
    return jsonResponse({ error: 'too_large' }, 413);
  }
  return file as PdfFileRow;
}

/** Downloads the PDF bytes; throws HttpError when missing or too large. */
export async function downloadPdf(
  adminClient: SupabaseClient,
  file: PdfFileRow,
): Promise<Uint8Array<ArrayBuffer>> {
  const { data: blob, error } = await adminClient.storage.from(STORAGE_BUCKET).download(file.storage_key);
  if (error || !blob) {
    throw new HttpError(404, 'not_found');
  }
  const bytes = new Uint8Array(await blob.arrayBuffer());
  if (bytes.length > MAX_PDF_BYTES) {
    throw new HttpError(413, 'too_large');
  }
  return bytes;
}

/** Short stable hash used as part of the cache key (e.g. the organization's parts list). */
export async function cacheKeyOf(value: unknown): Promise<string> {
  const data = new TextEncoder().encode(JSON.stringify(value));
  const hash = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hash).slice(0, 12))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

export type AnalysisOutput<T> = {
  result: T;
  model: string;
  inputTokens: number | null;
  outputTokens: number | null;
};

const QUOTA_ERRORS: Record<string, { status: number; code: string }> = {
  ai_quota_exceeded: { status: 429, code: 'quota_exceeded' },
  ai_disabled_for_plan: { status: 403, code: 'ai_disabled' },
  ai_global_limit: { status: 503, code: 'ai_busy' },
};

/**
 * Runs one analysis under the quota rules. `analyze` is called only when there is
 * no stored result and a credit was reserved. Returns the response to send.
 */
export async function runAiAnalysis<T>(
  ctx: AiContext,
  options: {
    feature: AiFeature;
    file: AnalysisSubject;
    inputKey?: string;
    /** Maps a stored result back to the response body (it was validated when stored). */
    toBody: (result: T, cached: boolean) => unknown;
    analyze: (config: GeminiConfig) => Promise<AnalysisOutput<T>>;
  },
): Promise<Response> {
  const { adminClient, userId } = ctx;
  const { feature, file } = options;
  const inputKey = options.inputKey ?? '';

  if (file.content_hash) {
    const { data: cached } = await adminClient
      .from('ai_requests')
      .select('result')
      .eq('organization_id', file.organization_id)
      .eq('feature', feature)
      .eq('content_hash', file.content_hash)
      .eq('input_key', inputKey)
      .eq('status', 'succeeded')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (cached?.result) {
      return jsonResponse(options.toBody(cached.result as T, true));
    }
  }

  if (Deno.env.get('AI_DISABLED') === 'true') {
    return jsonResponse({ error: 'ai_disabled' }, 403);
  }
  const config = readGeminiConfig();
  if (!config) {
    return jsonResponse({ error: 'not_configured' }, 500);
  }

  const allowed = await consumeRateLimit(
    adminClient,
    'ai_analysis',
    userId,
    USER_RATE_LIMIT,
    USER_RATE_WINDOW_SECONDS,
  );
  if (!allowed) {
    return jsonResponse({ error: 'rate_limited' }, 429);
  }

  const globalLimit = Number.parseInt(Deno.env.get('AI_GLOBAL_DAILY_LIMIT') ?? '', 10);
  const { data: requestId, error: reserveError } = await adminClient.rpc('reserve_ai_request', {
    p_org_id: file.organization_id,
    p_user_id: userId,
    p_feature: feature,
    p_piece_file_id: file.id,
    p_content_hash: file.content_hash,
    p_input_key: inputKey,
    p_global_daily_limit: Number.isFinite(globalLimit) && globalLimit > 0 ? globalLimit : null,
  });
  if (reserveError || typeof requestId !== 'string') {
    const known = Object.entries(QUOTA_ERRORS).find(([key]) => reserveError?.message?.includes(key));
    if (known) {
      if (known[0] === 'ai_global_limit') {
        console.error(`${feature}: global daily AI limit reached`);
      }
      return jsonResponse({ error: known[1].code }, known[1].status);
    }
    console.error(`${feature} reserve`, reserveError?.message);
    return jsonResponse({ error: 'internal_error' }, 500);
  }

  const finish = (succeeded: boolean, output?: AnalysisOutput<T>) =>
    adminClient.rpc('finish_ai_request', {
      p_request_id: requestId,
      p_succeeded: succeeded,
      p_model: output?.model ?? null,
      p_input_tokens: output?.inputTokens ?? null,
      p_output_tokens: output?.outputTokens ?? null,
      p_result: output ? output.result : null,
    });

  try {
    const output = await options.analyze(config);
    await finish(true, output);
    return jsonResponse(options.toBody(output.result, false));
  } catch (error) {
    await finish(false);
    if (error instanceof HttpError) {
      return jsonResponse({ error: error.code }, error.status);
    }
    if (error instanceof GeminiBusyError) {
      console.error(`${feature} busy`, error.message);
      return jsonResponse({ error: 'ai_busy' }, 503);
    }
    console.error(feature, error instanceof Error ? error.message : error);
    return jsonResponse({ error: 'ai_failed' }, 500);
  }
}
