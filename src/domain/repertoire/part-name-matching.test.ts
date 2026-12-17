import { describe, expect, it } from 'vitest';
import { matchPartsFromFileName, partNameTokens, type MatchablePart } from './part-name-matching';

function part(id: string, name: string, divisions: string[] = []): MatchablePart {
  return {
    id,
    name,
    divisions: divisions.map((division, index) => ({ id: `${id}-d${index + 1}`, name: division })),
  };
}

const orchestra: MatchablePart[] = [
  part('fl', 'Flauta', ['1', '2']),
  part('cl', 'Clarinete', ['1º', '2º', '3º']),
  part('sax-a', 'Sax Alto'),
  part('sax-t', 'Sax Tenor'),
  part('tpt', 'Trompete', ['I', 'II']),
  part('hn', 'Trompa'),
  part('tbn', 'Trombone'),
  part('vn1', 'Violino 1'),
  part('vn2', 'Violino 2'),
  part('va', 'Viola'),
  part('vc', 'Violoncelo'),
  part('cb', 'Contrabaixo'),
  part('perc', 'Percussão'),
  part('alto', 'Contralto'),
];

function match(fileName: string, titles: string[] = []) {
  return matchPartsFromFileName(fileName, orchestra, titles);
}

describe('partNameTokens', () => {
  it('maps languages, abbreviations and numbers to the same tokens', () => {
    expect(partNameTokens('Clarinet in Bb 2.pdf')).toEqual(['clarinet', '2']);
    expect(partNameTokens('Clarinete em Si♭ II')).toEqual(['clarinet', '2']);
    expect(partNameTokens('CLARINETE_SIB_2º')).toEqual(['clarinet', '2']);
    expect(partNameTokens('Vln. I')).toEqual(['violin', '1']);
    expect(partNameTokens('Violoncello')).toEqual(['cello']);
    expect(partNameTokens('Percussão')).toEqual(['percussion']);
  });
});

describe('matchPartsFromFileName', () => {
  it('finds the part and the division', () => {
    expect(match('Noite Feliz - Clarinete Sib 2.pdf', ['Noite Feliz'])).toEqual([
      { partId: 'cl', partDivisionId: 'cl-d2' },
    ]);
    expect(match('Flute 1.pdf')).toEqual([{ partId: 'fl', partDivisionId: 'fl-d1' }]);
    expect(match('Trumpet in Bb 2.pdf')).toEqual([{ partId: 'tpt', partDivisionId: 'tpt-d2' }]);
    expect(match('Horn in F.pdf')).toEqual([{ partId: 'hn', partDivisionId: null }]);
    expect(match('05 - Cello.pdf')).toEqual([{ partId: 'vc', partDivisionId: null }]);
    expect(match('Double Bass.pdf')).toEqual([{ partId: 'cb', partDivisionId: null }]);
  });

  it('links the whole part when the division is not clear', () => {
    expect(match('Flauta.pdf')).toEqual([{ partId: 'fl', partDivisionId: null }]);
    expect(match('Flautas 1 e 2.pdf')).toEqual([{ partId: 'fl', partDivisionId: null }]);
  });

  it('tells separate numbered parts apart', () => {
    expect(match('Violin II.pdf')).toEqual([{ partId: 'vn2', partDivisionId: null }]);
    expect(match('Violinos 1 e 2.pdf')).toEqual([
      { partId: 'vn1', partDivisionId: null },
      { partId: 'vn2', partDivisionId: null },
    ]);
    expect(match('Violino.pdf')).toEqual([]);
  });

  it('prefers the more specific part', () => {
    expect(match('Alto Sax.pdf')).toEqual([{ partId: 'sax-a', partDivisionId: null }]);
    expect(match('Alto.pdf')).toEqual([{ partId: 'alto', partDivisionId: null }]);
    expect(match('Tenor Saxophone.pdf')).toEqual([{ partId: 'sax-t', partDivisionId: null }]);
  });

  it('ignores instrument words that are part of the title', () => {
    expect(match('Trumpet Voluntary - Viola.pdf', ['Trumpet Voluntary'])).toEqual([
      { partId: 'va', partDivisionId: null },
    ]);
  });

  it('returns nothing when the name says nothing about a part', () => {
    expect(match('scan_003.pdf')).toEqual([]);
    expect(match('Grade.pdf')).toEqual([]);
    expect(match('Noite Feliz.pdf', ['Noite Feliz'])).toEqual([]);
  });
});
