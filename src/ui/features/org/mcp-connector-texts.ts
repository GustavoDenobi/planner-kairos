import { MCP_TOOL_CATALOG } from '@/domain/mcp/tool-catalog';

/**
 * Textos do conector de IA (MCP). O aviso é um RASCUNHO a validar juridicamente
 * (plano-mcp-fase1.md §6.4). Ao mudar o texto, mude também MCP_NOTICE_VERSION
 * em src/application/mcp/index.ts: a versão aceita fica registrada na organização.
 */

export const MCP_NOTICE_MARKDOWN = `Com o conector ligado, os administradores desta organização podem conectar o Planner Musical a um assistente de IA de outra empresa, como o Claude (Anthropic) ou o ChatGPT (OpenAI), usando a conta pessoal ou de trabalho que eles já têm nesse serviço.

**O que o assistente pode ver:** nome e imagem da organização, repertório, agenda, programas dos eventos, formações e naipes (com os nomes dos músicos e o que cada um toca), presenças e ausências, e o acervo de instrumentos.

**O que o assistente não vê:** telefone, e-mail, data de nascimento e observações dos músicos; tarefas, envios e gravações de estudo dos alunos; os arquivos das partituras e áudios; e qualquer dado de administração da conta.

**Por padrão, o assistente só lê.** Criar eventos, montar programas e editar o cadastro de obras depende de uma permissão separada, que o owner pode dar e retirar a qualquer momento, ferramenta por ferramenta. O assistente nunca apaga nada no Planner Musical.

**Responsabilidades.** A organização é a controladora dos dados dos seus músicos. Ao conectar um assistente, os dados consultados passam a ser tratados também pela empresa desse assistente, conforme os termos e a política de privacidade dela, e não pelo Planner Musical. A organização é responsável por:

- escolher um serviço de IA compatível com as suas obrigações de proteção de dados (LGPD), principalmente em relação a dados de crianças e adolescentes;
- informar os músicos e, quando for o caso, os responsáveis, de que esses dados podem ser consultados por um assistente de IA;
- orientar os administradores a usar o conector só para as finalidades da organização.

**Controle.** Cada administrador pode desconectar as próprias IAs a qualquer momento, e o owner pode desconectar todas as IAs da organização ou desligar o conector. O Planner Musical registra quais consultas foram feitas e quando, mas não guarda as perguntas nem as respostas.`;

export const MCP_TOOL_LABELS: Record<string, string> = {
  listar_organizacoes: 'Listar organizações',
  glossario: 'Glossário',
  ...Object.fromEntries(MCP_TOOL_CATALOG.map((tool) => [tool.name, tool.label])),
};

export const MCP_EXAMPLE_PROMPTS = [
  'Escreva um release para a imprensa do nosso próximo concerto.',
  'Monte um programa de Natal de uns 60 minutos com obras que não tocamos há mais de um ano.',
  'Faça uma planilha com os músicos da orquestra por naipe e parte.',
  'Quem mais faltou aos ensaios neste semestre?',
  'Quais instrumentos estão emprestados e com devolução vencida?',
];

export const MCP_CONTACT_URL =
  'https://wa.me/5543999605857?text=Ol%C3%A1!%20Quero%20usar%20o%20conector%20de%20IA%20do%20Planner%20Musical.';
