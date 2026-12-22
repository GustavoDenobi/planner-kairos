/**
 * Projeções das respostas MCP. Cada função escolhe campo a campo o que sai (lista de
 * permitidos): nada de telefone, e-mail, nascimento, observações de músico, caminhos de
 * Storage ou URLs assinadas. Ver plano-mcp-fase1.md §4.3.
 */
import type { PartWithDivisions } from '@/application/ports';
import type { GroupAssignmentListItem } from '@/domain/ensemble';
import type {
  EventDetail,
  EventListItem,
  PieceEventHistory,
  ProgramItemDetail,
} from '@/domain/agenda';
import type { InstrumentListItem } from '@/domain/instruments';
import type {
  PieceCategory,
  PieceDetail,
  PieceFileTocEntry,
  PieceListItem,
  PieceTheme,
} from '@/domain/repertoire';
import type { RepertoireReport } from '@/domain/repertoire';
import { toLocalDateTime } from './dates';

export type LinkBuilder = {
  piece(pieceId: string): string;
  event(eventId: string): string;
  group(groupId: string): string;
  instrument(instrumentId: string): string;
};

export function createLinkBuilder(appUrl: string, orgSlug: string): LinkBuilder {
  const base = `${appUrl.replace(/\/+$/, '')}/${encodeURIComponent(orgSlug)}`;
  return {
    piece: (id) => `${base}/repertorio/${id}`,
    event: (id) => `${base}/eventos/${id}`,
    group: (id) => `${base}/grupos/${id}`,
    instrument: (id) => `${base}/instrumentos/${id}`,
  };
}

const EVENT_KIND_LABEL: Record<string, string> = {
  rehearsal: 'ensaio',
  service: 'apresentação',
  class: 'aula',
  special: 'especial',
};

const PROGRAM_STATUS_LABEL: Record<string, string> = {
  planned: 'planejado',
  performed: 'tocado',
  skipped: 'pulado',
};

const ENSEMBLE_ROLE_LABEL: Record<string, string> = {
  member: 'músico',
  section_lead: 'chefe de naipe',
  conductor: 'regente',
  teacher: 'professor',
};

const GROUP_KIND_LABEL: Record<string, string> = {
  ensemble: 'conjunto',
  choir: 'coral',
  class: 'turma',
  other: 'outro',
};

const INSTRUMENT_CONDITION_LABEL: Record<string, string> = {
  excellent: 'ótimo',
  good: 'bom',
  fair: 'regular',
  needs_repair: 'precisa de reparo',
};

const INSTRUMENT_STATUS_LABEL: Record<string, string> = {
  available: 'disponível',
  maintenance: 'em manutenção',
  retired: 'baixado',
  loaned: 'emprestado',
};

const LOAN_STATUS_LABEL: Record<string, string> = {
  pending_acceptance: 'aguardando aceite',
  active: 'ativo',
  returned: 'devolvido',
  cancelled: 'cancelado',
};

export function eventKindLabel(kind: string): string {
  return EVENT_KIND_LABEL[kind] ?? kind;
}

export function ensembleRoleLabel(role: string): string {
  return ENSEMBLE_ROLE_LABEL[role] ?? role;
}

export function groupKindLabel(kind: string): string {
  return GROUP_KIND_LABEL[kind] ?? kind;
}

// ---------------------------------------------------------------------------
// Repertório
// ---------------------------------------------------------------------------

export function mapPieceListItem(
  piece: PieceListItem,
  themesById: Map<string, PieceTheme>,
  links: LinkBuilder,
) {
  return {
    id: piece.id,
    titulo: piece.title,
    compositor: piece.composer,
    outrosNomes: piece.aliases,
    categoria: piece.category.name,
    temas: piece.themeIds
      .map((id) => themesById.get(id)?.name)
      .filter((name): name is string => Boolean(name)),
    partes: piece.partLabels ?? [],
    execucoesNoAno: piece.performancesThisYear,
    link: links.piece(piece.id),
  };
}

