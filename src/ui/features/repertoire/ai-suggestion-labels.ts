import type { AiSuggestionError } from '@/application/ports';

/** No app da loja não há convite à compra: plano e cobrança ficam no site. */
const PLAN_CHANGE_HINT =
  import.meta.env.MODE === 'native' ? '' : ' ou fale com a equipe para mudar de plano';

const COMMON_MESSAGES: Record<AiSuggestionError, string> = {
  forbidden: 'Você não tem permissão para fazer esta análise.',
  not_found: 'Arquivo não encontrado.',
  not_a_pdf: 'A análise automática só funciona com arquivos PDF.',
  too_large: 'O PDF é grande demais para a análise automática (máximo de 50 MB).',
  rate_limited: 'Muitas análises seguidas. Tente de novo daqui a pouco.',
  quota_exceeded:
    `A organização já usou todas as análises de IA deste mês. Elas renovam no dia 1º; até lá, faça manualmente${PLAN_CHANGE_HINT}.`,
  ai_disabled: 'As análises de IA não estão disponíveis no plano atual.',
  ai_busy: 'O serviço de IA está sobrecarregado neste momento. Tente de novo em alguns minutos.',
  not_configured: 'A análise de IA ainda não está configurada no servidor.',
  not_authenticated: 'Sua sessão expirou. Entre de novo para continuar.',
  suggestion_failed: 'Não foi possível concluir a análise. Tente de novo.',
};

/** Mensagem para um erro de análise de IA; `overrides` ajusta o texto a cada tela. */
export function aiSuggestionErrorMessage(
  error: string,
  overrides: Partial<Record<AiSuggestionError, string>> = {},
): string {
  const code = error as AiSuggestionError;
  return overrides[code] ?? COMMON_MESSAGES[code] ?? COMMON_MESSAGES.suggestion_failed;
}

/** Texto que avisa o custo da análise antes do clique. */
export const AI_ANALYSIS_COST_NOTE =
  'Usa 1 análise de IA do mês da organização. Repetir a análise do mesmo arquivo não gasta de novo.';
