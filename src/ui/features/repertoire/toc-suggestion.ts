import type { SuggestedTocEntry } from '@/application/ports';
import { aiSuggestionErrorMessage } from '@/ui/features/repertoire/ai-suggestion-labels';
import type { TocSuggestionResult } from '@kairos/reader/navigation';

const TOC_SUGGESTION_ERROR_OVERRIDES = {
  forbidden: 'Você não tem permissão para editar o sumário desta partitura.',
  not_a_pdf: 'Só dá para sugerir lições para arquivos PDF.',
  ai_busy:
    'O serviço de IA está sobrecarregado neste momento. Tente de novo em alguns minutos ou adicione as lições manualmente.',
  quota_exceeded:
    'A organização já usou todas as análises de IA deste mês. Adicione as lições manualmente; as análises renovam no dia 1º.',
  not_configured: 'A sugestão de lições ainda não está configurada no servidor.',
};

/** Traduz o resultado da análise para o editor de sumário. */
export function toTocSuggestionResult(
  result: { ok: true; value: SuggestedTocEntry[] } | { ok: false; error: string },
): TocSuggestionResult {
  return result.ok
    ? result
    : {
        ok: false,
        message: aiSuggestionErrorMessage(result.error, TOC_SUGGESTION_ERROR_OVERRIDES),
      };
}