export function mapPieceDetail(input: {
  piece: PieceDetail;
  partsById: Map<string, PartWithDivisions>;
  tocEntries: PieceFileTocEntry[];
  history: PieceEventHistory;
  timeZone: string;
  links: LinkBuilder;
  recentEventsLimit: number;
}) {
  const { piece, partsById, tocEntries, history, timeZone, links } = input;

  const partLabel = (partId: string, divisionId: string | null) => {
    const part = partsById.get(partId);
    if (!part) {
      return null;
    }
    const division = divisionId ? part.divisions.find((d) => d.id === divisionId) : null;
    return division ? `${part.name} – ${division.name}` : part.name;
  };

  const tocByFile = new Map<string, PieceFileTocEntry[]>();
  for (const entry of tocEntries) {
    const list = tocByFile.get(entry.pieceFileId) ?? [];
    list.push(entry);
    tocByFile.set(entry.pieceFileId, list);
  }

  return {
    id: piece.id,
    titulo: piece.title,
    compositor: piece.composer,
    descricao: piece.description,
    observacoes: piece.notes,
    outrosNomes: piece.aliases,
    categoria: piece.category.name,
    temas: piece.themes.map((theme) => theme.name),
    formacoes: piece.groups.map((group) => group.name),
    arquivos: piece.files.map((file) => ({
      titulo: file.title,
      tipo: file.kind === 'audio' ? 'áudio' : 'partitura',
      partes: file.partLinks
        .map((link) => partLabel(link.partId, link.partDivisionId))
        .filter((label): label is string => Boolean(label)),
      sumario: (tocByFile.get(file.id) ?? [])
        .slice()
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .map((entry) => ({
          trechoId: entry.id,
          rotulo: entry.label,
          paginaInicial: entry.targetPageNumber,
          paginaFinal: entry.endPageNumber,
        })),
    })),
    execucoes: {
      noAno: history.performancesThisYear,
      ultima: toLocalDateTime(history.lastPerformanceAt, timeZone),
      eventosRecentes: history.events.slice(0, input.recentEventsLimit).map((event) => ({
        eventoId: event.eventId,
        titulo: event.title ?? event.typeName,
        tipo: event.typeName,
        inicio: toLocalDateTime(event.startsAt, timeZone),
        cancelado: event.cancelledAt != null,
        situacaoNoPrograma: PROGRAM_STATUS_LABEL[event.programStatus] ?? event.programStatus,
      })),
    },
    link: links.piece(piece.id),
  };
}

export function mapRepertoireReport(input: {
  report: RepertoireReport;
  categoriesById: Map<string, PieceCategory>;
  timeZone: string;
  links: LinkBuilder;
}) {
  const { report, categoriesById, timeZone, links } = input;
  return {
    eventosComExecucao: report.events,
    meses: report.months.map((month) => ({ mes: month.month, execucoes: month.performances })),
    pecas: report.pieces.map((row) => ({
      id: row.pieceId,
      titulo: row.title,
      categoria: categoriesById.get(row.categoryId)?.name ?? null,
      execucoesNoPeriodo: row.performances,
      puladasNoPeriodo: row.skipped,
      semMarcacaoNoPeriodo: row.unmarked,
      ultimaExecucao: toLocalDateTime(row.lastPerformedAt, timeZone),
      link: links.piece(row.pieceId),
    })),
  };
}

// ---------------------------------------------------------------------------
// Agenda
// ---------------------------------------------------------------------------

export function mapEventListItem(event: EventListItem, timeZone: string, links: LinkBuilder) {
  return {
    id: event.id,
    titulo: event.title ?? event.typeName,
    tipo: event.typeName,
    natureza: eventKindLabel(event.typeKind),
    inicio: toLocalDateTime(event.startsAt, timeZone),
    fim: toLocalDateTime(event.endsAt, timeZone),
    local: event.location,
    formacoes: event.groups.map((group) => group.name),
    musicosConvidados: event.musicians.length,
    itensNoPrograma: event.programCount,
    cancelado: event.cancelledAt != null,
    link: links.event(event.id),
  };
}

function mapProgramItem(item: ProgramItemDetail) {
  return {
    ordem: item.sortOrder + 1,
    itemId: item.id,
    pecaId: item.pieceId,
    peca: item.pieceTitle,
    pecaExcluida: item.pieceDeleted,
    categoria: item.pieceCategory?.name ?? null,
    situacao: PROGRAM_STATUS_LABEL[item.status] ?? item.status,
    observacoes: item.notes,
    trechos: item.units.map((unit) => {
      const byMeasure = unit.startMeasure != null;
      const start = byMeasure
        ? unit.startPage
        : unit.pieceFileTocEntryTargetPage ?? unit.startPage ?? unit.navigationShortcutTargetPage;
      const end = byMeasure ? unit.endPage : unit.pieceFileTocEntryEndPage ?? unit.endPage;
      return {
        arquivo: unit.pieceFileTitle,
        rotulo: unit.label ?? unit.pieceFileTocEntryLabel ?? unit.navigationShortcutLabel,
        paginaInicial: start ?? null,
        paginaFinal: end ?? null,
        ...(byMeasure
          ? { compassoInicial: unit.startMeasure, compassoFinal: unit.endMeasure ?? null }
          : {}),
      };
    }),
  };
}

