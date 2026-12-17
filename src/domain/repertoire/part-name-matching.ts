/**
 * Reconhece a parte (e a divisão) de um arquivo pelo nome, sem IA:
 * "Noite Feliz - Clarinete Sib 2.pdf" → Clarinete › 2.
 *
 * Nomes de instrumento em português, inglês, italiano e abreviações comuns viram
 * o mesmo conceito; números (1, 2, I, II, 1º) viram o mesmo número. Quando dois
 * candidatos empatam, não escolhe nada: errar a parte esconde o arquivo de quem precisa.
 */

export type MatchablePart = {
  id: string;
  name: string;
  divisions: { id: string; name: string }[];
};

export type PartNameMatch = {
  partId: string;
  partDivisionId: string | null;
};

/** Cada linha: conceito canônico seguido dos nomes que o representam. */
const INSTRUMENT_SYNONYMS: string[][] = [
  ['piccolo', 'flautim', 'piccolo', 'picc', 'ottavino'],
  ['flute', 'flauta', 'flute', 'flauto', 'flautas', 'fl', 'flt'],
  ['oboe', 'oboe', 'oboi', 'ob'],
  ['englishhorn', 'corneingles', 'englishhorn', 'cor anglais'],
  ['bassclarinet', 'clarone', 'bassclarinet', 'clarinettobasso', 'bcl'],
  ['clarinet', 'clarinete', 'clarinet', 'clarinetto', 'clarinetti', 'clar', 'cl', 'cla'],
  ['bassoon', 'fagote', 'bassoon', 'fagotto', 'fagotti', 'fg', 'fgt', 'bsn'],
  ['sax', 'sax', 'saxofone', 'saxophone', 'saxofono', 'saxes'],
  ['baritone', 'baritono', 'baritone', 'bari', 'bar'],
  ['trumpet', 'trompete', 'trumpet', 'tromba', 'trombe', 'tpt', 'trp', 'tp', 'tr'],
  ['cornet', 'cornet', 'cornetim', 'cornetta'],
  ['flugelhorn', 'flugelhorn', 'flugel', 'fliscorne'],
  ['horn', 'trompa', 'horn', 'frenchhorn', 'corno', 'corni', 'cor', 'hn', 'hrn'],
  ['trombone', 'trombone', 'tromboni', 'tbn', 'trb', 'tbne'],
  ['basstrombone', 'basstrombone', 'trombonebaixo'],
  ['euphonium', 'bombardino', 'euphonium', 'euph', 'eufonio'],
  ['tuba', 'tuba', 'tubas', 'tb', 'sousafone', 'sousaphone'],
  ['violin', 'violino', 'violin', 'violinos', 'violini', 'vln', 'vl', 'vn'],
  ['viola', 'viola', 'violas', 'vla', 'va'],
  ['cello', 'violoncelo', 'cello', 'violoncello', 'violoncelli', 'celli', 'vc', 'vlc'],
  ['doublebass', 'contrabaixo', 'doublebass', 'contrabass', 'contrabbasso', 'cb', 'kb', 'cbx'],
  ['piano', 'piano', 'pianoforte', 'pno', 'pf'],
  ['organ', 'orgao', 'organ', 'organo'],
  ['keyboard', 'teclado', 'keyboard', 'keys', 'kbd'],
  ['harp', 'harpa', 'harp', 'arpa', 'hp'],
  ['guitar', 'violao', 'guitarra', 'guitar', 'chitarra', 'gtr', 'gt'],
  ['electricbass', 'baixoeletrico', 'contrabaixoeletrico', 'electricbass', 'bassguitar'],
  ['percussion', 'percussao', 'percussion', 'percussione', 'perc', 'prc'],
  ['timpani', 'timpano', 'timpanos', 'timpani', 'tympani', 'timp', 'tmp'],
  ['drums', 'bateria', 'drums', 'drumset', 'drumkit', 'batteria', 'dr'],
  ['snare', 'caixa', 'caixaclara', 'snare', 'snaredrum'],
  ['bassdrum', 'bumbo', 'bombo', 'bassdrum', 'grancassa'],
  ['cymbals', 'pratos', 'prato', 'cymbals', 'cymbal', 'piatti'],
  ['glockenspiel', 'glockenspiel', 'glock', 'lira', 'campanelli'],
  ['xylophone', 'xilofone', 'xylophone', 'xilofono', 'xyl', 'xylo'],
  ['vibraphone', 'vibrafone', 'vibraphone', 'vib', 'vibes'],
  ['marimba', 'marimba'],
  ['soprano', 'soprano', 'sopranos', 'soprani', 'sop'],
  ['mezzo', 'mezzo', 'mezzosoprano', 'mezzosopranos'],
  ['alto', 'alto', 'contralto', 'contraltos', 'altos', 'contr'],
  ['tenor', 'tenor', 'tenores', 'tenors', 'tenore', 'ten'],
  ['bass', 'baixo', 'baixos', 'bass', 'basso', 'bassi', 'basses', 'bx'],
  ['voice', 'voz', 'voice', 'vozes', 'voices', 'canto', 'vocal'],
  ['choir', 'coro', 'coral', 'choir', 'chorus', 'satb'],
  ['score', 'grade', 'partitura', 'score', 'fullscore', 'partitura geral', 'regencia', 'maestro', 'conductor'],
];

