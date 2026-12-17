export function instrumentLoanPath(orgSlug: string, loanId: string) {
  return `/${orgSlug}/instrumentos/emprestimos/${loanId}`;
}

export function instrumentPath(orgSlug: string, instrumentId: string) {
  return `/${orgSlug}/instrumentos/${instrumentId}`;
}
