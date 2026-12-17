import type { PartNameMatch, PartSplitSegment, SuggestedPieceDetails } from '@/domain/repertoire';
import type { Result } from '@/domain/shared';

/** Erros comuns às análises de partitura feitas pela IA. */
export type AiSuggestionError =
  | 'forbidden'
  | 'not_found'
  | 'not_a_pdf'
  | 'too_large'
  /** Muitas análises seguidas da mesma pessoa (limite por hora). */
  | 'rate_limited'
  /** A organização usou todas as análises do mês do seu plano. */
  | 'quota_exceeded'
  /** O plano não inclui IA, ou a IA foi desligada na plataforma. */
  | 'ai_disabled'
  /** O serviço de IA está sobrecarregado; costuma passar em alguns minutos. */
  | 'ai_busy'
  | 'not_configured'
  | 'not_authenticated'
  | 'suggestion_failed';

export const AI_SUGGESTION_ERRORS: readonly AiSuggestionError[] = [
  'forbidden',
  'not_found',
  'not_a_pdf',
  'too_large',
  'rate_limited',
  'quota_exceeded',
  'ai_disabled',
  'ai_busy',
  'not_configured',
  'not_authenticated',
];

export type ScoreAiGateway = {
  /** Pede à IA os trechos de cada parte num PDF com várias partes. Não grava nada. */
  suggestPartSplit(pieceFileId: string): Promise<Result<PartSplitSegment[], AiSuggestionError>>;
  /** Pede à IA a ficha da obra lida nas primeiras páginas da partitura. Não grava nada. */
  suggestPieceDetails(
    pieceFileId: string,
  ): Promise<Result<SuggestedPieceDetails, AiSuggestionError>>;
  /**
   * Parte de um arquivo ainda na lista de envio, lida na primeira página.
   * `null` = a página não indica nenhuma parte do grupo. Não grava nada.
   */
  suggestFilePart(
    organizationId: string,
    firstPagePdf: Blob,
    contentHash: string,
  ): Promise<Result<PartNameMatch | null, AiSuggestionError>>;
};
