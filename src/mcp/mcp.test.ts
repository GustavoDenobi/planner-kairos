import { describe, expect, it } from 'vitest';
import type { GroupAssignmentListItem } from '@/domain/ensemble';
import type { EventDetail } from '@/domain/agenda';
import type { InstrumentListItem } from '@/domain/instruments';
import { summarizeAttendance } from './attendance';
import { addLocalDays, isLocalDate, startOfLocalDay, startOfNextLocalDay, toLocalDateTime } from './dates';
import { findByNameOrId, paginate, ToolInputError } from './lookup';
import { createLinkBuilder, mapEnsembleGroup, mapEventDetail, mapInstrument } from './mappers';

const links = createLinkBuilder('https://app.example/', 'orq');

describe('datas no fuso da organização', () => {
  it('valida datas locais', () => {
    expect(isLocalDate('2026-02-28')).toBe(true);
    expect(isLocalDate('2026-02-30')).toBe(false);
    expect(isLocalDate('26-02-28')).toBe(false);
  });

  it('converte o início do dia em São Paulo para UTC', () => {
    expect(startOfLocalDay('2026-12-10', 'America/Sao_Paulo').toISOString()).toBe('2026-12-10T03:00:00.000Z');
    expect(startOfNextLocalDay('2026-12-31', 'America/Sao_Paulo').toISOString()).toBe('2027-01-01T03:00:00.000Z');
  });

  it('acerta dias de horário de verão', () => {
    // Nova York: 8/3/2026 começa às 05:00Z (EST); 9/3 já em EDT (04:00Z).
    expect(startOfLocalDay('2026-03-08', 'America/New_York').toISOString()).toBe('2026-03-08T05:00:00.000Z');
    expect(startOfLocalDay('2026-03-09', 'America/New_York').toISOString()).toBe('2026-03-09T04:00:00.000Z');
  });

  it('formata instantes no fuso', () => {
    expect(toLocalDateTime('2026-12-11T00:30:00Z', 'America/Sao_Paulo')).toBe('2026-12-10 21:30');
    expect(toLocalDateTime(null, 'America/Sao_Paulo')).toBeNull();
    expect(addLocalDays('2026-12-31', 1)).toBe('2027-01-01');
  });
});

describe('busca por nome ou id', () => {
  const items = [
    { id: 'a', name: 'Música Sacra', slug: 'musica-sacra' },
    { id: 'b', name: 'Natal', slug: 'natal' },
    { id: 'c', name: 'Natal Infantil', slug: 'natal-infantil' },
  ];

  it('acha por id, slug ou nome sem acento', () => {
    expect(findByNameOrId(items, 'a', 'categoria').id).toBe('a');
    expect(findByNameOrId(items, 'natal-infantil', 'categoria').id).toBe('c');
    expect(findByNameOrId(items, 'musica sacra', 'categoria').id).toBe('a');
    expect(findByNameOrId(items, 'NATAL', 'categoria').id).toBe('b');
  });

  it('aceita um único parcial e lista opções quando não acha', () => {
    expect(findByNameOrId(items, 'infantil', 'categoria').id).toBe('c');
    expect(() => findByNameOrId(items, 'jazz', 'categoria')).toThrow(ToolInputError);
    expect(() => findByNameOrId(items, 'jazz', 'categoria')).toThrow(/Opções: Música Sacra, Natal, Natal Infantil/);
  });
});

describe('paginação', () => {
  it('pagina com cursor numérico', () => {
    const list = Array.from({ length: 5 }, (_, index) => index);
    expect(paginate(list, 2, undefined)).toEqual({ items: [0, 1], nextCursor: '2' });
    expect(paginate(list, 2, '4')).toEqual({ items: [4], nextCursor: null });
    expect(paginate(list, 500, 'x').items).toHaveLength(5);
  });
});

describe('frequência', () => {
  it('conta convocações e ausências por músico e naipe', () => {
    const summary = summarizeAttendance({
      events: [
        { id: 'e1', groupIds: ['g'], musicianIds: [], absentMusicianIds: new Set(['m1']) },
        { id: 'e2', groupIds: ['g'], musicianIds: ['m3'], absentMusicianIds: new Set() },
      ],
      members: [
        { musicianId: 'm1', musicianName: 'Ana', groupId: 'g', groupName: 'Orquestra', sectionName: 'Metais' },
        { musicianId: 'm2', musicianName: 'Bruno', groupId: 'g', groupName: 'Orquestra', sectionName: null },
      ],
      musicianNames: new Map([['m3', 'Carla']]),
    });

    expect(summary.eventosConsiderados).toBe(2);
    expect(summary.musicos[0]).toEqual({ musico: 'Ana', convocacoes: 2, ausencias: 1, presencaPercentual: 50 });
    expect(summary.musicos.find((row) => row.musico === 'Carla')).toMatchObject({ convocacoes: 1, ausencias: 0 });
    expect(summary.naipes).toEqual([
      { formacao: 'Orquestra', naipe: 'Metais', convocacoes: 2, ausencias: 1, presencaPercentual: 50 },
      { formacao: 'Orquestra', naipe: 'Sem naipe', convocacoes: 2, ausencias: 0, presencaPercentual: 100 },
    ]);
  });
});

