import type {
  GradualReleaseSettings,
  LessonRef,
  PieceLessonRelease,
  PieceLessonReleaseTarget,
} from '@/domain/repertoire';

export type PieceLessonReleaseRepository = {
  updateSettings(
    organizationId: string,
    pieceId: string,
    settings: GradualReleaseSettings,
  ): Promise<GradualReleaseSettings>;
  /**
   * Liberações da obra visíveis ao usuário: todas para quem libera; para o
   * aluno, só as dele e as dos grupos dele.
   */
  listForPiece(organizationId: string, pieceId: string): Promise<PieceLessonRelease[]>;
  release(
    organizationId: string,
    pieceId: string,
    target: PieceLessonReleaseTarget,
    lessons: LessonRef[],
  ): Promise<PieceLessonRelease[]>;
  revoke(
    organizationId: string,
    pieceId: string,
    target: PieceLessonReleaseTarget,
    lesson: LessonRef,
  ): Promise<void>;
  /** Admin/owner ou professor/regente de um grupo da obra: libera e vê tudo. */
  canManage(pieceId: string): Promise<boolean>;
};
