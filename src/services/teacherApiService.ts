/**
 * Teacher API Service
 *
 * Wraps Laravel endpoints under `/teacher/*` used by the teacher dashboard.
 * Mirrors the shape previously exposed by `frontend/src/api/teacher.ts`.
 */
import {
  laravelDownload,
  laravelGet,
  laravelPost,
  laravelPut,
} from '@/integrations/laravel/client';
import { getAccessToken } from '@/services/authService';
import type { AxiosLikeResponse, PaginatedResult } from './adminApiService';

export interface TeacherProfilePayload {
  name?: string;
  phone?: string | null;
  /** Collected here rather than at registration; max 500 chars server-side. */
  address?: string | null;
  area_id?: number | null;
  district_id?: number | null;
  department_id?: number | null;
  school_id?: number | null;
  current_password?: string;
  password?: string;
  password_confirmation?: string;
}

type Params = Record<string, unknown> | undefined;

const toQueryParams = (p?: Record<string, unknown>) => {
  if (!p) return undefined;
  const out: Record<string, string | number | boolean> = {};
  Object.entries(p).forEach(([k, v]) => {
    if (v === undefined || v === null) return;
    if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') {
      out[k] = v;
    } else {
      out[k] = String(v);
    }
  });
  return out;
};

const wrap = <T,>(data: T): AxiosLikeResponse<T> => ({ data });

export const teacherApi = {
  students: {
    list: async (p?: Params) =>
      wrap(await laravelGet<PaginatedResult<Record<string, unknown>>>('/teacher/students', toQueryParams(p))),
    create: async (d: Record<string, unknown>) =>
      wrap(await laravelPost('/teacher/students', d)),
    show: async (id: number) =>
      wrap(await laravelGet(`/teacher/students/${id}`)),
    grades: async (id: number) =>
      wrap(await laravelGet(`/teacher/students/${id}/grades`)),
    importTemplate: async () => laravelDownload('/teacher/students/import/template'),
    importUpload: async (formData: FormData) => {
      const baseUrl = (import.meta.env.VITE_LARAVEL_API_BASE_URL || 'http://localhost:8000/api/v1').replace(/\/$/, '');
      const token = getAccessToken();
      const res = await fetch(`${baseUrl}/teacher/students/import`, {
        method: 'POST',
        headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), Accept: 'application/json' },
        body: formData,
      });
      const json = await res.json() as {
        success: boolean;
        data?: { imported: number; errors: { row: number; message: string }[] };
        error?: { message?: string };
      };
      if (!res.ok || !json.success) {
        throw new Error(json.error?.message || 'فشل الاستيراد');
      }
      return json.data!;
    },
  },
  activities: {
    list: async () => wrap(await laravelGet('/teacher/activities')),
  },
  grades: {
    submit: async (d: { student_id: number; activity_id: number; score: number; notes?: string }) =>
      wrap(await laravelPost('/teacher/grades', d)),
    update: async (id: number, d: { score: number; notes?: string }) =>
      wrap(await laravelPut(`/teacher/grades/${id}`, d)),
  },
  reports: {
    list: async () => wrap(await laravelGet('/teacher/reports')),
    analytics: async (params?: Record<string, string | number | undefined>) =>
      wrap(await laravelGet('/teacher/reports/analytics', params)),
  },
  stats: {
    get: async () => wrap(await laravelGet('/teacher/stats')),
  },
  profile: {
    get:    async () => wrap(await laravelGet('/teacher/profile')),
    update: async (d: TeacherProfilePayload) => wrap(await laravelPut('/teacher/profile', d)),
  },
  journey: {
    dashboard: async () => wrap(await laravelGet('/teacher/journey')),
    map: async () => wrap(await laravelGet('/teacher/journey/map')),
    queue: async () => wrap(await laravelGet('/teacher/journey/queue')),
    studentDetail: async (studentId: number) => wrap(await laravelGet(`/teacher/journey/students/${studentId}`)),
  },
  submissions: {
    get: async (id: number) => wrap(await laravelGet(`/teacher/journey/submissions/${id}`)),
    approve: async (id: number, tier: 'upper' | 'lower', note_ar?: string) =>
      wrap(await laravelPost(`/teacher/journey/submissions/${id}/approve`, { tier, note_ar })),
    revise: async (id: number, note_ar: string) =>
      wrap(await laravelPost(`/teacher/journey/submissions/${id}/revise`, { note_ar })),
  },
  attendance: {
    get: async (stepId: number) => wrap(await laravelGet(`/teacher/journey/steps/${stepId}/attendance`)),
    save: async (stepId: number, attendances: { student_id: number; present: boolean; note_ar?: string }[]) =>
      wrap(await laravelPost(`/teacher/journey/steps/${stepId}/attendance`, { attendances })),
  },
  notifications: {
    list: async (p?: Record<string, unknown>) =>
      wrap(await laravelGet('/teacher/notifications', toQueryParams(p))),
    unreadCount: async () => wrap(await laravelGet('/teacher/notifications/unread-count')),
    markRead: async (id: string) => wrap(await laravelPost(`/teacher/notifications/${id}/read`)),
    markAllRead: async () => wrap(await laravelPost('/teacher/notifications/read-all')),
  },
  community: {
    engagement: async (stepId: number) => wrap(await laravelGet(`/teacher/journey/steps/${stepId}/engagement`)),
    pin: async (postId: number) => wrap(await laravelPost(`/teacher/journey/posts/${postId}/pin`, {})),
    nominate: async (postId: number) => wrap(await laravelPost(`/teacher/journey/posts/${postId}/nominate`, {})),
    bulkApprove: async (stepId: number, tier: 'upper' | 'lower') =>
      wrap(await laravelPost(`/teacher/journey/steps/${stepId}/bulk-approve`, { tier })),
  },
  invite: {
    link: async () => wrap(await laravelGet<{
      code: string; students_count: number; seats_left: number; max_students: number;
    }>('/teacher/invite-link')),
  },
  /** One thread per assigned student. `after_id` keeps polling cheap. */
  chat: {
    conversations: async () => wrap(await laravelGet('/teacher/chat/conversations')),
    messages: async (studentId: number, p?: { after_id?: number; per_page?: number }) =>
      wrap(await laravelGet(`/teacher/chat/conversations/${studentId}/messages`, toQueryParams(p))),
    send: async (studentId: number, formData: FormData) =>
      wrap(await laravelPost(`/teacher/chat/conversations/${studentId}/messages`, formData)),
    markRead: async (studentId: number) =>
      wrap(await laravelPost(`/teacher/chat/conversations/${studentId}/read`)),
    unreadCount: async () => wrap(await laravelGet('/teacher/chat/unread-count')),
  },
  supportingResources: {
    list: async (p?: { type?: string }) =>
      wrap(await laravelGet('/teacher/supporting-resources', toQueryParams(p))),
    fileUrl: async (id: number) =>
      wrap(await laravelGet<{ url?: string | null; base64?: string | null; mime?: string | null }>(
        `/teacher/supporting-resources/${id}/file-url`,
      )),
  },
};
