import type { NotificationRepository } from '@/application/ports/notification-repository';
import type {
  Notification,
  NotificationKind,
  NotificationPayload,
  NotificationSubjectType,
} from '@/domain/notifications';
import type { Json } from './database.types';
import { supabase } from './client';

const COLUMNS = `
  id, organization_id, kind, subject_type, subject_id, actor_musician_ids,
  event_count, payload, created_at, updated_at, read_at
`;

type NotificationRow = {
  id: string;
  organization_id: string;
  kind: NotificationKind;
  subject_type: string;
  subject_id: string;
  actor_musician_ids: string[];
  event_count: number;
  payload: Json;
  created_at: string;
  updated_at: string;
  read_at: string | null;
};

function text(value: unknown): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value : null;
}

function parsePayload(value: Json): NotificationPayload {
  const raw =
    value && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};
  const late = Number(raw.late_count);
  const via = raw.via === 'invite' || raw.via === 'claim' ? raw.via : null;
  const reviewStatus =
    raw.review_status === 'reviewed' || raw.review_status === 'redo_requested'
      ? raw.review_status
      : null;
  return {
    taskTitle: text(raw.task_title),
    musicianFirstName: text(raw.musician_first_name),
    lateCount: Number.isFinite(late) && late > 0 ? late : 0,
    groupName: text(raw.group_name),
    via,
    dueAt: text(raw.due_at),
    daily: raw.cadence === 'daily',
    reviewStatus,
    hasFeedback: raw.has_feedback === true,
    pieceTitle: text(raw.piece_title),
    lessonLabel: text(raw.lesson_label),
    eventTitle: text(raw.event_title),
    startsAt: text(raw.starts_at),
    recurring: raw.recurring === true,
  };
}

function mapNotification(row: NotificationRow): Notification {
  return {
    id: row.id,
    organizationId: row.organization_id,
    kind: row.kind,
    subjectType: row.subject_type as NotificationSubjectType,
    subjectId: row.subject_id,
    actorMusicianIds: row.actor_musician_ids ?? [],
    eventCount: row.event_count,
    payload: parsePayload(row.payload),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    readAt: row.read_at,
  };
}

export function createNotificationRepository(): NotificationRepository {
  return {
    async list(organizationId, { limit, before, since, offset = 0 }) {
      let query = supabase
        .from('notifications')
        .select(COLUMNS)
        .eq('organization_id', organizationId)
        .order('updated_at', { ascending: false })
        .order('id')
        .range(offset, offset + limit - 1);
      if (before) {
        query = query.lt('updated_at', before);
      }
      if (since) {
        query = query.gte('updated_at', since);
      }
      const { data, error } = await query;
      if (error) {
        throw error;
      }
      return (data as NotificationRow[]).map(mapNotification);
    },

    async countUnreadByOrg() {
      const { data, error } = await supabase.rpc('count_unread_notifications');
      if (error) {
        throw error;
      }
      const counts: Record<string, number> = {};
      for (const row of data ?? []) {
        counts[row.organization_id] = row.unread;
      }
      return counts;
    },

    async canReceive(organizationId) {
      const { data, error } = await supabase.rpc('can_receive_notifications', {
        p_org_id: organizationId,
      });
      if (error) {
        throw error;
      }
      return data === true;
    },

    async markRead(ids) {
      if (ids.length === 0) {
        return;
      }
      const { error } = await supabase.rpc('mark_notifications_read', { p_ids: ids });
      if (error) {
        throw error;
      }
    },

    async markSubjectRead(subjectId) {
      const { error } = await supabase.rpc('mark_subject_notifications_read', {
        p_subject_id: subjectId,
      });
      if (error) {
        throw error;
      }
    },

    async markAllRead(organizationId) {
      const { error } = await supabase.rpc('mark_all_notifications_read', {
        p_org_id: organizationId,
      });
      if (error) {
        throw error;
      }
    },

    subscribe(userId, onChange) {
      const channel = supabase
        .channel(`notifications:${userId}:${crypto.randomUUID()}`)
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'notifications',
            filter: `recipient_id=eq.${userId}`,
          },
          () => onChange(),
        )
        .subscribe();
      return () => {
        void supabase.removeChannel(channel);
      };
    },
  };
}
