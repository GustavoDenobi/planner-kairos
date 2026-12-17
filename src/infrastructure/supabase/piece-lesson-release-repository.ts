import type { PieceLessonReleaseRepository } from '@/application/ports/piece-lesson-release-repository';
import type { PieceLessonRelease, PieceLessonReleaseTarget } from '@/domain/repertoire';
import { supabase } from './client';

const RELEASE_COLUMNS =
  'id, organization_id, piece_id, musician_id, group_id, piece_file_id, toc_entry_id, released_by, released_at';

function mapRelease(row: {
  id: string;
  organization_id: string;
  piece_id: string;
  musician_id: string | null;
  group_id: string | null;
  piece_file_id: string;
  toc_entry_id: string | null;
  released_by: string | null;
  released_at: string;
}): PieceLessonRelease {
  return {
    id: row.id,
    organizationId: row.organization_id,
    pieceId: row.piece_id,
    musicianId: row.musician_id,
    groupId: row.group_id,
    pieceFileId: row.piece_file_id,
    tocEntryId: row.toc_entry_id,
    releasedBy: row.released_by,
    releasedAt: row.released_at,
  };
}

function targetColumns(target: PieceLessonReleaseTarget) {
  return {
    musician_id: target.kind === 'musician' ? target.musicianId : null,
    group_id: target.kind === 'group' ? target.groupId : null,
  };
}

export function createPieceLessonReleaseRepository(): PieceLessonReleaseRepository {
  return {
    async updateSettings(organizationId, pieceId, settings) {
      const { data, error } = await supabase
        .from('pieces')
        .update({
          gradual_release_enabled: settings.enabled,
          gradual_release_hide_locked: settings.hideLocked,
        })
        .eq('organization_id', organizationId)
        .eq('id', pieceId)
        .select('gradual_release_enabled, gradual_release_hide_locked')
        .maybeSingle();

      if (error || !data) {
        throw new Error(error?.message ?? 'update_failed');
      }

      return {
        enabled: data.gradual_release_enabled,
        hideLocked: data.gradual_release_hide_locked,
      };
    },

    async listForPiece(organizationId, pieceId) {
      const { data, error } = await supabase
        .from('piece_lesson_releases')
        .select(RELEASE_COLUMNS)
        .eq('organization_id', organizationId)
        .eq('piece_id', pieceId);

      if (error || !data) {
        throw new Error(error?.message ?? 'load_failed');
      }

      return data.map(mapRelease);
    },

    async release(organizationId, pieceId, target, lessons) {
      const { data, error } = await supabase
        .from('piece_lesson_releases')
        .upsert(
          lessons.map((lesson) => ({
            organization_id: organizationId,
            piece_id: pieceId,
            ...targetColumns(target),
            piece_file_id: lesson.pieceFileId,
            toc_entry_id: lesson.tocEntryId,
          })),
          {
            onConflict: 'piece_id,musician_id,group_id,piece_file_id,toc_entry_id',
            ignoreDuplicates: true,
          },
        )
        .select(RELEASE_COLUMNS);

      if (error) {
        throw new Error(error.message);
      }

      return (data ?? []).map(mapRelease);
    },

    async revoke(organizationId, pieceId, target, lesson) {
      let query = supabase
        .from('piece_lesson_releases')
        .delete()
        .eq('organization_id', organizationId)
        .eq('piece_id', pieceId)
        .eq('piece_file_id', lesson.pieceFileId);

      query =
        target.kind === 'musician'
          ? query.eq('musician_id', target.musicianId)
          : query.eq('group_id', target.groupId);
      query = lesson.tocEntryId
        ? query.eq('toc_entry_id', lesson.tocEntryId)
        : query.is('toc_entry_id', null);

      const { error } = await query;
      if (error) {
        throw new Error(error.message);
      }
    },

    async canManage(pieceId) {
      const { data, error } = await supabase.rpc('can_manage_piece_lesson_releases', {
        p_piece_id: pieceId,
      });
      if (error) {
        throw new Error(error.message);
      }
      return data === true;
    },
  };
}