/** Expressões de mais de uma palavra, unidas antes de quebrar em palavras. */
const PHRASES: [RegExp, string][] = [
  [/\bcorne ingles\b/g, 'corneingles'],
  [/\benglish horn\b/g, 'englishhorn'],
  [/\bcor anglais\b/g, 'englishhorn'],
  [/\bclarinete? (?:baixo|bass)\b/g, 'clarone'],
  [/\bbass clarinet\b/g, 'bassclarinet'],
  [/\bclarinetto basso\b/g, 'clarinettobasso'],
  [/\bfrench horn\b/g, 'frenchhorn'],
  [/\btrombone (?:baixo|bass|basso)\b/g, 'trombonebaixo'],
  [/\bbass trombone\b/g, 'basstrombone'],
  [/\bcontrabaixo (?:eletrico|elétrico)\b/g, 'contrabaixoeletrico'],
  [/\bbaixo eletrico\b/g, 'baixoeletrico'],
  [/\belectric bass\b/g, 'electricbass'],
  [/\bbass guitar\b/g, 'bassguitar'],
  [/\bdouble bass\b/g, 'doublebass'],
  [/\bstring bass\b/g, 'doublebass'],
  [/\bcaixa clara\b/g, 'caixaclara'],
  [/\bsnare drum\b/g, 'snaredrum'],
  [/\bbass drum\b/g, 'bassdrum'],
  [/\bgran cassa\b/g, 'grancassa'],
  [/\bdrum (?:set|kit)\b/g, 'drumset'],
  [/\bfull score\b/g, 'fullscore'],
  [/\bmezzo soprano\b/g, 'mezzosoprano'],
  // Tonalidade de instrumentos transpositores: "em Si♭", "in Bb", "en Mi b".
  [/\b(?:em|in|en)\s+(?:si|mi|la|fa|do|re|sol|[a-g])\s*(?:b|bemol|flat|#|sustenido|sharp)?(?=\s|$)/g, ' '],
  [/\b(?:sib|mib|lab|reb|solb|bb|eb|ab|db|gb)\b/g, ' '],
];

const ROMAN: Record<string, string> = {
  i: '1',
  ii: '2',
  iii: '3',
  iv: '4',
  v: '5',
  vi: '6',
};

const ORDINALS: Record<string, string> = {
  primeiro: '1',
  primeira: '1',
  first: '1',
  primo: '1',
  segundo: '2',
  segunda: '2',
  second: '2',
  secondo: '2',
  terceiro: '3',
  terceira: '3',
  third: '3',
  terzo: '3',
  quarto: '4',
  quarta: '4',
  fourth: '4',
};

const STOPWORDS = new Set([
  'de', 'do', 'da', 'dos', 'das', 'em', 'in', 'the', 'and', 'e', 'for', 'para', 'of', 'per',
  'parte', 'part', 'parts', 'partes', 'pdf', 'mp3', 'wav', 'arr', 'final', 'versao', 'version',
  'pag', 'page', 'pagina', 'p',
]);

const SYNONYM_TO_CONCEPT: Map<string, string> = (() => {
  const map = new Map<string, string>();
  for (const [concept, ...names] of INSTRUMENT_SYNONYMS) {
    for (const name of names) {
      const key = name.replace(/\s+/g, '');
      if (!map.has(key)) {
        map.set(key, concept);
      }
    }
  }
  return map;
})();

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/♭/g, 'b')
    .replace(/♯/g, '#')
    .replace(/\.(pdf|mp3|wav)$/i, '')
    .replace(/(\d+)\s*[ºª°o]\b/g, '$1')
    .replace(/([a-z])(\d)/g, '$1 $2')
    .replace(/(\d)([a-z])/g, '$1 $2')
    .replace(/[^a-z0-9#]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Palavras canônicas de um nome: conceitos de instrumento, números e palavras soltas. */
export function partNameTokens(value: string): string[] {
  let text = ` ${normalizeText(value)} `;
  for (const [pattern, replacement] of PHRASES) {
    text = text.replace(pattern, ` ${replacement} `);
  }
  const tokens: string[] = [];
  for (const word of text.split(' ')) {
    if (!word || STOPWORDS.has(word)) {
      continue;
    }
    if (/^\d+$/.test(word)) {
      tokens.push(String(Number(word)));
      continue;
    }
    if (ROMAN[word]) {
      tokens.push(ROMAN[word]);
      continue;
    }
    if (ORDINALS[word]) {
      tokens.push(ORDINALS[word]);
      continue;
    }
    const concept =
      SYNONYM_TO_CONCEPT.get(word) ??
      (word.length > 3 && word.endsWith('s') ? SYNONYM_TO_CONCEPT.get(word.slice(0, -1)) : undefined);
    if (concept) {
      tokens.push(concept);
    } else if (word.length > 1) {
      tokens.push(word);
    }
  }
  return tokens;
}

/** Tira do nome do arquivo o título da obra (que pode conter nomes de instrumento). */
function stripTitles(fileName: string, titles: readonly string[]): string {
  let text = ` ${normalizeText(fileName)} `;
  const sorted = titles
    .map(normalizeText)
    .filter((title) => title.length > 2)
    .sort((left, right) => right.length - left.length);
  for (const title of sorted) {
    text = text.replace(` ${title} `, ' ');
  }
  return text.trim();
}

function containsAll(haystack: readonly string[], needles: readonly string[]): boolean {
  const remaining = [...haystack];
  for (const needle of needles) {
    const index = remaining.indexOf(needle);
    if (index === -1) {
      return false;
    }
    remaining.splice(index, 1);
  }
  return true;
}

type Candidate = { match: PartNameMatch; score: number; specific: boolean };

/**
 * Partes que o nome do arquivo indica. Normalmente uma; mais de uma quando o nome
 * cita várias com a mesma força ("Violino 1 e 2"). Vazio quando nada combina ou
 * quando só o instrumento combina com mais de uma parte (ambíguo).
 * `titles` = título e outros títulos da obra, retirados do nome antes da comparação.
 */
export function matchPartsFromFileName(
  fileName: string,
  parts: readonly MatchablePart[],
  titles: readonly string[] = [],
): PartNameMatch[] {
  const fileTokens = partNameTokens(stripTitles(fileName, titles));
  if (fileTokens.length === 0) {
    return [];
  }

  const candidates: Candidate[] = [];
  for (const part of parts) {
    const partTokens = partNameTokens(part.name);
    if (partTokens.length === 0 || !containsAll(fileTokens, partTokens)) {
      continue;
    }
    const rest = [...fileTokens];
    for (const token of partTokens) {
      rest.splice(rest.indexOf(token), 1);
    }
    let best: { id: string; score: number } | null = null;
    let tied = false;
    for (const division of part.divisions) {
      const ownTokens = partNameTokens(division.name).filter(
        (token) => !partTokens.includes(token),
      );
      // "Estante 1", "1º violino": o número é o que distingue a divisão.
      const numbers = ownTokens.filter((token) => /^\d+$/.test(token));
      const divisionTokens = numbers.length > 0 ? numbers : ownTokens;
      if (divisionTokens.length === 0 || !containsAll(rest, divisionTokens)) {
        continue;
      }
      if (!best || divisionTokens.length > best.score) {
        best = { id: division.id, score: divisionTokens.length };
        tied = false;
      } else if (divisionTokens.length === best.score) {
        tied = true;
      }
    }
    const division = best && !tied ? best : null;
    candidates.push({
      match: { partId: part.id, partDivisionId: division?.id ?? null },
      score: partTokens.length * 10 + (division?.score ?? 0),
      specific: partTokens.length > 1 || division !== null,
    });
  }

  if (candidates.length === 0) {
    return [];
  }
  const top = Math.max(...candidates.map((candidate) => candidate.score));
  const winners = candidates.filter((candidate) => candidate.score === top);
  if (winners.length > 1 && !winners.every((candidate) => candidate.specific)) {
    return [];
  }
  return winners.map((candidate) => candidate.match);
}