export type EventRosterEntry = {
  musicianId: string;
  name: string;
  groups: string[];
};

export function mapEventDetail(input: {
  event: EventDetail;
  roster: EventRosterEntry[];
  absentMusicianIds: Set<string>;
  timeZone: string;
  links: LinkBuilder;
}) {
  const { event, roster, absentMusicianIds, timeZone, links } = input;
  const program = event.program.slice().sort((a, b) => a.sortOrder - b.sortOrder);
  const convocados = roster
    .slice()
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
    .map((entry) => ({
      musico: entry.name,
      formacoes: entry.groups,
      ausente: absentMusicianIds.has(entry.musicianId),
    }));

  return {
    id: event.id,
    titulo: event.title ?? event.type.name,
    tipo: event.type.name,
    natureza: eventKindLabel(event.type.kind),
    inicio: toLocalDateTime(event.startsAt, timeZone),
    fim: toLocalDateTime(event.endsAt, timeZone),
    local: event.location,
    observacoes: event.notes,
    cancelado: event.cancelledAt != null,
    formacoes: event.groups.map((group) => group.name),
    programa: program.map(mapProgramItem),
    convocados,
    totais: {
      convocados: convocados.length,
      ausentes: convocados.filter((entry) => entry.ausente).length,
    },
    link: links.event(event.id),
  };
}

// ---------------------------------------------------------------------------
// Formação
// ---------------------------------------------------------------------------

export type EnsembleGroupInput = {
  id: string;
  name: string;
  kind: string;
  sections: { id: string; name: string; sortOrder: number; partIds: string[] }[];
  assignments: GroupAssignmentListItem[];
};

export function mapEnsembleGroup(
  group: EnsembleGroupInput,
  partsById: Map<string, PartWithDivisions>,
  links: LinkBuilder,
) {
  const toMember = (assignment: GroupAssignmentListItem) => ({
    musico: assignment.musicianName,
    parte: assignment.partName ?? (assignment.partId ? partsById.get(assignment.partId)?.name ?? null : null),
    papel: ensembleRoleLabel(assignment.ensembleRole),
  });
  const byName = (a: { musico: string }, b: { musico: string }) => a.musico.localeCompare(b.musico, 'pt-BR');

  const sections = group.sections
    .slice()
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((section) => ({
      naipe: section.name,
      partes: section.partIds
        .map((id) => partsById.get(id)?.name)
        .filter((name): name is string => Boolean(name)),
      musicos: group.assignments
        .filter((assignment) => assignment.sectionId === section.id)
        .map(toMember)
        .sort(byName),
    }));

  return {
    id: group.id,
    formacao: group.name,
    tipo: groupKindLabel(group.kind),
    totalMusicos: new Set(group.assignments.map((assignment) => assignment.musicianId)).size,
    naipes: sections,
    semNaipe: group.assignments
      .filter((assignment) => !assignment.sectionId)
      .map(toMember)
      .sort(byName),
    link: links.group(group.id),
  };
}

// ---------------------------------------------------------------------------
// Instrumentos
// ---------------------------------------------------------------------------

export function mapInstrument(instrument: InstrumentListItem, timeZone: string, links: LinkBuilder) {
  const loan = instrument.openLoan;
  return {
    id: instrument.id,
    nome: instrument.name,
    parte: instrument.partName,
    patrimonio: instrument.assetTag,
    marca: instrument.brand,
    modelo: instrument.model,
    numeroDeSerie: instrument.serialNumber,
    tamanho: instrument.size,
    valorEstimado: instrument.estimatedValue,
    estado: INSTRUMENT_CONDITION_LABEL[instrument.condition] ?? instrument.condition,
    situacao: loan
      ? INSTRUMENT_STATUS_LABEL.loaned
      : (INSTRUMENT_STATUS_LABEL[instrument.status] ?? instrument.status),
    emprestimo: loan
      ? {
          musico: loan.musicianName,
          situacao: LOAN_STATUS_LABEL[loan.status] ?? loan.status,
          desde: toLocalDateTime(loan.createdAt, timeZone),
          devolverAte: loan.dueOn,
        }
      : null,
    link: links.instrument(instrument.id),
  };
}
