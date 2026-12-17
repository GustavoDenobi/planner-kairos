import { AI_SUGGESTION_ERRORS, type AiSuggestionError } from '@/application/ports';
import { supabase } from './client';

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

/** Código de erro conhecido no corpo da resposta, ou `suggestion_failed`. */
export function aiErrorFromBody(body: unknown): AiSuggestionError {
  const record = body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
  return AI_SUGGESTION_ERRORS.find((known) => known === record.error) ?? 'suggestion_failed';
}

async function invokeOnce(functionName: string, body: Record<string, unknown>): Promise<unknown> {
  const { data, error } = await supabase.functions.invoke(functionName, { body });
  return error ? await readErrorBody(error) : data;
}

/**
 * Chama uma edge function de IA e devolve o corpo (de sucesso ou de erro).
 * Com token ainda válido mas sessão encerrada no servidor, renova e tenta uma vez;
 * se a renovação falhar, o supabase-js encerra a sessão local e o app volta ao login.
 */
export async function invokeAiFunction(
  functionName: string,
  body: Record<string, unknown>,
): Promise<unknown> {
  const first = await invokeOnce(functionName, body);
  if (aiErrorFromBody(first) !== 'not_authenticated') {
    return first;
  }
  const { data: refreshed, error: refreshError } = await supabase.auth.refreshSession();
  if (refreshError || !refreshed.session) {
    return first;
  }
  return invokeOnce(functionName, body);
}
