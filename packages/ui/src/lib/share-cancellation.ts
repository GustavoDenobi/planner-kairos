/** O usuário fechou a folha de compartilhamento: não é erro a mostrar. */
export function isShareCancellation(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError';
}
