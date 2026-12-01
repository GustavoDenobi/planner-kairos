import type {
  AccountDeletionError,
  AccountDeletionGateway,
  AccountDeletionResult,
} from '@/application/ports';
import { supabase } from './client';

const KNOWN_ERRORS: readonly AccountDeletionError[] = [
  'sole_owner',
  'platform_admin',
  'invalid_confirmation',
  'not_authenticated',
  'rate_limited',
];

type ErrorBody = { error?: unknown; organizations?: unknown };

export function mapAccountDeletionResponse(body: unknown): AccountDeletionResult {
  if (body && typeof body === 'object' && 'ok' in body && (body as { ok: unknown }).ok === true) {
    return { ok: true };
  }

  const { error, organizations } = (body && typeof body === 'object' ? body : {}) as ErrorBody;
  const code = KNOWN_ERRORS.find((known) => known === error) ?? 'failed';
  const orgNames = Array.isArray(organizations)
    ? organizations.filter((name): name is string => typeof name === 'string')
    : undefined;

  return orgNames && orgNames.length > 0
    ? { ok: false, error: code, organizations: orgNames }
    : { ok: false, error: code };
}

/** Reads the JSON body of a non-2xx edge function response (FunctionsHttpError.context). */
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

export function createAccountDeletionGateway(): AccountDeletionGateway {
  return {
    async deleteOwnAccount(confirmation) {
      try {
        const { data, error } = await supabase.functions.invoke('delete-own-account', {
          body: { confirmation },
        });

        if (error) {
          return mapAccountDeletionResponse(await readErrorBody(error));
        }

        return mapAccountDeletionResponse(data);
      } catch {
        return { ok: false, error: 'failed' };
      }
    },
  };
}
