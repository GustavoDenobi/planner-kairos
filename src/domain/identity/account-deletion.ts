/** Word the user must type to confirm deleting their own account. */
export const ACCOUNT_DELETION_CONFIRMATION_WORD = 'EXCLUIR';

export function isAccountDeletionConfirmed(input: string): boolean {
  return input.trim().toUpperCase() === ACCOUNT_DELETION_CONFIRMATION_WORD;
}
