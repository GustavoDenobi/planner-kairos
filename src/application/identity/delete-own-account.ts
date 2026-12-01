import type { AccountDeletionGateway, AuthGateway } from '@/application/ports';
import type { AccountDeletionError } from '@/application/ports';
import { isAccountDeletionConfirmed } from '@/domain/identity';
import { Result } from '@/domain/shared';

export type DeleteOwnAccountFailure = {
  error: AccountDeletionError;
  /** Organizations that block the deletion because the user is their only owner. */
  organizations?: string[];
};

/**
 * Deletes the signed-in user's account and ends the local session.
 * Clearing offline data is done by the caller (offline use cases), as on sign-out.
 */
export async function deleteOwnAccount(
  gateway: AccountDeletionGateway,
  auth: AuthGateway,
  confirmation: string,
): Promise<Result<undefined, DeleteOwnAccountFailure>> {
  if (!isAccountDeletionConfirmed(confirmation)) {
    return Result.fail({ error: 'invalid_confirmation' });
  }

  const result = await gateway.deleteOwnAccount(confirmation.trim().toUpperCase());
  if (!result.ok) {
    return Result.fail(
      result.organizations
        ? { error: result.error, organizations: result.organizations }
        : { error: result.error },
    );
  }

  try {
    await auth.signOut();
  } catch {
    // The user no longer exists server-side; a failed token revocation is irrelevant.
  }

  return Result.ok(undefined);
}
