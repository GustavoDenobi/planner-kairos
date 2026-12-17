import type { Result } from '@/domain/shared';
import type { AiSuggestionError } from './score-ai-gateway';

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

/** Mesmos erros das demais análises de IA (cotas, permissão, arquivo). */
export type TocSuggestionError = AiSuggestionError;

export type TocSuggestionGateway = {
  /** Pede à IA as lições de uma partitura em PDF. Não grava nada. */
  suggestForFile(pieceFileId: string): Promise<Result<SuggestedTocEntry[], TocSuggestionError>>;
};
