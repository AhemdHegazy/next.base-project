/**
 * Shared shape + helpers for the teacher review queue (سلسلة المهام), used by
 * both the full queue page and the dashboard widget so they stay in lock-step.
 */
import { formatDateTimeShort } from '@/lib/format-ar';

export interface QueueItem {
  id: number | string;
  kind?: 'submission' | 'attendance';
  student?: { id: number; name: string } | null;
  step?: { id: number; title_ar: string; type: string; grade_upper?: number; grade_lower?: number; is_primary?: boolean };
  status?: string;
  updated_at?: string | null;
  waiting_count?: number;
}

export const QUEUE_TYPE_LABEL: Record<string, string> = {
  reflection:      'تأمل',
  guided_reading:  'قراءة موجهة',
  skill_plan:      'خطة مهارية',
  community_forum: 'مجتمع التطبيق',
  knowledge_map:   'خريطة المعرفة',
  compass:         'البوصلة المهارية',
  assessment:      'قياس',
  attendance:      'حضور',
  attendance_workshop: 'حضور ورشة',
};

export const fmtQueueDate = (d?: string | null): string => formatDateTimeShort(d);

/** Where a queue row navigates: attendance → roster, submission → approval view. */
export const queueItemHref = (item: QueueItem): string =>
  item.kind === 'attendance'
    ? `/teacher/journey/steps/${item.step?.id}/attendance`
    : `/teacher/journey/submissions/${item.id}`;
