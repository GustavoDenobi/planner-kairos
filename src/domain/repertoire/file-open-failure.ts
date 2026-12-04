/**
 * Motivos pelos quais um arquivo da obra não abre no leitor.
 *
 * Os motivos de permissão vêm do banco (`explain_piece_file_access`); os
 * técnicos vêm do carregamento (offline, rede, PDF, navegador).
 */

export type PieceFileAccessDenialReason =
  | 'file_not_found'
  | 'not_member'
  | 'piece_deleted'
  | 'no_musician_profile'
  | 'piece_without_audience'
  | 'not_in_audience'
  | 'piece_other_parts'
  | 'file_without_part'
  | 'no_part_assigned'
  | 'file_other_parts'
  | 'lesson_locked';

export type PieceFileAccessExplanationReason =
  | 'ok'
  | 'not_authenticated'
  | PieceFileAccessDenialReason;

export type PieceFileAccessExplanation = {
  reason: PieceFileAccessExplanationReason;
  /** Partes do arquivo (ou da obra, em `piece_other_parts`). */
  filePartNames: string[];
  /** Partes do usuário atual na organização. */
  myPartNames: string[];
};

export type PieceFileTechnicalFailureReason =
  /** Sem conexão e o arquivo não foi salvo no aparelho. */
  | 'offline_not_cached'
  /** Sem conexão e a cópia salva no aparelho está danificada. */
  | 'offline_copy_damaged'
  /** Sessão expirada: é preciso entrar de novo. */
  | 'session_expired'
  /** Servidor inacessível ou conexão caiu no meio do download. */
  | 'network'
  /** Acesso liberado, mas o arquivo não está no armazenamento. */
  | 'storage_missing'
  /** O arquivo enviado não é um PDF válido (corrompido). */
  | 'pdf_invalid'
  /** PDF protegido por senha. */
  | 'pdf_password'
  /** Navegador ou aparelho sem os recursos que o leitor exige. */
  | 'browser_unsupported'
  /** O link aponta para um arquivo que não é partitura (ex.: áudio). */
  | 'not_a_score'
  | 'unknown';

export type PieceFileOpenFailureReason =
  | PieceFileAccessDenialReason
  | PieceFileTechnicalFailureReason;

export type PieceFileOpenFailure = {
  reason: PieceFileOpenFailureReason;
  filePartNames?: string[];
  myPartNames?: string[];
};

export const PIECE_FILE_ACCESS_DENIAL_REASONS: readonly PieceFileAccessDenialReason[] = [
  'file_not_found',
  'not_member',
  'piece_deleted',
  'no_musician_profile',
  'piece_without_audience',
  'not_in_audience',
  'piece_other_parts',
  'file_without_part',
  'no_part_assigned',
  'file_other_parts',
  'lesson_locked',
];

export function isPieceFileAccessExplanationReason(
  value: string,
): value is PieceFileAccessExplanationReason {
  return (
    value === 'ok' ||
    value === 'not_authenticated' ||
    (PIECE_FILE_ACCESS_DENIAL_REASONS as readonly string[]).includes(value)
  );
}

/**
 * Converte a explicação do banco em falha. `ok` vira `null`: a permissão está
 * certa e quem chamou deve tratar a falha como técnica.
 */
export function failureFromAccessExplanation(
  explanation: PieceFileAccessExplanation,
): PieceFileOpenFailure | null {
  if (explanation.reason === 'ok') {
    return null;
  }
  if (explanation.reason === 'not_authenticated') {
    return { reason: 'session_expired' };
  }
  return {
    reason: explanation.reason,
    filePartNames: explanation.filePartNames,
    myPartNames: explanation.myPartNames,
  };
}

export function isPieceFileAccessDenial(failure: PieceFileOpenFailure): boolean {
  return (PIECE_FILE_ACCESS_DENIAL_REASONS as readonly string[]).includes(failure.reason);
}