describe('mapeadores não expõem dados pessoais', () => {
  it('formação sem telefone do músico', () => {
    const assignment: GroupAssignmentListItem = {
      id: 'as1',
      organizationId: 'o',
      musicianId: 'm1',
      groupId: 'g',
      sectionId: 's1',
      partId: 'p1',
      ensembleRole: 'section_lead',
      groupName: 'Orquestra',
      sectionName: 'Metais',
      partName: 'Trombone',
      musicianName: 'Ana',
      musicianPhone: '+55 43 99999-0000',
    };
    const mapped = mapEnsembleGroup(
      {
        id: 'g',
        name: 'Orquestra',
        kind: 'ensemble',
        sections: [{ id: 's1', name: 'Metais', sortOrder: 0, partIds: ['p1'] }],
        assignments: [assignment],
      },
      new Map([
        ['p1', { id: 'p1', organizationId: 'o', name: 'Trombone', kind: 'instrument', sortOrder: 0, defaultTransposeSemitones: 0, divisions: [] }],
      ]),
      links,
    );
    const json = JSON.stringify(mapped);
    expect(json).not.toContain('99999');
    expect(json).not.toContain('Phone');
    expect(mapped.naipes[0]).toEqual({
      naipe: 'Metais',
      partes: ['Trombone'],
      musicos: [{ musico: 'Ana', parte: 'Trombone', papel: 'chefe de naipe' }],
    });
    expect(mapped.link).toBe('https://app.example/orq/grupos/g');
  });

  it('evento sem userId de músico', () => {
    const event = {
      id: 'e1',
      organizationId: 'o',
      typeId: 't',
      title: 'Concerto de Natal',
      startsAt: '2026-12-20T22:00:00Z',
      endsAt: null,
      location: 'Teatro',
      notes: null,
      createdBy: 'user-1',
      recurrenceId: null,
      occurrenceIndex: null,
      originalStartsAt: null,
      isException: false,
      cancelledAt: null,
      type: { id: 't', organizationId: 'o', name: 'Concerto', kind: 'service', sortOrder: 0, color: null },
      program: [],
      groups: [{ id: 'g', name: 'Orquestra', kind: 'ensemble' }],
      musicians: [{ id: 'm9', fullName: 'Convidado', userId: 'secret-user-id' }],
    } as unknown as EventDetail;
    const mapped = mapEventDetail({
      event,
      roster: [{ musicianId: 'm9', name: 'Convidado', groups: [] }],
      absentMusicianIds: new Set(['m9']),
      timeZone: 'America/Sao_Paulo',
      links,
    });
    expect(JSON.stringify(mapped)).not.toContain('secret-user-id');
    expect(JSON.stringify(mapped)).not.toContain('user-1');
    expect(mapped.inicio).toBe('2026-12-20 19:00');
    expect(mapped.natureza).toBe('apresentação');
    expect(mapped.totais).toEqual({ convocados: 1, ausentes: 1 });
  });

  it('instrumento sem termo do empréstimo, assinatura nem foto', () => {
    const instrument = {
      id: 'i1',
      organizationId: 'o',
      partId: null,
      name: 'Trompete',
      assetTag: 'PAT-1',
      brand: 'Yamaha',
      model: 'YTR',
      serialNumber: 'SN1',
      size: null,
      estimatedValue: 3000,
      condition: 'good',
      status: 'available',
      notes: 'nota interna',
      partName: 'Trompete',
      thumbnailUrl: 'https://signed.example/thumb?token=abc',
      openLoan: {
        id: 'l1',
        organizationId: 'o',
        instrumentId: 'i1',
        musicianId: 'm1',
        musicianName: 'Ana',
        status: 'active',
        dueOn: '2027-01-31',
        checkoutCondition: 'good',
        checkoutNotes: 'obs',
        termTitle: 'Termo',
        termMarkdown: 'TEXTO DO TERMO',
        termVersion: 1,
        createdAt: '2026-12-01T12:00:00Z',
      },
    } as unknown as InstrumentListItem;
    const mapped = mapInstrument(instrument, 'America/Sao_Paulo', links);
    const json = JSON.stringify(mapped);
    expect(json).not.toContain('TEXTO DO TERMO');
    expect(json).not.toContain('signed.example');
    expect(json).not.toContain('nota interna');
    expect(mapped.situacao).toBe('emprestado');
    expect(mapped.emprestimo).toEqual({
      musico: 'Ana',
      situacao: 'ativo',
      desde: '2026-12-01 09:00',
      devolverAte: '2027-01-31',
    });
  });
});
