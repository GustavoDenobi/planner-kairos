import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import type { PartWithDivisions } from '@/application/ports';
import { scheduleEvent } from '@/application/agenda/event-use-cases';
import { setEventProgram } from '@/application/agenda/program-use-cases';
import { updatePiece } from '@/application/repertoire/piece-use-cases';
import type { EventDetail, EventListItem, ProgramItemDetail, ProgramItemInput } from '@/domain/agenda';
import { mcpToolBlock } from '@/domain/mcp/tool-catalog';
import { summarizeAttendance, type AttendanceMember } from './attendance';
import { addLocalDays, isLocalDate, localDateTimeToInstant, startOfLocalDay, startOfNextLocalDay, toLocalDate } from './dates';
import { ENSEMBLE_TERMS_SHORT, GLOSSARY_MARKDOWN } from './glossary';
import {
  createLinkBuilder,
  mapEnsembleGroup,
  mapEventDetail,
  mapEventListItem,
  mapInstrument,
  mapPieceDetail,
  mapPieceListItem,
  mapRepertoireReport,
  type EventRosterEntry,
  type LinkBuilder,
} from './mappers';
import { findByNameOrId, paginate, ToolInputError } from './lookup';
import { McpAccessError, type McpDeps, type McpOrganization } from './types';

export const MCP_SERVER_NAME = 'planner-musical';
export const MCP_SERVER_VERSION = '1.0.0';

const SERVER_INSTRUCTIONS = `Planner Musical é um planner para orquestras, corais, bandas e escolas de música.
Este conector só lê dados e só funciona para owners e admins das organizações em que o conector foi ligado.
Comece por listar_organizacoes para saber o slug; toda ferramenta pede a organização.
Use glossario quando houver dúvida sobre os termos (formação, naipe, parte, divisão).
Datas de entrada são dias locais da organização (YYYY-MM-DD) e as de saída vêm no fuso dela ("YYYY-MM-DD HH:mm").
Cada item traz um link para a tela correspondente no app.
Ferramentas que alteram dados (criar_evento, adicionar_ao_programa, reordenar_programa, editar_obra) só funcionam se o owner der a permissão de escrita e ligar cada uma em Configuração → IA. Antes de alterar, confirme com o usuário o que vai ser feito; depois, mostre o link devolvido.`;

const MAX_PERIOD_DAYS = 400;
const ATTENDANCE_MAX_EVENTS = 200;

const BLOCK_MESSAGES = {
  write_disabled:
    'Esta organização não permite que a IA altere dados. O owner pode liberar em Configuração → IA → Permitir alterações.',
  tool_disabled: 'Esta ferramenta está desligada nesta organização. O owner pode ligá-la em Configuração → IA.',
} as const;

/** Códigos dos casos de uso (domínio) → mensagem para a IA. */
const WRITE_ERROR_MESSAGES: Record<string, string> = {
  not_found: 'Evento não encontrado nesta organização.',
  piece_not_found: 'Obra não encontrada nesta organização.',
  piece_deleted: 'A obra foi excluída e não pode entrar no programa.',
  invalid_type: 'Tipo de evento inválido.',
  invalid_dates: 'Datas inválidas: o fim não pode ser antes do início.',
  cannot_create_event: 'Você não tem permissão para criar eventos nesta organização.',
  not_a_member: 'Você não é membro desta organização.',
  create_failed: 'Não foi possível criar o evento agora. Tente de novo.',
  invalid_title: 'Título inválido.',
  invalid_category: 'Categoria inválida.',
  duplicate_title: 'Já existe outra obra com este título.',
  distributed_single_unit: 'Esta obra aceita só um trecho por item.',
  single_single_unit: 'Esta obra aceita só um trecho por item.',
  distributed_general_score_only: 'Nesta obra só dá para usar trechos da grade geral.',
  invalid_unit_file: 'Trecho de um arquivo que não é partitura desta obra.',
  duplicate_toc_entry: 'O mesmo trecho foi pedido duas vezes no item.',
  duplicate_unit_file: 'O mesmo arquivo foi pedido duas vezes no item.',
};

function writeError(code: string, fallback: string): ToolInputError {
  return new ToolInputError(code, WRITE_ERROR_MESSAGES[code] ?? `${fallback} (${code}).`);
}

function programItemToInput(item: ProgramItemDetail): ProgramItemInput {
  return {
    pieceId: item.pieceId,
    notes: item.notes,
    status: item.status,
    units: item.units
      .slice()
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((unit, index) => ({
        pieceFileId: unit.pieceFileId,
        sortOrder: index,
        startPage: unit.startPage,
        endPage: unit.endPage,
        startMeasure: unit.startMeasure,
        endMeasure: unit.endMeasure,
        navigationShortcutId: unit.navigationShortcutId,
        pieceFileTocEntryId: unit.pieceFileTocEntryId,
        label: unit.label,
      })),
  };
}

function sortedProgram(event: EventDetail): ProgramItemDetail[] {
  return event.program.slice().sort((a, b) => a.sortOrder - b.sortOrder);
}

const ACCESS_MESSAGES: Record<string, string> = {
  mcp_org_not_allowed:
    'Organização não encontrada, ou o conector não está liberado e ligado nela para você (só owners e admins). Use listar_organizacoes.',
  mcp_session_invalid:
    'Esta conexão foi desconectada no Planner Musical. Conecte o Planner Musical de novo nas configurações de conectores da sua IA.',
  rate_limited: 'Muitas chamadas em pouco tempo. Espere um minuto e tente de novo.',
  not_authenticated: 'Sessão inválida. Conecte o Planner Musical de novo.',
};

