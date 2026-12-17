/**
 * Ficha da obra sugerida pela IA a partir das primeiras páginas da partitura.
 * Nada é gravado direto: o administrador escolhe campo a campo o que aplicar.
 */

export type SuggestedPieceDetails = {
  title: string | null;
  composer: string | null;
  arranger: string | null;
  aliases: string[];
  instrumentation: string | null;
  key: string | null;
  tempo: string | null;
  duration: string | null;
  categoryId: string | null;
  themeIds: string[];
};

export type PieceDetailsField = 'title' | 'composer' | 'aliases' | 'categoryId' | 'description' | 'themeIds';

/** Valores atuais da ficha, como o formulário de edição os mantém. */
export type PieceDetailsValues = {
  title: string;
  composer: string;
  aliases: string[];
  categoryId: string;
  description: string;
  themeIds: string[];
};

export type PieceDetailsChange =
  | { field: 'title' | 'composer' | 'categoryId' | 'description'; current: string; suggested: string; selected: boolean }
  | { field: 'aliases' | 'themeIds'; current: string[]; suggested: string[]; selected: boolean };

/** Texto da descrição montado com o que a IA leu (arranjo, formação, tonalidade...). */
export function composeSuggestedDescription(details: SuggestedPieceDetails): string {
  const lines = [
    details.arranger ? `Arranjo: ${details.arranger}` : null,
    details.instrumentation ? `Formação: ${details.instrumentation}` : null,
    details.key ? `Tonalidade: ${details.key}` : null,
    details.tempo ? `Andamento: ${details.tempo}` : null,
    details.duration ? `Duração: ${details.duration}` : null,
  ];
  return lines.filter((line): line is string => line !== null).join('\n');
}

function sameText(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

/**
 * Lista só os campos em que a sugestão traz algo diferente do atual.
 * Vêm marcados os campos vazios hoje (e categoria/temas nunca sobrescrevem sozinhos):
 * o que alguém já preencheu só muda se o administrador marcar.
 */
export function buildPieceDetailsChanges(
  current: PieceDetailsValues,
  details: SuggestedPieceDetails,
): PieceDetailsChange[] {
  const changes: PieceDetailsChange[] = [];

  const textFields: { field: 'title' | 'composer' | 'description'; suggested: string | null }[] = [
    { field: 'title', suggested: details.title },
    { field: 'composer', suggested: details.composer },
    { field: 'description', suggested: composeSuggestedDescription(details) || null },
  ];
  for (const { field, suggested } of textFields) {
    const value = suggested?.trim() ?? '';
    if (!value || sameText(value, current[field])) {
      continue;
    }
    changes.push({ field, current: current[field], suggested: value, selected: !current[field].trim() });
  }

  const newAliases = details.aliases.filter(
    (alias) =>
      alias.trim() &&
      !current.aliases.some((existing) => sameText(existing, alias)) &&
      !sameText(alias, current.title),
  );
  if (newAliases.length > 0) {
    changes.push({
      field: 'aliases',
      current: current.aliases,
      suggested: [...current.aliases, ...newAliases],
      selected: true,
    });
  }

  if (details.categoryId && details.categoryId !== current.categoryId) {
    changes.push({
      field: 'categoryId',
      current: current.categoryId,
      suggested: details.categoryId,
      selected: false,
    });
  }

  const newThemes = details.themeIds.filter((id) => !current.themeIds.includes(id));
  if (newThemes.length > 0) {
    changes.push({
      field: 'themeIds',
      current: current.themeIds,
      suggested: [...current.themeIds, ...newThemes],
      selected: current.themeIds.length === 0,
    });
  }

  return changes;
}

/** Aplica ao formulário só os campos marcados. */
export function applyPieceDetailsChanges(
  current: PieceDetailsValues,
  changes: readonly PieceDetailsChange[],
): PieceDetailsValues {
  const next: PieceDetailsValues = { ...current, aliases: [...current.aliases], themeIds: [...current.themeIds] };
  for (const change of changes) {
    if (!change.selected) {
      continue;
    }
    switch (change.field) {
      case 'aliases':
      case 'themeIds':
        next[change.field] = [...change.suggested];
        break;
      default:
        next[change.field] = change.suggested;
    }
  }
  return next;
}
