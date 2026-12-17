/** Erro de uso da ferramenta: vira resposta isError com a mensagem para a IA. */
export class ToolInputError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

export function normalizeForMatch(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim()
    .toLocaleLowerCase('pt-BR');
}

/**
 * Acha um item por id, slug ou nome (sem acento e sem diferenciar maiúsculas).
 * Sem correspondência exata, aceita um único item cujo nome contém o texto.
 * Se não achar, a mensagem lista as opções válidas para a IA tentar de novo.
 */
export function findByNameOrId<T extends { id: string; name: string; slug?: string }>(
  items: T[],
  value: string,
  what: string,
): T {
  const needle = normalizeForMatch(value);
  const exact = items.find(
    (item) =>
      item.id === value.trim() ||
      (item.slug != null && normalizeForMatch(item.slug) === needle) ||
      normalizeForMatch(item.name) === needle,
  );
  if (exact) {
    return exact;
  }
  const partial = items.filter((item) => normalizeForMatch(item.name).includes(needle));
  if (partial.length === 1) {
    return partial[0];
  }
  const options = items
    .map((item) => item.name)
    .sort((a, b) => a.localeCompare(b, 'pt-BR'))
    .join(', ');
  throw new ToolInputError(
    'not_found',
    partial.length > 1
      ? `"${value}" corresponde a mais de um(a) ${what}: ${partial.map((item) => item.name).join(', ')}. Seja mais específico.`
      : `Não encontrei ${what} "${value}". Opções: ${options || '(nenhuma cadastrada)'}.`,
  );
}

export const DEFAULT_PAGE_SIZE = 50;
export const MAX_PAGE_SIZE = 200;

export function paginate<T>(
  items: T[],
  limit: number | undefined,
  cursor: string | undefined,
): { items: T[]; nextCursor: string | null } {
  const size = Math.min(Math.max(limit ?? DEFAULT_PAGE_SIZE, 1), MAX_PAGE_SIZE);
  const offset = cursor && /^\d+$/.test(cursor) ? Number(cursor) : 0;
  const slice = items.slice(offset, offset + size);
  const next = offset + size;
  return { items: slice, nextCursor: next < items.length ? String(next) : null };
}