type ToolContent = { type: 'text'; text: string } | { type: 'image'; data: string; mimeType: string };
type ToolResult = { content: ToolContent[]; isError?: boolean };

function jsonResult(value: unknown): ToolResult {
  return { content: [{ type: 'text', text: JSON.stringify(value, null, 1) }] };
}

function errorResult(message: string): ToolResult {
  return { content: [{ type: 'text', text: message }], isError: true };
}

const orgParam = z
  .string()
  .min(1)
  .describe('Slug da organização (de listar_organizacoes).');
const limitParam = z.number().int().min(1).max(200).optional().describe('Itens por página (padrão 50, máximo 200).');
const cursorParam = z.string().optional().describe('Valor de proximoCursor da página anterior.');
const dateParam = (what: string) => z.string().describe(`${what} (YYYY-MM-DD, dia local da organização).`);

function resolvePeriod(org: McpOrganization, from: string, to: string) {
  if (!isLocalDate(from) || !isLocalDate(to)) {
    throw new ToolInputError('invalid_date', 'Datas devem estar no formato YYYY-MM-DD.');
  }
  if (from > to) {
    throw new ToolInputError('invalid_period', 'A data inicial é posterior à final.');
  }
  if (addLocalDays(from, MAX_PERIOD_DAYS) < to) {
    throw new ToolInputError('period_too_long', `Use períodos de até ${MAX_PERIOD_DAYS} dias.`);
  }
  return {
    fromInstant: startOfLocalDay(from, org.timeZone),
    toInstantExclusive: startOfNextLocalDay(to, org.timeZone),
  };
}

async function mapInBatches<T, R>(items: T[], size: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = [];
  for (let index = 0; index < items.length; index += size) {
    results.push(...(await Promise.all(items.slice(index, index + size).map(fn))));
  }
  return results;
}

