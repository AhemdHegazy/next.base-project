/**
 * Manager API Service
 *
 * Wraps Laravel endpoints under `/manager/*` used by the manager dashboard.
 * Mirrors the shape previously exposed by `frontend/src/api/manager.ts`.
 */
import {
  laravelGet,
  laravelPost,
  laravelPut,
  laravelDelete,
} from '@/integrations/laravel/client';
import type { AxiosLikeResponse, PaginatedResult } from './adminApiService';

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

export const managerApi = {
  departments: {
    list: async (p?: Params) =>
      wrap(await laravelGet<PaginatedResult<Record<string, unknown>>>('/manager/departments', toQueryParams(p))),
    create: async (d: Record<string, unknown>) =>
      wrap(await laravelPost('/manager/departments', d)),
    update: async (id: number, d: Record<string, unknown>) =>
      wrap(await laravelPut(`/manager/departments/${id}`, d)),
    remove: async (id: number) =>
      wrap(await laravelDelete(`/manager/departments/${id}`)),
  },
  schools: {
    list: async (p?: Params) =>
      wrap(await laravelGet<PaginatedResult<Record<string, unknown>>>('/manager/schools', toQueryParams(p))),
    create: async (d: Record<string, unknown>) =>
      wrap(await laravelPost('/manager/schools', d)),
    update: async (id: number, d: Record<string, unknown>) =>
      wrap(await laravelPut(`/manager/schools/${id}`, d)),
    remove: async (id: number) =>
      wrap(await laravelDelete(`/manager/schools/${id}`)),
  },
  teachers: {
    list: async (p?: Params) =>
      wrap(await laravelGet<PaginatedResult<Record<string, unknown>>>('/manager/teachers', toQueryParams(p))),
    create: async (d: Record<string, unknown>) =>
      wrap(await laravelPost('/manager/teachers', d)),
    ensureInviteLink: async (teacherId: number) =>
      wrap(await laravelPost<{ code: string; minted: boolean }>(`/manager/teachers/${teacherId}/ensure-invite-link`)),
    students: async (teacherId: number, p?: Params) =>
      wrap(await laravelGet<PaginatedResult<Record<string, unknown>>>(`/manager/teachers/${teacherId}/students`, toQueryParams(p))),
  },
  students: {
    list: async (p?: Params) =>
      wrap(await laravelGet<PaginatedResult<Record<string, unknown>>>('/manager/students', toQueryParams(p))),
  },
  journey: {
    overview: async () => wrap(await laravelGet('/manager/journey/overview')),
    map: async () => wrap(await laravelGet('/manager/journey/map')),
    teacherStudents: async (teacherId: number) => wrap(await laravelGet(`/manager/journey/teachers/${teacherId}`)),
  },
  reports: {
    overview: async () => wrap(await laravelGet('/manager/reports/overview')),
    analytics: async (params?: Record<string, string | number | undefined>) =>
      wrap(await laravelGet('/manager/reports/analytics', params)),
  },
  reportLinks: {
    list: async () => wrap(await laravelGet('/manager/report-links')),
  },
  notifications: {
    list: async (p?: Params) =>
      wrap(await laravelGet('/manager/notifications', toQueryParams(p))),
    unreadCount: async () => wrap(await laravelGet('/manager/notifications/unread-count')),
    markRead: async (id: string) => wrap(await laravelPost(`/manager/notifications/${id}/read`)),
    markAllRead: async () => wrap(await laravelPost('/manager/notifications/read-all')),
  },
  profile: {
    get: async () => wrap(await laravelGet('/manager/profile')),
    update: async (d: Record<string, unknown>) => wrap(await laravelPut('/manager/profile', d)),
  },
};
