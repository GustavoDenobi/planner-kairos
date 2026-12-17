export type MusicalSymbolCategory =
  | 'repetition'
  | 'dynamics'
  | 'articulation'
  | 'tempo'
  | 'strings';

export type MusicalSymbol = {
  id: string;
  label: string;
  char: string;
  category: MusicalSymbolCategory;
};

export const MUSICAL_SYMBOL_CATEGORY_LABELS: Record<MusicalSymbolCategory, string> = {
  repetition: 'Repetição',
  dynamics: 'Dinâmica',
  articulation: 'Articulação',
  tempo: 'Andamento',
  strings: 'Cordas',
};

/** SMuFL codepoints (Bravura Text). Repetition labels use plain text. */
export const MUSICAL_SYMBOLS: MusicalSymbol[] = [
  { id: 'segno', label: 'Segno', char: '\uE047', category: 'repetition' },
  { id: 'coda', label: 'Coda', char: '\uE048', category: 'repetition' },
  { id: 'fine', label: 'Fine', char: 'Fine', category: 'repetition' },
  { id: 'dc', label: 'D.C.', char: 'D.C.', category: 'repetition' },
  { id: 'ds', label: 'D.S.', char: 'D.S.', category: 'repetition' },
  { id: 'dc-al-fine', label: 'D.C. al Fine', char: 'D.C. al Fine', category: 'repetition' },
  { id: 'ds-al-coda', label: 'D.S. al Coda', char: 'D.S. al Coda', category: 'repetition' },
  { id: 'to-coda', label: 'To Coda', char: 'To Coda', category: 'repetition' },
  { id: 'vs', label: 'V.S. (virar rápido)', char: 'V.S.', category: 'repetition' },
  { id: 'p', label: 'p', char: '\uE520', category: 'dynamics' },
  { id: 'pp', label: 'pp', char: '\uE52B', category: 'dynamics' },
  { id: 'ppp', label: 'ppp', char: '\uE52A', category: 'dynamics' },
  { id: 'mp', label: 'mp', char: '\uE52C', category: 'dynamics' },
  { id: 'mf', label: 'mf', char: '\uE52D', category: 'dynamics' },
  { id: 'fz', label: 'fz', char: '\uE535', category: 'dynamics' },
  { id: 'sf', label: 'sf', char: '\uE536', category: 'dynamics' },
  { id: 'f', label: 'f', char: '\uE522', category: 'dynamics' },
  { id: 'ff', label: 'ff', char: '\uE52F', category: 'dynamics' },
  { id: 'fff', label: 'fff', char: '\uE530', category: 'dynamics' },
  { id: 'sfz', label: 'sfz', char: '\uE539', category: 'dynamics' },
  { id: 'fp', label: 'fp', char: '\uE534', category: 'dynamics' },
  { id: 'cresc', label: 'cresc.', char: 'cresc.', category: 'dynamics' },
  { id: 'dim', label: 'dim.', char: 'dim.', category: 'dynamics' },
  { id: 'staccato', label: 'Staccato', char: '\uE4A2', category: 'articulation' },
  { id: 'tenuto', label: 'Tenuto', char: '\uE4A4', category: 'articulation' },
  { id: 'accent', label: 'Accent', char: '\uE4A0', category: 'articulation' },
  { id: 'fermata', label: 'Fermata', char: '\uE4C0', category: 'articulation' },
  { id: 'marcato', label: 'Marcato', char: '\uE4AC', category: 'articulation' },
  { id: 'portato', label: 'Portato', char: '\uE4B2', category: 'articulation' },
  { id: 'staccatissimo', label: 'Staccatissimo', char: '\uE4A6', category: 'articulation' },
  { id: 'breath', label: 'Respiração', char: '\uE4CE', category: 'articulation' },
  { id: 'caesura', label: 'Cesura', char: '\uE4D1', category: 'articulation' },
  { id: 'rit', label: 'rit.', char: 'rit.', category: 'tempo' },
  { id: 'rall', label: 'rall.', char: 'rall.', category: 'tempo' },
  { id: 'accel', label: 'accel.', char: 'accel.', category: 'tempo' },
  { id: 'a-tempo', label: 'a tempo', char: 'a tempo', category: 'tempo' },
  { id: 'down-bow', label: 'Arco para baixo', char: '\uE610', category: 'strings' },
  { id: 'up-bow', label: 'Arco para cima', char: '\uE612', category: 'strings' },
  { id: 'pizz-text', label: 'pizz.', char: 'pizz.', category: 'strings' },
  { id: 'arco-text', label: 'arco', char: 'arco', category: 'strings' },
  { id: 'pizz', label: 'Pizzicato de mão esquerda', char: '\uE633', category: 'strings' },
];

const DYNAMICS_ROWS: string[][] = [
  ['mp', 'p', 'pp', 'ppp'],
  ['mf', 'f', 'ff', 'fff'],
  ['sfz', 'sf', 'fz', 'fp'],
  ['cresc', 'dim'],
];

/** Linhas da paleta: dinâmica separa os p, os f e as demais; o resto é uma linha só. */
export function musicalSymbolRowsForCategory(category: MusicalSymbolCategory): MusicalSymbol[][] {
  const symbols = musicalSymbolsForCategory(category);
  if (category !== 'dynamics') {
    return [symbols];
  }
  const grouped = new Set(DYNAMICS_ROWS.flat());
  return [
    ...DYNAMICS_ROWS.map((ids) => symbols.filter((symbol) => ids.includes(symbol.id))),
    symbols.filter((symbol) => !grouped.has(symbol.id)),
  ].filter((row) => row.length > 0);
}

export const MUSICAL_SYMBOL_CATEGORIES: MusicalSymbolCategory[] = [
  'strings',
  'dynamics',
  'articulation',
  'tempo',
  'repetition',
];

export function musicalSymbolsForCategory(category: MusicalSymbolCategory): MusicalSymbol[] {
  return MUSICAL_SYMBOLS.filter((symbol) => symbol.category === category);
}

export function findMusicalSymbol(id: string): MusicalSymbol | undefined {
  return MUSICAL_SYMBOLS.find((symbol) => symbol.id === id);
}

export function isSmuflPrivateUseCharacter(text: string): boolean {
  for (const char of text) {
    const codePoint = char.codePointAt(0);
    if (codePoint != null && codePoint >= 0xe000 && codePoint <= 0xffff) {
      return true;
    }
  }
  return false;
}