export function createKairosMcpServer(deps: McpDeps): McpServer {
  const server = new McpServer(
    { name: MCP_SERVER_NAME, version: MCP_SERVER_VERSION, title: 'Planner Musical' },
    { instructions: SERVER_INSTRUCTIONS },
  );

  /**
   * Envolve toda ferramenta: autoriza a org, registra uso (sem argumentos nem resultado)
   * e traduz erros em mensagens para a IA.
   */
  function orgTool<Args extends { organizacao: string }>(
    tool: string,
    run: (
      org: McpOrganization,
      links: LinkBuilder,
      args: Args,
    ) => Promise<{ value: unknown; count: number | null; extraContent?: ToolContent[] }>,
  ) {
    return async (args: Args): Promise<ToolResult> => {
      const started = Date.now();
      let org: McpOrganization | null = null;
      try {
        org = await deps.access.authorize(args.organizacao);
        const block = mcpToolBlock(tool, org);
        if (block) {
          throw new ToolInputError(block, BLOCK_MESSAGES[block]);
        }
        const links = createLinkBuilder(deps.appUrl, org.slug);
        const { value, count, extraContent } = await run(org, links, args);
        await deps.access.log({
          organizationId: org.id,
          tool,
          ok: true,
          errorCode: null,
          durationMs: Date.now() - started,
          resultCount: count,
        });
        const result = jsonResult(value);
        if (extraContent) {
          result.content.push(...extraContent);
        }
        return result;
      } catch (error) {
        const code =
          error instanceof McpAccessError || error instanceof ToolInputError ? error.code : 'internal_error';
        await deps.access
          .log({
            organizationId: org?.id ?? null,
            tool,
            ok: false,
            errorCode: code,
            durationMs: Date.now() - started,
            resultCount: null,
          })
          .catch(() => undefined);
        if (error instanceof McpAccessError) {
          return errorResult(ACCESS_MESSAGES[error.code] ?? 'Acesso negado.');
        }
        if (error instanceof ToolInputError) {
          return errorResult(error.message);
        }
        console.error(`[mcp] ${tool} failed`, error);
        return errorResult('Não foi possível consultar o Planner Musical agora. Tente de novo em instantes.');
      }
    };
  }

  const readOnly = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };
  const writes = (idempotent: boolean) => ({
    readOnlyHint: false,
    destructiveHint: false,
    idempotentHint: idempotent,
    openWorldHint: false,
  });

  // -------------------------------------------------------------------------
  // Meta
  // -------------------------------------------------------------------------

  server.registerTool(
    'listar_organizacoes',
    {
      title: 'Listar organizações',
      description:
        'Organizações em que você pode usar este conector (você é owner ou admin e o conector está ligado). Devolve o slug usado pelas outras ferramentas e o fuso horário.',
      annotations: readOnly,
    },
    async () => {
      try {
        const orgs = await deps.access.listOrganizations();
        return jsonResult({
          organizacoes: orgs.map((org) => ({
            slug: org.slug,
            nome: org.name,
            fuso: org.timeZone,
            seuPapel: org.accessRole,
          })),
          observacao:
            orgs.length === 0
              ? 'Nenhuma organização disponível. O conector precisa estar liberado pela equipe do Planner Musical e ligado pelo owner em Configuração → Conectar à sua IA.'
              : undefined,
        });
      } catch (error) {
        if (error instanceof McpAccessError) {
          return errorResult(ACCESS_MESSAGES[error.code] ?? 'Acesso negado.');
        }
        console.error('[mcp] listar_organizacoes failed', error);
        return errorResult('Não foi possível consultar o Planner Musical agora.');
      }
    },
  );

  server.registerTool(
    'obter_organizacao',
    {
      title: 'Dados da organização',
      description:
        'Nome, slug, fuso, link e imagem (logo) da organização, para usar em documentos (releases, programas, certificados, ofícios). A imagem vem como conteúdo de imagem e também como link temporário (válido por 1 hora).',
      inputSchema: { organizacao: orgParam },
      annotations: readOnly,
    },
    orgTool('obter_organizacao', async (org, _links, args) => {
      void args;
      const profile = await deps.organizations.getProfile(org.id);
      const image = profile.imageStorageKey
        ? await deps.organizations.loadImage(org.id, profile.imageStorageKey).catch((error: unknown) => {
            console.warn('[mcp] obter_organizacao image failed', error);
            return null;
          })
        : null;
      const inline = image && image.data && image.mimeType.startsWith('image/') && image.mimeType !== 'image/svg+xml';
      return {
        value: {
          nome: org.name,
          slug: org.slug,
          fuso: org.timeZone,
          link: `${deps.appUrl.replace(/\/+$/, '')}/${encodeURIComponent(org.slug)}`,
          regulamento: profile.rulesTitle,
          imagem: image
            ? { tipo: image.mimeType, link: image.url, linkValidoPor: '1 hora', enviadaAbaixo: Boolean(inline) }
            : null,
          observacao: profile.imageStorageKey ? undefined : 'A organização não tem imagem cadastrada.',
        },
        count: 1,
        extraContent: inline ? [{ type: 'image', data: image.data, mimeType: image.mimeType }] : undefined,
      };
    }),
  );

  server.registerTool(
    'glossario',
    {
      title: 'Glossário',
      description:
        'Explica os termos do Planner Musical (formação, naipe, parte, divisão, papéis, execução, programa) e o que o conector não mostra.',
      annotations: readOnly,
    },
    async () => ({ content: [{ type: 'text', text: GLOSSARY_MARKDOWN }] }),
  );

  // -------------------------------------------------------------------------
  // Repertório
  // -------------------------------------------------------------------------

  server.registerTool(
    'buscar_repertorio',
    {
      title: 'Buscar no repertório',
      description:
        'Busca obras do acervo por texto (título, outros nomes, compositor), categoria, tema ou formação. Devolve categoria, temas, partes vinculadas e execuções no ano. Para histórico por período use historico_execucao; para detalhes, obter_peca.',
      inputSchema: {
        organizacao: orgParam,
        texto: z.string().optional().describe('Trecho do título, outro nome ou compositor.'),
        categoria: z.string().optional().describe('Nome ou id da categoria.'),
        tema: z.string().optional().describe('Nome ou id do tema.'),
        formacao: z.string().optional().describe('Nome ou id da formação: só obras ligadas a ela.'),
        ordem: z
          .enum(['titulo', 'mais_recentes'])
          .optional()
          .describe('titulo (padrão) ou mais_recentes (cadastradas por último).'),
        limite: limitParam,
        cursor: cursorParam,
      },
      annotations: readOnly,
    },
    orgTool('buscar_repertorio', async (org, links, args) => {
      const [categories, themes, groups] = await Promise.all([
        deps.pieceCategories.listForOrg(org.id),
        deps.pieceThemes.listForOrg(org.id),
        args.formacao ? deps.groups.listForOrg(org.id) : Promise.resolve([]),
      ]);
      const category = args.categoria ? findByNameOrId(categories, args.categoria, 'categoria') : null;
      const theme = args.tema ? findByNameOrId(themes, args.tema, 'tema') : null;
      const group = args.formacao ? findByNameOrId(groups, args.formacao, 'formação') : null;

      const pieces = await deps.pieces.search(org.id, {
        query: args.texto?.trim() || undefined,
        categoryId: category?.id,
        themeIds: theme ? [theme.id] : undefined,
        groupId: group?.id,
        sort: args.ordem === 'mais_recentes' ? 'created_desc' : 'title_asc',
      });
      const themesById = new Map(themes.map((item) => [item.id, item]));
      const page = paginate(pieces, args.limite, args.cursor);
      return {
        value: {
          total: pieces.length,
          pecas: page.items.map((piece) => mapPieceListItem(piece, themesById, links)),
          proximoCursor: page.nextCursor,
        },
        count: page.items.length,
      };
    }),
  );

  server.registerTool(
    'obter_peca',
    {
      title: 'Detalhes de uma obra',
      description:
        'Ficha completa de uma obra: compositor, descrição, observações, categoria, temas, formações, arquivos (com as partes de cada um e o sumário de trechos) e execuções recentes. Os arquivos em si (PDF, áudio) não são enviados.',
      inputSchema: {
        organizacao: orgParam,
        peca_id: z.string().uuid().describe('id da obra (de buscar_repertorio ou historico_execucao).'),
      },
      annotations: readOnly,
    },
    orgTool('obter_peca', async (org, links, args) => {
      const piece = await deps.pieces.getById(org.id, args.peca_id);
      if (!piece || piece.deletedAt) {
        throw new ToolInputError('not_found', 'Obra não encontrada nesta organização.');
      }
      const [parts, tocEntries, history] = await Promise.all([
        deps.parts.listForOrg(org.id),
        deps.tocEntries.listForPiece(org.id, piece.id),
        deps.events.getPieceEventHistory(org.id, piece.id),
      ]);
      return {
        value: mapPieceDetail({
          piece,
          partsById: new Map(parts.map((part) => [part.id, part])),
          tocEntries,
          history,
          timeZone: org.timeZone,
          links,
          recentEventsLimit: 20,
        }),
        count: 1,
      };
    }),
  );

  server.registerTool(
    'historico_execucao',
    {
      title: 'Histórico de execução do repertório',
      description:
        'Quantas vezes cada obra foi tocada num período (itens de programa marcados como tocados em eventos não cancelados), quantas foram puladas ou ficaram sem marcação, a última execução de todo o histórico e as execuções por mês. Inclui obras nunca tocadas. Use nao_tocadas_desde para achar obras paradas (ex.: montar um programa com o que não se toca há um ano).',
      inputSchema: {
        organizacao: orgParam,
        de: dateParam('Início do período'),
        ate: dateParam('Fim do período, inclusive'),
        formacao: z.string().optional().describe('Nome ou id da formação.'),
        tipo_evento: z.string().optional().describe('Nome ou id do tipo de evento (ex.: Concerto).'),
        categoria: z.string().optional().describe('Nome ou id da categoria de obra.'),
        nao_tocadas_desde: z
          .string()
          .optional()
          .describe('YYYY-MM-DD: só obras cuja última execução é anterior a este dia (ou que nunca foram tocadas).'),
        ordem: z
          .enum(['mais_tocadas', 'menos_tocadas', 'titulo', 'ultima_execucao'])
          .optional()
          .describe('Padrão: mais_tocadas.'),
        limite: limitParam,
        cursor: cursorParam,
      },
      annotations: readOnly,
    },
    orgTool('historico_execucao', async (org, links, args) => {
      const period = resolvePeriod(org, args.de, args.ate);
      if (args.nao_tocadas_desde && !isLocalDate(args.nao_tocadas_desde)) {
        throw new ToolInputError('invalid_date', 'nao_tocadas_desde deve estar no formato YYYY-MM-DD.');
      }
      const [categories, groups, eventTypes] = await Promise.all([
        deps.pieceCategories.listForOrg(org.id),
        args.formacao ? deps.groups.listForOrg(org.id, { includeArchived: true }) : Promise.resolve([]),
        args.tipo_evento ? deps.eventTypes.list(org.id) : Promise.resolve([]),
      ]);
      const category = args.categoria ? findByNameOrId(categories, args.categoria, 'categoria') : null;
      const group = args.formacao ? findByNameOrId(groups, args.formacao, 'formação') : null;
      const eventType = args.tipo_evento ? findByNameOrId(eventTypes, args.tipo_evento, 'tipo de evento') : null;

      const report = await deps.repertoireReport.load(org.id, {
        from: period.fromInstant,
        to: period.toInstantExclusive,
        groupIds: group ? [group.id] : [],
        eventTypeIds: eventType ? [eventType.id] : [],
        categoryIds: category ? [category.id] : [],
      });

      let rows = report.pieces;
      if (args.nao_tocadas_desde) {
        const cutoff = startOfLocalDay(args.nao_tocadas_desde, org.timeZone).getTime();
        rows = rows.filter((row) => !row.lastPerformedAt || new Date(row.lastPerformedAt).getTime() < cutoff);
      }
      const byTitle = (a: { title: string }, b: { title: string }) => a.title.localeCompare(b.title, 'pt-BR');
      rows = rows.slice().sort((a, b) => {
        switch (args.ordem) {
          case 'menos_tocadas':
            return a.performances - b.performances || byTitle(a, b);
          case 'titulo':
            return byTitle(a, b);
          case 'ultima_execucao':
            return (a.lastPerformedAt ?? '').localeCompare(b.lastPerformedAt ?? '') || byTitle(a, b);
          default:
            return b.performances - a.performances || byTitle(a, b);
        }
      });

      const page = paginate(rows, args.limite, args.cursor);
      const mapped = mapRepertoireReport({
        report: { ...report, pieces: page.items },
        categoriesById: new Map(categories.map((item) => [item.id, item])),
        timeZone: org.timeZone,
        links,
      });
      return {
        value: { periodo: { de: args.de, ate: args.ate }, totalPecas: rows.length, ...mapped, proximoCursor: page.nextCursor },
        count: page.items.length,
      };
    }),
  );

  // -------------------------------------------------------------------------
  // Agenda
  // -------------------------------------------------------------------------

  async function listEventsInPeriod(
    org: McpOrganization,
    from: string,
    to: string,
    filters: { formacao?: string; tipo_evento?: string; natureza?: string },
  ): Promise<EventListItem[]> {
    const period = resolvePeriod(org, from, to);
    const [groups, eventTypes] = await Promise.all([
      filters.formacao ? deps.groups.listForOrg(org.id, { includeArchived: true }) : Promise.resolve([]),
      filters.tipo_evento ? deps.eventTypes.list(org.id) : Promise.resolve([]),
    ]);
    const group = filters.formacao ? findByNameOrId(groups, filters.formacao, 'formação') : null;
    const eventType = filters.tipo_evento ? findByNameOrId(eventTypes, filters.tipo_evento, 'tipo de evento') : null;

    const events = await deps.events.listInRange(org.id, {
      from: period.fromInstant.toISOString(),
      to: period.toInstantExclusive.toISOString(),
      typeId: eventType?.id ?? null,
    });
    return events.filter(
      (event) =>
        (!group || event.groups.some((item) => item.id === group.id)) &&
        (!filters.natureza || event.typeKind === filters.natureza),
    );
  }

  const kindParam = z
    .enum(['rehearsal', 'service', 'class', 'special'])
    .optional()
    .describe('Natureza: rehearsal (ensaio), service (apresentação), class (aula), special (especial).');

  server.registerTool(
    'listar_eventos',
    {
      title: 'Listar eventos',
      description:
        'Eventos da agenda num período, em ordem de data: tipo, natureza, local, formações, número de convidados avulsos e de itens no programa, e se foi cancelado. Para programa, convocados e ausências de um evento use obter_evento.',
      inputSchema: {
        organizacao: orgParam,
        de: dateParam('Início do período'),
        ate: dateParam('Fim do período, inclusive'),
        formacao: z.string().optional().describe('Nome ou id da formação.'),
        tipo_evento: z.string().optional().describe('Nome ou id do tipo de evento.'),
        natureza: kindParam,
        incluir_cancelados: z.boolean().optional().describe('Padrão: true.'),
        limite: limitParam,
        cursor: cursorParam,
      },
      annotations: readOnly,
    },
    orgTool('listar_eventos', async (org, links, args) => {
      let events = await listEventsInPeriod(org, args.de, args.ate, args);
      if (args.incluir_cancelados === false) {
        events = events.filter((event) => event.cancelledAt == null);
      }
      const page = paginate(events, args.limite, args.cursor);
      return {
        value: {
          periodo: { de: args.de, ate: args.ate, fuso: org.timeZone },
          total: events.length,
          eventos: page.items.map((event) => mapEventListItem(event, org.timeZone, links)),
          proximoCursor: page.nextCursor,
        },
        count: page.items.length,
      };
    }),
  );

  server.registerTool(
    'obter_evento',
    {
      title: 'Detalhes de um evento',
      description:
        'Evento completo: data, local, observações, formações, programa em ordem (com o trecho do sumário de cada item e a situação tocado/pulado/planejado) e lista de convocados com quem foi marcado ausente.',
      inputSchema: {
        organizacao: orgParam,
        evento_id: z.string().uuid().describe('id do evento (de listar_eventos).'),
      },
      annotations: readOnly,
    },
    orgTool('obter_evento', async (org, links, args) => {
      const event = await deps.events.getById(org.id, args.evento_id);
      if (!event) {
        throw new ToolInputError('not_found', 'Evento não encontrado nesta organização.');
      }
      const groupIds = event.groups.map((group) => group.id);
      const [audience, absences] = await Promise.all([
        groupIds.length > 0 ? deps.assignments.listForGroups(org.id, groupIds) : Promise.resolve([]),
        deps.eventAbsences.listForEvent(org.id, event.id),
      ]);
      const groupNames = new Map(event.groups.map((group) => [group.id, group.name]));
      const roster = new Map<string, EventRosterEntry>();
      for (const row of audience) {
        const entry = roster.get(row.musicianId) ?? { musicianId: row.musicianId, name: row.musicianName, groups: [] };
        const groupName = groupNames.get(row.groupId);
        if (groupName && !entry.groups.includes(groupName)) {
          entry.groups.push(groupName);
        }
        roster.set(row.musicianId, entry);
      }
      for (const musician of event.musicians) {
        if (!roster.has(musician.id)) {
          roster.set(musician.id, { musicianId: musician.id, name: musician.fullName, groups: [] });
        }
      }
      return {
        value: mapEventDetail({
          event,
          roster: [...roster.values()],
          absentMusicianIds: new Set(absences.map((absence) => absence.musicianId)),
          timeZone: org.timeZone,
          links,
        }),
        count: 1,
      };
    }),
  );

  server.registerTool(
    'relatorio_frequencia',
    {
      title: 'Relatório de frequência',
      description: `Presenças e ausências num período, por músico e por naipe, considerando eventos já ocorridos e não cancelados. Convocados = membros das formações do evento + convidados avulsos; quem não foi marcado ausente conta como presente. Usa as atribuições atuais das formações. ${ENSEMBLE_TERMS_SHORT}`,
      inputSchema: {
        organizacao: orgParam,
        de: dateParam('Início do período'),
        ate: dateParam('Fim do período, inclusive'),
        formacao: z.string().optional().describe('Nome ou id da formação.'),
        tipo_evento: z.string().optional().describe('Nome ou id do tipo de evento.'),
        natureza: kindParam,
      },
      annotations: readOnly,
    },
    orgTool('relatorio_frequencia', async (org, _links, args) => {
      const now = deps.now().getTime();
      const events = (await listEventsInPeriod(org, args.de, args.ate, args)).filter(
        (event) => event.cancelledAt == null && new Date(event.startsAt).getTime() <= now,
      );
      if (events.length > ATTENDANCE_MAX_EVENTS) {
        throw new ToolInputError(
          'too_many_events',
          `O período tem ${events.length} eventos; o limite é ${ATTENDANCE_MAX_EVENTS}. Use um período menor ou filtre por formação ou natureza.`,
        );
      }

      const groupIds = [...new Set(events.flatMap((event) => event.groups.map((group) => group.id)))];
      const [absencesByEvent, assignmentsByGroup] = await Promise.all([
        mapInBatches(events, 10, (event) => deps.eventAbsences.listForEvent(org.id, event.id)),
        mapInBatches(groupIds, 5, (groupId) => deps.assignments.listForGroup(org.id, groupId)),
      ]);

      const groupNames = new Map(events.flatMap((event) => event.groups.map((group) => [group.id, group.name] as const)));
      const members: AttendanceMember[] = assignmentsByGroup.flat().map((assignment) => ({
        musicianId: assignment.musicianId,
        musicianName: assignment.musicianName,
        groupId: assignment.groupId,
        groupName: groupNames.get(assignment.groupId) ?? assignment.groupName,
        sectionName: assignment.sectionName,
      }));
      // Uma linha por músico/formação (um músico pode ter mais de uma atribuição na mesma formação).
      const uniqueMembers = [
        ...new Map(members.map((member) => [`${member.groupId}::${member.musicianId}`, member])).values(),
      ];

      const summary = summarizeAttendance({
        events: events.map((event, index) => ({
          id: event.id,
          groupIds: event.groups.map((group) => group.id),
          musicianIds: event.musicians.map((musician) => musician.id),
          absentMusicianIds: new Set(absencesByEvent[index].map((absence) => absence.musicianId)),
        })),
        members: uniqueMembers,
        musicianNames: new Map(events.flatMap((event) => event.musicians.map((m) => [m.id, m.fullName] as const))),
      });
      return {
        value: {
          periodo: { de: args.de, ate: args.ate, ateHoje: toLocalDate(deps.now(), org.timeZone) },
          ...summary,
        },
        count: summary.musicos.length,
      };
    }),
  );

  // -------------------------------------------------------------------------
  // Formação
  // -------------------------------------------------------------------------

  server.registerTool(
    'obter_formacao',
    {
      title: 'Formações, naipes e músicos',
      description: `Estrutura das formações: naipes, partes de cada naipe e músicos atribuídos (nome, parte e papel musical). Sem contatos. ${ENSEMBLE_TERMS_SHORT}`,
      inputSchema: {
        organizacao: orgParam,
        formacao: z.string().optional().describe('Nome ou id de uma formação. Sem isso, todas as ativas.'),
        incluir_arquivadas: z.boolean().optional().describe('Padrão: false.'),
      },
      annotations: readOnly,
    },
    orgTool('obter_formacao', async (org, links, args) => {
      const [groups, parts] = await Promise.all([
        deps.groups.listForOrg(org.id, { includeArchived: args.incluir_arquivadas === true || Boolean(args.formacao) }),
        deps.parts.listForOrg(org.id),
      ]);
      const selected = args.formacao ? [findByNameOrId(groups, args.formacao, 'formação')] : groups;
      const partsById = new Map<string, PartWithDivisions>(parts.map((part) => [part.id, part]));

      const mapped = await mapInBatches(selected, 3, async (group) => {
        const [sections, partIdsBySection, assignments] = await Promise.all([
          deps.sections.listForGroup(org.id, group.id),
          deps.sections.listPartIdsByGroup(org.id, group.id),
          deps.assignments.listForGroup(org.id, group.id),
        ]);
        return mapEnsembleGroup(
          {
            id: group.id,
            name: group.name,
            kind: group.kind,
            sections: sections.map((section) => ({
              id: section.id,
              name: section.name,
              sortOrder: section.sortOrder,
              partIds: partIdsBySection.get(section.id) ?? [],
            })),
            assignments,
          },
          partsById,
          links,
        );
      });
      return { value: { formacoes: mapped }, count: mapped.length };
    }),
  );

  // -------------------------------------------------------------------------
  // Instrumentos
  // -------------------------------------------------------------------------

  server.registerTool(
    'listar_instrumentos',
    {
      title: 'Acervo de instrumentos',
      description:
        'Instrumentos do acervo: patrimônio, marca, modelo, número de série, valor estimado, estado de conservação, situação e, se emprestado, com quem está e até quando.',
      inputSchema: {
        organizacao: orgParam,
        situacao: z
          .enum(['disponivel', 'emprestado', 'manutencao', 'baixado'])
          .optional()
          .describe('Filtra pela situação.'),
        texto: z.string().optional().describe('Trecho do nome, patrimônio, marca, modelo ou parte.'),
        limite: limitParam,
        cursor: cursorParam,
      },
      annotations: readOnly,
    },
    orgTool('listar_instrumentos', async (org, links, args) => {
      const all = await deps.instruments.listForOrg(org.id);
      const text = args.texto?.trim().toLocaleLowerCase('pt-BR');
      const filtered = all.filter((instrument) => {
        if (args.situacao === 'emprestado' && !instrument.openLoan) return false;
        if (args.situacao === 'disponivel' && (instrument.openLoan || instrument.status !== 'available')) return false;
        if (args.situacao === 'manutencao' && instrument.status !== 'maintenance') return false;
        if (args.situacao === 'baixado' && instrument.status !== 'retired') return false;
        if (text) {
          const haystack = [instrument.name, instrument.assetTag, instrument.brand, instrument.model, instrument.partName]
            .filter(Boolean)
            .join(' ')
            .toLocaleLowerCase('pt-BR');
          if (!haystack.includes(text)) return false;
        }
        return true;
      });
      const page = paginate(filtered, args.limite, args.cursor);
      return {
        value: {
          total: filtered.length,
          instrumentos: page.items.map((instrument) => mapInstrument(instrument, org.timeZone, links)),
          proximoCursor: page.nextCursor,
        },
        count: page.items.length,
      };
    }),
  );

  // -------------------------------------------------------------------------
  // Escrita (permissão separada + liga/desliga por ferramenta)
  // -------------------------------------------------------------------------

  async function loadEventOrFail(org: McpOrganization, eventId: string): Promise<EventDetail> {
    const event = await deps.events.getById(org.id, eventId);
    if (!event) {
      throw new ToolInputError('not_found', 'Evento não encontrado nesta organização.');
    }
    return event;
  }

  async function saveProgram(org: McpOrganization, eventId: string, items: ProgramItemInput[]): Promise<EventDetail> {
    const result = await setEventProgram(deps.events, deps.pieces, deps.tocEntries, org.id, eventId, items);
    if (!result.ok) {
      throw writeError(result.error, 'Não foi possível salvar o programa');
    }
    return result.value;
  }

  function programSummary(event: EventDetail, links: LinkBuilder) {
    return {
      eventoId: event.id,
      link: links.event(event.id),
      programa: sortedProgram(event).map((item, index) => ({
        ordem: index + 1,
        itemId: item.id,
        pecaId: item.pieceId,
        peca: item.pieceTitle,
      })),
    };
  }

  server.registerTool(
    'criar_evento',
    {
      title: 'Criar evento',
      description:
        'Cria um evento avulso (não recorrente) na agenda. Tipos de evento e formações aceitam nome ou id. Horários no fuso da organização. Confirme os dados com o usuário antes de criar.',
      inputSchema: {
        organizacao: orgParam,
        tipo_evento: z.string().min(1).describe('Nome ou id do tipo de evento (ex.: Ensaio, Concerto).'),
        inicio: z.string().describe('Início, "YYYY-MM-DD HH:mm" no fuso da organização.'),
        fim: z.string().optional().describe('Fim, "YYYY-MM-DD HH:mm" (opcional).'),
        titulo: z.string().max(200).optional().describe('Título próprio; sem ele aparece o nome do tipo.'),
        local: z.string().max(300).optional(),
        observacoes: z.string().max(5000).optional(),
        formacoes: z.array(z.string()).max(20).optional().describe('Formações convocadas (nome ou id).'),
      },
      annotations: writes(false),
    },
    orgTool('criar_evento', async (org, links, args) => {
      const startsAt = localDateTimeToInstant(args.inicio, org.timeZone);
      const endsAt = args.fim ? localDateTimeToInstant(args.fim, org.timeZone) : null;
      if (!startsAt || (args.fim && !endsAt)) {
        throw new ToolInputError('invalid_date', 'Use datas no formato "YYYY-MM-DD HH:mm".');
      }
      const [eventTypes, groups] = await Promise.all([
        deps.eventTypes.list(org.id),
        args.formacoes?.length ? deps.groups.listForOrg(org.id) : Promise.resolve([]),
      ]);
      const eventType = findByNameOrId(eventTypes, args.tipo_evento, 'tipo de evento');
      const groupIds = [...new Set((args.formacoes ?? []).map((name) => findByNameOrId(groups, name, 'formação').id))];

      // Mesmo caso de uso da agenda do app: checa permissão, valida datas e público e
      // inclui o próprio criador como convidado se ele tiver cadastro de músico.
      const result = await scheduleEvent(
        deps.events,
        deps.memberships,
        deps.musicians,
        deps.assignments,
        deps.orgRepo,
        org.id,
        org.userId,
        {
          typeId: eventType.id,
          title: args.titulo?.trim() || null,
          startsAt: startsAt.toISOString(),
          endsAt: endsAt?.toISOString() ?? null,
          location: args.local?.trim() || null,
          notes: args.observacoes?.trim() || null,
          groupIds,
          musicianIds: [],
        },
      );
      if (!result.ok) {
        throw writeError(result.error, 'Não foi possível criar o evento');
      }
      const event = result.value;
      return {
        value: { criado: true, evento: mapEventDetail({ event, roster: [], absentMusicianIds: new Set(), timeZone: org.timeZone, links }) },
        count: 1,
      };
    }),
  );

  server.registerTool(
    'adicionar_ao_programa',
    {
      title: 'Adicionar ao programa',
      description:
        'Inclui obras no programa de um evento. Cada item é uma obra (peca_id, de buscar_repertorio) e, se quiser, trechos do sumário (trechoId, de obter_peca). Por padrão entram no fim; use posicao para inserir antes de um item. O resto do programa fica como está.',
      inputSchema: {
        organizacao: orgParam,
        evento_id: z.string().uuid().describe('id do evento (de listar_eventos).'),
        itens: z
          .array(
            z.object({
              peca_id: z.string().uuid(),
              trechos: z.array(z.string().uuid()).max(30).optional().describe('trechoId do sumário da obra.'),
              observacoes: z.string().max(2000).optional(),
            }),
          )
          .min(1)
          .max(50),
        posicao: z
          .number()
          .int()
          .min(1)
          .optional()
          .describe('Posição (1 = primeiro) em que o primeiro item novo entra. Sem isso, no fim.'),
      },
      annotations: writes(false),
    },
    orgTool('adicionar_ao_programa', async (org, links, args) => {
      const event = await loadEventOrFail(org, args.evento_id);
      const current = sortedProgram(event).map(programItemToInput);

      const pieceIds = [...new Set(args.itens.map((item) => item.peca_id))];
      const tocByPiece = new Map(
        await Promise.all(
          pieceIds.map(async (pieceId) => [pieceId, await deps.tocEntries.listForPiece(org.id, pieceId)] as const),
        ),
      );
      const added: ProgramItemInput[] = args.itens.map((item) => {
        const entries = tocByPiece.get(item.peca_id) ?? [];
        const units = (item.trechos ?? []).map((entryId, index) => {
          const entry = entries.find((candidate) => candidate.id === entryId);
          if (!entry) {
            throw new ToolInputError('invalid_toc_entry', `Trecho ${entryId} não pertence à obra ${item.peca_id}. Use os trechoId de obter_peca.`);
          }
          return { pieceFileId: entry.pieceFileId, pieceFileTocEntryId: entry.id, sortOrder: index };
        });
        return { pieceId: item.peca_id, notes: item.observacoes?.trim() || null, status: 'planned', units };
      });

      const at = Math.min(Math.max((args.posicao ?? current.length + 1) - 1, 0), current.length);
      const saved = await saveProgram(org, event.id, [...current.slice(0, at), ...added, ...current.slice(at)]);
      return { value: { adicionados: added.length, ...programSummary(saved, links) }, count: added.length };
    }),
  );

  server.registerTool(
    'reordenar_programa',
    {
      title: 'Reordenar programa',
      description:
        'Define a nova ordem do programa de um evento. Passe todos os itemId do programa (de obter_evento), cada um uma vez, na ordem desejada. Não tira nem acrescenta obras.',
      inputSchema: {
        organizacao: orgParam,
        evento_id: z.string().uuid().describe('id do evento.'),
        ordem: z.array(z.string().uuid()).min(1).max(200).describe('itemId de todos os itens, na nova ordem.'),
      },
      annotations: writes(true),
    },
    orgTool('reordenar_programa', async (org, links, args) => {
      const event = await loadEventOrFail(org, args.evento_id);
      const program = sortedProgram(event);
      const byId = new Map(program.map((item) => [item.id, item]));
      const unique = new Set(args.ordem);
      if (unique.size !== args.ordem.length || args.ordem.length !== program.length || args.ordem.some((id) => !byId.has(id))) {
        throw new ToolInputError(
          'invalid_order',
          `Passe exatamente os ${program.length} itemId do programa atual, cada um uma vez. Consulte obter_evento para os ids.`,
        );
      }
      const saved = await saveProgram(
        org,
        event.id,
        args.ordem.map((id) => programItemToInput(byId.get(id)!)),
      );
      return { value: programSummary(saved, links), count: program.length };
    }),
  );

  server.registerTool(
    'editar_obra',
    {
      title: 'Editar cadastro de obra',
      description:
        'Altera o cadastro de uma obra. Só os campos enviados mudam; envie texto vazio para apagar compositor, descrição ou observações. outros_nomes e temas substituem a lista inteira. Categoria e temas aceitam nome ou id. Arquivos, partes e acesso não são alterados.',
      inputSchema: {
        organizacao: orgParam,
        peca_id: z.string().uuid().describe('id da obra (de buscar_repertorio).'),
        titulo: z.string().min(1).max(300).optional(),
        compositor: z.string().max(300).optional(),
        outros_nomes: z.array(z.string().max(300)).max(30).optional().describe('Nomes alternativos (substitui a lista).'),
        descricao: z.string().max(10000).optional(),
        observacoes: z.string().max(10000).optional(),
        categoria: z.string().optional().describe('Nome ou id da categoria.'),
        temas: z.array(z.string()).max(30).optional().describe('Nomes ou ids dos temas (substitui a lista).'),
      },
      annotations: writes(true),
    },
    orgTool('editar_obra', async (org, links, args) => {
      const piece = await deps.pieces.getById(org.id, args.peca_id);
      if (!piece || piece.deletedAt) {
        throw new ToolInputError('not_found', 'Obra não encontrada nesta organização.');
      }
      const [categories, themes] = await Promise.all([
        args.categoria ? deps.pieceCategories.listForOrg(org.id) : Promise.resolve([]),
        args.temas ? deps.pieceThemes.listForOrg(org.id) : Promise.resolve([]),
      ]);
      const categoryId = args.categoria ? findByNameOrId(categories, args.categoria, 'categoria').id : piece.categoryId;
      const themeIds = args.temas
        ? [...new Set(args.temas.map((name) => findByNameOrId(themes, name, 'tema').id))]
        : undefined;

      const result = await updatePiece(deps.pieces, org.id, piece.id, {
        title: args.titulo ?? piece.title,
        categoryId,
        composer: args.compositor ?? piece.composer,
        description: args.descricao ?? piece.description,
        notes: args.observacoes ?? piece.notes,
        aliases: args.outros_nomes ?? piece.aliases,
        themeIds,
      });
      if (!result.ok) {
        throw writeError(result.error, 'Não foi possível salvar a obra');
      }
      const saved = result.value;
      return {
        value: {
          atualizada: true,
          pecaId: saved.id,
          titulo: saved.title,
          compositor: saved.composer,
          outrosNomes: saved.aliases,
          categoria: saved.category.name,
          temas: saved.themes.map((theme) => theme.name),
          descricao: saved.description,
          observacoes: saved.notes,
          link: links.piece(saved.id),
        },
        count: 1,
      };
    }),
  );

  return server;
}

