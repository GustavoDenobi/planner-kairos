import type { PieceLessonReleaseRepository } from '@/application/ports/piece-lesson-release-repository';
import type {
  GradualReleaseSettings,
  LessonRef,
  PieceLessonReleaseTarget,
} from '@/domain/repertoire';
import { Result } from '@/domain/shared';

export async function updatePieceGradualRelease(
  releaseRepo: PieceLessonReleaseRepository,
  organizationId: string,
  pieceId: string,
  settings: GradualReleaseSettings,
) {
  try {
    return Result.ok(await releaseRepo.updateSettings(organizationId, pieceId, settings));
  } catch {
    return Result.fail('update_failed');
  }
}

export async function listPieceLessonReleases(
  releaseRepo: PieceLessonReleaseRepository,
  organizationId: string,
  pieceId: string,
) {
  try {
    return Result.ok(await releaseRepo.listForPiece(organizationId, pieceId));
  } catch {
    return Result.fail('load_failed');
  }
}

export async function releasePieceLessons(
  releaseRepo: PieceLessonReleaseRepository,
  organizationId: string,
  pieceId: string,
  target: PieceLessonReleaseTarget,
  lessons: LessonRef[],
) {
  if (lessons.length === 0) {
    return Result.ok([]);
  }
  try {
    return Result.ok(await releaseRepo.release(organizationId, pieceId, target, lessons));
  } catch {
    return Result.fail('update_failed');
  }
}

export async function revokePieceLesson(
  releaseRepo: PieceLessonReleaseRepository,
  organizationId: string,
  pieceId: string,
  target: PieceLessonReleaseTarget,
  lesson: LessonRef,
) {
  try {
    await releaseRepo.revoke(organizationId, pieceId, target, lesson);
    return Result.ok(undefined);
  } catch {
    return Result.fail('update_failed');
  }
}

/** Estado de liberação do usuário atual: `canManage` vê tudo. */
export async function getMyLessonReleaseState(
  releaseRepo: PieceLessonReleaseRepository,
  organizationId: string,
  pieceId: string,
) {
  try {
    const canManage = await releaseRepo.canManage(pieceId);
    if (canManage) {
      return Result.ok({ canManage: true as const, releases: [] });
    }
    const releases = await releaseRepo.listForPiece(organizationId, pieceId);
    return Result.ok({ canManage: false as const, releases });
  } catch {
    return Result.fail('load_failed');
  }
}
