/**
 * Catálogo das ferramentas do conector de IA (MCP): nome mostrado na configuração,
 * descrição para o owner e se a ferramenta só consulta ou altera dados.
 *
 * Padrão: consultas ligadas, escritas desligadas. A organização guarda só o que o owner
 * mudou (organizations.mcp_tool_settings) e as escritas ainda dependem da permissão
 * separada (organizations.mcp_write_enabled).
 */

export type McpToolAccess = 'read' | 'write';

export type McpToolInfo = {
  name: string;
  label: string;
  description: string;
  access: McpToolAccess;
};

export const MCP_TOOL_CATALOG: readonly McpToolInfo[] = [
  {
    name: 'obter_organizacao',
    label: 'Dados da organização',
    description: 'Nome, fuso e imagem da organização, para usar em documentos.',
    access: 'read',
  },
  {
    name: 'buscar_repertorio',
    label: 'Buscar no repertório',
    description: 'Procura obras por título, compositor, categoria, tema ou formação.',
    access: 'read',
  },
  {
    name: 'obter_peca',
    label: 'Detalhes de obra',
    description: 'Ficha da obra com arquivos, partes, sumário e execuções recentes (sem os arquivos em si).',
    access: 'read',
  },
  {
    name: 'historico_execucao',
    label: 'Histórico de execução',
    description: 'Quantas vezes cada obra foi tocada num período e há quanto tempo não é tocada.',
    access: 'read',
  },
  {
    name: 'listar_eventos',
    label: 'Listar eventos',
    description: 'Eventos da agenda num período.',
    access: 'read',
  },
  {
    name: 'obter_evento',
    label: 'Detalhes de evento',
    description: 'Programa, convocados e ausências de um evento.',
    access: 'read',
  },
  {
    name: 'relatorio_frequencia',
    label: 'Relatório de frequência',
    description: 'Presenças e ausências por músico e por naipe num período.',
    access: 'read',
  },
  {
    name: 'obter_formacao',
    label: 'Formações e naipes',
    description: 'Naipes, partes e músicos de cada formação (sem contatos).',
    access: 'read',
  },
  {
    name: 'listar_instrumentos',
    label: 'Acervo de instrumentos',
    description: 'Instrumentos, situação e empréstimos.',
    access: 'read',
  },
  {
    name: 'criar_evento',
    label: 'Criar evento',
    description: 'Cria um evento avulso na agenda (tipo, data, local, observações e formações convocadas).',
    access: 'write',
  },
  {
    name: 'adicionar_ao_programa',
    label: 'Adicionar ao programa',
    description: 'Inclui obras do acervo no programa de um evento, na posição pedida.',
    access: 'write',
  },
  {
    name: 'reordenar_programa',
    label: 'Reordenar programa',
    description: 'Muda a ordem dos itens do programa de um evento, sem tirar nem pôr obras.',
    access: 'write',
  },
  {
    name: 'editar_obra',
    label: 'Editar cadastro de obra',
    description: 'Altera título, compositor, outros nomes, descrição, observações, categoria e temas de uma obra.',
    access: 'write',
  },
];

const BY_NAME = new Map(MCP_TOOL_CATALOG.map((tool) => [tool.name, tool]));

export function getMcpToolInfo(name: string): McpToolInfo | undefined {
  return BY_NAME.get(name);
}

/** Ligada na lista da organização (sem considerar a permissão de escrita). */
export function isMcpToolSwitchedOn(name: string, settings: Record<string, boolean>): boolean {
  const override = settings[name];
  if (typeof override === 'boolean') {
    return override;
  }
  return BY_NAME.get(name)?.access !== 'write';
}

export type McpToolBlock = 'tool_disabled' | 'write_disabled';

/** Por que a ferramenta não pode rodar agora, ou null se pode. Ferramentas fora do catálogo (meta) sempre rodam. */
export function mcpToolBlock(
  name: string,
  permissions: { writeEnabled: boolean; toolSettings: Record<string, boolean> },
): McpToolBlock | null {
  const info = BY_NAME.get(name);
  if (!info) {
    return null;
  }
  if (info.access === 'write' && !permissions.writeEnabled) {
    return 'write_disabled';
  }
  return isMcpToolSwitchedOn(name, permissions.toolSettings) ? null : 'tool_disabled';
}

export function parseMcpToolSettings(value: unknown): Record<string, boolean> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return {};
  }
  const result: Record<string, boolean> = {};
  for (const [key, flag] of Object.entries(value as Record<string, unknown>)) {
    if (typeof flag === 'boolean') {
      result[key] = flag;
    }
  }
  return result;
}
