export type AccountDeletionError =
  /** The user is the only owner of one or more organizations. */
  | 'sole_owner'
  /** Platform staff cannot delete themselves (audit trail keeps the actor). */
  | 'platform_admin'
  | 'invalid_confirmation'
  | 'not_authenticated'
  | 'rate_limited'
  | 'failed';

export type AccountDeletionResult =
  | { ok: true }
  | { ok: false; error: AccountDeletionError; organizations?: string[] };

export type AccountDeletionGateway = {
  /** Permanently deletes the currently signed-in user. */
  deleteOwnAccount(confirmation: string): Promise<AccountDeletionResult>;
};
