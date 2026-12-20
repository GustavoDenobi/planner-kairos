import type { EventKind } from '@/domain/agenda';
import type {
  AppendPieceToEventResult,
  EventDetail,
  EventInput,
  EventListItem,
  MusicianEventHistory,
  PieceEventHistory,
  PieceProgramEntry,
  ProgramItemInput,
  ProgramItemUnitInput,
} from '@/domain/agenda';

export type ListEventsInRangeOptions = {
  from: string;
  to: string;
  mineOnly?: boolean;
  typeId?: string | null;
  kind?: EventKind | null;
  groupId?: string | null;
  viewerUserId?: string;
  viewerMusicianId?: string | null;
  viewerGroupIds?: string[];
};

export type EventOccurrencePatch = {
  typeId?: string;
  title?: string | null;
  startsAt?: string;
  endsAt?: string | null;
  location?: string | null;
  notes?: string | null;
};

export type EventRepository = {
  listInRange(organizationId: string, options: ListEventsInRangeOptions): Promise<EventListItem[]>;
  /** Com `failOnError`, uma falha de rede lança erro em vez de parecer "não existe". */
  getById(
    organizationId: string,
    eventId: string,
    options?: { failOnError?: boolean },
  ): Promise<EventDetail | null>;
  getOccurrenceByIndex(
    organizationId: string,
    recurrenceId: string,
    occurrenceIndex: number,
  ): Promise<EventDetail | null>;
  /** Último evento não cancelado do tipo, anterior a `before`, com o músico na audiência direta. */
  findLatestWithMusicianBefore(
    organizationId: string,
    options: { typeId: string; musicianId: string; before: string; excludeEventId: string },
  ): Promise<EventDetail | null>;
  create(organizationId: string, input: EventInput): Promise<EventDetail>;
  update(organizationId: string, eventId: string, input: EventInput): Promise<EventDetail>;
  replaceProgram(
    organizationId: string,
    eventId: string,
    items: ProgramItemInput[],
  ): Promise<EventDetail>;
  /** Acrescenta uma linha com a obra ao fim da programação de cada evento (sem reescrever o resto). */
  appendPieceToEventPrograms(
    organizationId: string,
    pieceId: string,
    eventIds: string[],
    units: ProgramItemUnitInput[],
  ): Promise<AppendPieceToEventResult[]>;
  /** Linhas da programação desses eventos que contêm a obra, com seus trechos. */
  listPieceProgramEntries(
    organizationId: string,
    pieceId: string,
    eventIds: string[],
  ): Promise<PieceProgramEntry[]>;
  delete(organizationId: string, eventId: string): Promise<void>;
  setCancelledAt(organizationId: string, eventId: string, cancelledAt: string | null): Promise<EventDetail>;
  bulkCancelFutureOccurrences(
    organizationId: string,
    recurrenceId: string,
    fromIndex: number,
    cancelledAt: string,
    skipExceptions: boolean,
  ): Promise<void>;
  bulkCancelOccurrencesFromInstant(
    organizationId: string,
    recurrenceId: string,
    fromInstant: string,
    cancelledAt: string,
    skipExceptions: boolean,
  ): Promise<void>;
  markAsException(organizationId: string, eventId: string): Promise<void>;
  bulkUpdateFutureOccurrences(
    organizationId: string,
    recurrenceId: string,
    fromIndex: number,
    patch: EventOccurrencePatch,
    skipExceptions: boolean,
  ): Promise<void>;
  replaceAudienceForFutureOccurrences(
    organizationId: string,
    recurrenceId: string,
    fromIndex: number,
    groupIds: string[],
    musicianIds: string[],
    skipExceptions: boolean,
  ): Promise<void>;
  getPieceEventHistory(organizationId: string, pieceId: string): Promise<PieceEventHistory>;
  getMusicianEventHistory(
    organizationId: string,
    musicianId: string,
    groupIds: string[],
  ): Promise<MusicianEventHistory>;
  /** Histórico de vários músicos de uma vez. `groupIdsByMusician` mapeia cada músico aos seus grupos. */
  getMusiciansEventHistory(
    organizationId: string,
    groupIdsByMusician: Map<string, string[]>,
  ): Promise<Map<string, MusicianEventHistory>>;
};
