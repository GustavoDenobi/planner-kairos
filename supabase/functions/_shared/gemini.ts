// Gemini client shared by the AI edge functions: sends a PDF plus a prompt and
// returns the structured JSON answer, retrying when the service is overloaded.
//
// Secrets: GEMINI_API_KEY (required), GEMINI_MODEL (optional),
// GEMINI_FALLBACK_MODEL (optional: tried when the main model stays overloaded).

const DEFAULT_MODEL = 'gemini-3.1-flash-lite';
const GEMINI_BASE = 'https://generativelanguage.googleapis.com';

/** Inline requests are capped at 20 MB; base64 adds a third, so larger files go through the File API. */
const MAX_INLINE_BYTES = 14 * 1024 * 1024;

/** Gemini answers 429/5xx when overloaded ("high demand"); those are worth retrying. */
const RETRYABLE_STATUSES = new Set([429, 500, 503, 504]);
const RETRY_DELAYS_MS = [0, 2000, 5000];

export class GeminiBusyError extends Error {}

export type GeminiConfig = {
  apiKey: string;
  models: string[];
};

export type GeminiJsonResult = {
  data: unknown;
  model: string;
  inputTokens: number | null;
  outputTokens: number | null;
};

/** Reads the Gemini secrets; null when the API key is missing. */
export function readGeminiConfig(): GeminiConfig | null {
  const apiKey = Deno.env.get('GEMINI_API_KEY');
  if (!apiKey) {
    return null;
  }
  const models = [Deno.env.get('GEMINI_MODEL') || DEFAULT_MODEL];
  const fallbackModel = Deno.env.get('GEMINI_FALLBACK_MODEL');
  if (fallbackModel && !models.includes(fallbackModel)) {
    models.push(fallbackModel);
  }
  return { apiKey, models };
}

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let index = 0; index < bytes.length; index += chunk) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunk));
  }
  return btoa(binary);
}

async function uploadPdf(
  apiKey: string,
  bytes: Uint8Array<ArrayBuffer>,
): Promise<{ name: string; uri: string }> {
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

type GeminiBody = {
  candidates?: { content?: { parts?: { text?: string }[] } }[];
  usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
  error?: { message?: string };
} | null;

/**
 * Sends one PDF and a prompt; returns the parsed JSON answer.
 * Throws GeminiBusyError when every model stayed overloaded, Error otherwise.
 */
export async function generateJsonFromPdf(
  config: GeminiConfig,
  pdf: Uint8Array<ArrayBuffer>,
  prompt: string,
  responseSchema: Record<string, unknown>,
  logTag: string,
): Promise<GeminiJsonResult> {
  let uploadedName: string | null = null;
  try {
    let pdfPart: Record<string, unknown>;
    if (pdf.length <= MAX_INLINE_BYTES) {
      pdfPart = { inline_data: { mime_type: 'application/pdf', data: toBase64(pdf) } };
    } else {
      const uploaded = await uploadPdf(config.apiKey, pdf);
      uploadedName = uploaded.name;
      pdfPart = { file_data: { mime_type: 'application/pdf', file_uri: uploaded.uri } };
    }

    const requestBody = JSON.stringify({
      contents: [{ role: 'user', parts: [pdfPart, { text: prompt }] }],
      generationConfig: {
        responseMimeType: 'application/json',
        responseSchema,
        thinkingConfig: { thinkingLevel: 'minimal' },
        mediaResolution: 'MEDIA_RESOLUTION_MEDIUM',
      },
    });

    let lastBusy = '';
    for (const model of config.models) {
      for (const delay of RETRY_DELAYS_MS) {
        if (delay > 0) {
          await new Promise((resolve) => setTimeout(resolve, delay));
        }
        const response = await fetch(`${GEMINI_BASE}/v1beta/models/${model}:generateContent`, {
          method: 'POST',
          headers: { 'x-goog-api-key': config.apiKey, 'Content-Type': 'application/json' },
          body: requestBody,
        });
        const body = (await response.json().catch(() => null)) as GeminiBody;
        if (response.ok) {
          const text = (body?.candidates?.[0]?.content?.parts ?? [])
            .map((part) => part.text ?? '')
            .join('');
          return {
            data: JSON.parse(text),
            model,
            inputTokens: body?.usageMetadata?.promptTokenCount ?? null,
            outputTokens: body?.usageMetadata?.candidatesTokenCount ?? null,
          };
        }
        const detail = `${model} ${response.status}: ${body?.error?.message ?? 'unknown'}`;
        if (!RETRYABLE_STATUSES.has(response.status)) {
          throw new Error(`gemini_${detail}`);
        }
        lastBusy = detail;
        console.warn(`${logTag} retry`, detail);
      }
    }
    throw new GeminiBusyError(lastBusy);
  } finally {
    if (uploadedName) {
      await fetch(`${GEMINI_BASE}/v1beta/${uploadedName}`, {
        method: 'DELETE',
        headers: { 'x-goog-api-key': config.apiKey },
      }).catch(() => undefined);
    }
  }
}
