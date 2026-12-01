import { matchesSearchText, normalizeSearchText } from '@/ui/utils/normalize-search-text';

/** A partir de quantas partes os seletores mostram o campo de filtro. */
export const PART_FILTER_MIN_COUNT = 8;

export function shouldShowPartFilter(count: number): boolean {
  return count >= PART_FILTER_MIN_COUNT;
}

/** Filtra por nome, ignorando acentos e caixa; IDs em `keepIds` ficam sempre visíveis. */
export function filterPartsByName<T extends { id: string; name: string }>(
  parts: T[],
  query: string,
  keepIds: Iterable<string> = [],
): T[] {
  if (!normalizeSearchText(query)) {
    return parts;
  }
  const keep = new Set(keepIds);
  return parts.filter((part) => keep.has(part.id) || matchesSearchText(part.name, query));
}

/**
 * Filtra partes com divisões: se o nome da parte casa, mostra todas as divisões;
 * senão, mostra a parte só com as divisões que casam.
 */
export function filterPartsWithDivisionsByName<
  T extends { id: string; name: string; divisions: { id: string; name: string }[] },
>(parts: T[], query: string): T[] {
  if (!normalizeSearchText(query)) {
    return parts;
  }
  const result: T[] = [];
  for (const part of parts) {
    if (matchesSearchText(part.name, query)) {
      result.push(part);
      continue;
    }
    const divisions = part.divisions.filter((division) =>
      matchesSearchText(division.name, query),
    );
    if (divisions.length > 0) {
      result.push({ ...part, divisions });
    }
  }
  return result;
}
