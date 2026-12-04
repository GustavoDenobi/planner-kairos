import type { Result } from '@/domain/shared';

/** Início de lição sugerido pela IA para o sumário de uma partitura. */
export type SuggestedTocEntry = {
  label: string;
  lessonNumber: number | null;
  /** Página do arquivo PDF (1 = primeira página do arquivo). */
  pageNumber: number;
  /** Centro do título da lição na página, de 0 a 1; null quando a IA não indicou. */
  targetX: number | null;
  targetY: number | null;
};

export type TocSuggestionError =
  | 'forbidden'
  | 'not_found'
  | 'not_a_pdf'
  | 'too_large'
  | 'rate_limited'
  /** O serviço de IA está sobrecarregado; costuma passar em alguns minutos. */
  | 'ai_busy'
  | 'not_configured'
  | 'not_authenticated'
  | 'suggestion_failed';

export type TocSuggestionGateway = {
  /** Pede à IA as lições de uma partitura em PDF. Não grava nada. */
  suggestForFile(pieceFileId: string): Promise<Result<SuggestedTocEntry[], TocSuggestionError>>;
};
