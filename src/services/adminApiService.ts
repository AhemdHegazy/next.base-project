/**
 * Admin API Service
 *
 * Wraps the Laravel API endpoints under `/admin/*` consumed by the
 * admin dashboard. Mirrors the API shape that previously lived in
 * `frontend/src/api/admin.ts` so the ported pages can keep using the
 * same call signatures.
 *
 * The Laravel responses from `laravelGet`/`laravelPost` etc. already
 * unwrap the top-level `data` envelope but keep paginated payloads
 * intact as `{ data: [...], meta: {...} }`. To preserve the original
 * page code that expected an axios response (`.then((r) => r.data)`),
 * each helper returns `{ data: <unwrapped payload> }`.
 */
import {
  laravelGet,
  laravelPost,
  laravelPut,
  laravelDelete,
  laravelDownload,
  laravelPostBlob,
  laravelUpload,
} from '@/integrations/laravel/client';
import { getAccessToken } from '@/services/authService';
import type {
  ActivityVisualLayout,
  UpdateActivityVisualLayoutPayload,
  UploadActivityVisualLayoutBackgroundResponse,
} from '@/types/activityVisualLayout';
import type { UploadedAudio } from '@/types/resource';

export interface PaginatedMeta {
  current_page?: number;
  per_page?: number;
  total?: number;
  last_page?: number;
  from?: number;
  to?: number;
}

export interface PaginatedResult<T> {
  data: T[];
  meta?: PaginatedMeta;
}

export interface AxiosLikeResponse<T> {
  data: T;
}

export interface GuestPageData {
  title_ar: string | null;
  description_ar: string | null;
  image_url: string | null;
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

/** Progress/cancel hooks for the multipart endpoints that carry large files. */
type UploadOpts = { onProgress?: (percent: number) => void; signal?: AbortSignal };

export const getActivityVisualLayout = async (activityId: number) =>
  wrap(await laravelGet<ActivityVisualLayout | null>(`/admin/activities/${activityId}/visual-layout`));

export const updateActivityVisualLayout = async (activityId: number, payload: UpdateActivityVisualLayoutPayload) =>
  wrap(await laravelPut<ActivityVisualLayout>(`/admin/activities/${activityId}/visual-layout`, payload));

export const uploadActivityVisualLayoutBackground = async (activityId: number, file: File, pageKey?: string | null) => {
  const formData = new FormData();
  formData.append('background_image', file);
  if (pageKey) formData.append('page_key', pageKey);
  return wrap(await laravelPost<UploadActivityVisualLayoutBackgroundResponse>(`/admin/activities/${activityId}/visual-layout/background`, formData, { timeout: 30000 }));
};

export const removeActivityVisualLayoutBackground = async (activityId: number, pageKey?: string | null) =>
  wrap(await laravelDelete<ActivityVisualLayout | null>(`/admin/activities/${activityId}/visual-layout/background${pageKey ? `?page_key=${encodeURIComponent(pageKey)}` : ''}`));

export const deleteActivityVisualLayout = async (activityId: number) =>
  wrap(await laravelDelete<null>(`/admin/activities/${activityId}/visual-layout`));

export const adminApi = {
  // Areas
  areas: {
    list: async (p?: Params) =>
      wrap(await laravelGet<PaginatedResult<Record<string, unknown>>>('/admin/areas', toQueryParams(p))),
    create: async (d: Record<string, unknown>) =>
      wrap(await laravelPost('/admin/areas', d)),
    update: async (id: number, d: Record<string, unknown>) =>
      wrap(await laravelPut(`/admin/areas/${id}`, d)),
    remove: async (id: number) =>
      wrap(await laravelDelete(`/admin/areas/${id}`)),
  },
  // Departments
  departments: {
    list: async (p?: Params) =>
      wrap(await laravelGet<PaginatedResult<Record<string, unknown>>>('/admin/departments', toQueryParams(p))),
    create: async (d: Record<string, unknown>) =>
      wrap(await laravelPost('/admin/departments', d)),
    update: async (id: number, d: Record<string, unknown>) =>
      wrap(await laravelPut(`/admin/departments/${id}`, d)),
    remove: async (id: number) =>
      wrap(await laravelDelete(`/admin/departments/${id}`)),
    activate: async (id: number) =>
      wrap(await laravelPost(`/admin/departments/${id}/activate`)),
    deactivate: async (id: number) =>
      wrap(await laravelPost(`/admin/departments/${id}/deactivate`)),
  },
  // Schools
  schools: {
    list: async (p?: Params) =>
      wrap(await laravelGet<PaginatedResult<Record<string, unknown>>>('/admin/schools', toQueryParams(p))),
    create: async (d: Record<string, unknown>) =>
      wrap(await laravelPost('/admin/schools', d)),
    update: async (id: number, d: Record<string, unknown>) =>
      wrap(await laravelPut(`/admin/schools/${id}`, d)),
    remove: async (id: number) =>
      wrap(await laravelDelete(`/admin/schools/${id}`)),
  },
  // Users
  users: {
    list: async (p?: Params) =>
      wrap(await laravelGet<PaginatedResult<Record<string, unknown>>>('/admin/users', toQueryParams(p))),
    create: async (d: Record<string, unknown>) =>
      wrap(await laravelPost('/admin/users', d)),
    update: async (id: number, d: Record<string, unknown>) =>
      wrap(await laravelPut(`/admin/users/${id}`, d)),
    remove: async (id: number) =>
      wrap(await laravelDelete(`/admin/users/${id}`)),
    activate: async (id: number) =>
      wrap(await laravelPost(`/admin/users/${id}/activate`)),
    deactivate: async (id: number) =>
      wrap(await laravelPost(`/admin/users/${id}/deactivate`)),
    autoAssignStudents: async (id: number) =>
      wrap(await laravelPost(`/admin/users/${id}/auto-assign-students`)),
    ensureInviteLink: async (id: number) =>
      wrap(await laravelPost<{ code: string; minted: boolean }>(`/admin/users/${id}/ensure-invite-link`)),
    sendEmail: async (id: number) =>
      wrap(await laravelPost<{ sent: boolean }>(`/admin/users/${id}/send-email`)),
    // Bulk mail sends inline (one SMTP round-trip per user), so the 10s default
    // timeout would abort the client while the server is still sending.
    sendEmailsBulk: async (userIds: number[]) =>
      wrap(await laravelPost<{ sent: number }>('/admin/users/send-emails-bulk', { user_ids: userIds }, { timeout: 60000 })),
    setPassword: async (id: number, d: { password: string; password_confirmation: string; notify?: boolean }) =>
      wrap(await laravelPost(`/admin/users/${id}/password`, d)),
  },
  // Assignments
  assignments: {
    list: async (p?: Params) =>
      wrap(await laravelGet<PaginatedResult<Record<string, unknown>>>('/admin/assignments', toQueryParams(p))),
    assign: async (d: { teacher_id: number; student_id: number }) =>
      wrap(await laravelPost('/admin/assignments', d)),
    unassign: async (studentId: number) =>
      wrap(await laravelDelete(`/admin/assignments/${studentId}`)),
  },
  // Activities
  activities: {
    list: async () => wrap(await laravelGet('/admin/activities')),
    update: async (id: number, d: Record<string, unknown>) =>
      wrap(await laravelPut(`/admin/activities/${id}`, d)),
  },
  activityVisualLayouts: {
    get: getActivityVisualLayout,
    update: updateActivityVisualLayout,
    uploadBackground: uploadActivityVisualLayoutBackground,
    removeBackground: removeActivityVisualLayoutBackground,
    delete: deleteActivityVisualLayout,
  },
  // Districts
  districts: {
    list: async (p?: Params) =>
      wrap(await laravelGet<PaginatedResult<Record<string, unknown>>>('/admin/districts', toQueryParams(p))),
    create: async (d: Record<string, unknown>) =>
      wrap(await laravelPost('/admin/districts', d)),
    update: async (id: number, d: Record<string, unknown>) =>
      wrap(await laravelPut(`/admin/districts/${id}`, d)),
    remove: async (id: number) =>
      wrap(await laravelDelete(`/admin/districts/${id}`)),
  },
  // Logs
  logs: {
    list: async (p?: Params) =>
      wrap(await laravelGet<PaginatedResult<Record<string, unknown>>>('/admin/logs', toQueryParams(p))),
    bulkDelete: async (ids: number[]) =>
      wrap(await laravelPost('/admin/logs/bulk-delete', { ids })),
  },
  // Roles
  roles: {
    list: async () => wrap(await laravelGet('/admin/roles')),
    create: async (d: Record<string, unknown>) =>
      wrap(await laravelPost('/admin/roles', d)),
    update: async (id: number, d: Record<string, unknown>) =>
      wrap(await laravelPut(`/admin/roles/${id}`, d)),
    remove: async (id: number) =>
      wrap(await laravelDelete(`/admin/roles/${id}`)),
    syncPermissions: async (id: number, permissions: string[]) =>
      wrap(await laravelPost(`/admin/roles/${id}/permissions`, { permissions })),
  },
  // Permissions
  permissions: {
    list: async () => wrap(await laravelGet('/admin/permissions')),
  },
  // Profile
  profile: {
    get: async () => wrap(await laravelGet('/admin/profile')),
    update: async (d: Record<string, unknown>) =>
      wrap(await laravelPut('/admin/profile', d)),
  },
  // Reports
  reports: {
    overview: async () => wrap(await laravelGet('/admin/reports/overview')),
    byArea: async () => wrap(await laravelGet('/admin/reports/by-area')),
    byTeacher: async () => wrap(await laravelGet('/admin/reports/by-teacher')),
    analytics: async (params?: Record<string, string | number | undefined>) =>
      wrap(await laravelGet('/admin/reports/analytics', params)),
  },
  // Assessments
  assessments: {
    list: async (p?: Params) =>
      wrap(await laravelGet<PaginatedResult<Record<string, unknown>>>('/admin/assessments', toQueryParams(p))),
    get: async (id: number) =>
      wrap(await laravelGet(`/admin/assessments/${id}`)),
    create: async (d: Record<string, unknown>) =>
      wrap(await laravelPost('/admin/assessments', d)),
    update: async (id: number, d: Record<string, unknown>) =>
      wrap(await laravelPut(`/admin/assessments/${id}`, d)),
    remove: async (id: number) =>
      wrap(await laravelDelete(`/admin/assessments/${id}`)),
    activate: async (id: number) =>
      wrap(await laravelPost(`/admin/assessments/${id}/activate`)),
    deactivate: async (id: number) =>
      wrap(await laravelPost(`/admin/assessments/${id}/deactivate`)),
    duplicate: async (id: number, d: Record<string, unknown>) =>
      wrap(await laravelPost(`/admin/assessments/${id}/duplicate`, d)),
  },
  // Skill domains (global — shared by every assessment, career paths, passport designs)
  categories: {
    list: async (p?: Params) =>
      wrap(await laravelGet('/admin/categories', toQueryParams(p))),
    get: async (id: number) =>
      wrap(await laravelGet(`/admin/categories/${id}`)),
    create: async (d: Record<string, unknown>) =>
      wrap(await laravelPost('/admin/categories', d)),
    update: async (id: number, d: Record<string, unknown>) =>
      wrap(await laravelPut(`/admin/categories/${id}`, d)),
    remove: async (id: number) =>
      wrap(await laravelDelete(`/admin/categories/${id}`)),
    reorder: async (items: { id: number; order: number }[]) =>
      wrap(await laravelPost('/admin/categories/reorder', { items })),
  },
  // Which domains an assessment tests (the pivot)
  assessmentCategories: {
    list: async (assessmentId: number) =>
      wrap(await laravelGet(`/admin/assessments/${assessmentId}/categories`)),
    attach: async (assessmentId: number, categoryIds: number[]) =>
      wrap(await laravelPost(`/admin/assessments/${assessmentId}/categories`, { category_ids: categoryIds })),
    detach: async (assessmentId: number, categoryId: number) =>
      wrap(await laravelDelete(`/admin/assessments/${assessmentId}/categories/${categoryId}`)),
  },
  // Questions — an assessment's questions within a (shared) domain. Both ids are
  // load-bearing: keying by domain alone would mix every assessment's questions.
  questions: {
    list: async (assessmentId: number, categoryId: number, p?: Params) =>
      wrap(await laravelGet<PaginatedResult<Record<string, unknown>>>(`/admin/assessments/${assessmentId}/categories/${categoryId}/questions`, toQueryParams(p))),
    get: async (assessmentId: number, categoryId: number, id: number) =>
      wrap(await laravelGet(`/admin/assessments/${assessmentId}/categories/${categoryId}/questions/${id}`)),
    create: async (assessmentId: number, categoryId: number, d: Record<string, unknown>) =>
      wrap(await laravelPost(`/admin/assessments/${assessmentId}/categories/${categoryId}/questions`, d)),
    update: async (assessmentId: number, categoryId: number, id: number, d: Record<string, unknown>) =>
      wrap(await laravelPut(`/admin/assessments/${assessmentId}/categories/${categoryId}/questions/${id}`, d)),
    remove: async (assessmentId: number, categoryId: number, id: number) =>
      wrap(await laravelDelete(`/admin/assessments/${assessmentId}/categories/${categoryId}/questions/${id}`)),
    duplicate: async (assessmentId: number, categoryId: number, id: number) =>
      wrap(await laravelPost(`/admin/assessments/${assessmentId}/categories/${categoryId}/questions/${id}/duplicate`)),
  },
  // Skills
  skills: {
    list: async (p?: Params) =>
      wrap(await laravelGet('/admin/skills', toQueryParams(p))),
    create: async (d: Record<string, unknown>) =>
      wrap(await laravelPost('/admin/skills', d)),
    update: async (id: number, d: Record<string, unknown>) =>
      wrap(await laravelPut(`/admin/skills/${id}`, d)),
    remove: async (id: number) =>
      wrap(await laravelDelete(`/admin/skills/${id}`)),
  },
  // Report Links
  reportLinks: {
    list: async (p?: Params) =>
      wrap(await laravelGet('/admin/report-links', toQueryParams(p))),
    create: async (d: Record<string, unknown>) =>
      wrap(await laravelPost('/admin/report-links', d)),
    update: async (id: number, d: Record<string, unknown>) =>
      wrap(await laravelPut(`/admin/report-links/${id}`, d)),
    remove: async (id: number) =>
      wrap(await laravelDelete(`/admin/report-links/${id}`)),
    notify: async (id: number) =>
      wrap(await laravelPost(`/admin/report-links/${id}/notify`)),
    notifyEmail: async (id: number) =>
      wrap(await laravelPost(`/admin/report-links/${id}/notify-email`)),
  },
  // Career Paths & Roles (per skill domain)
  careerPaths: {
    list: async (p?: Params) =>
      wrap(await laravelGet<PaginatedResult<Record<string, unknown>>>('/admin/career-paths', toQueryParams(p))),
    categories: async () =>
      wrap(await laravelGet('/admin/career-paths/categories')),
    create: async (d: Record<string, unknown>) =>
      wrap(await laravelPost('/admin/career-paths', d)),
    update: async (id: number, d: Record<string, unknown>) =>
      wrap(await laravelPut(`/admin/career-paths/${id}`, d)),
    remove: async (id: number) =>
      wrap(await laravelDelete(`/admin/career-paths/${id}`)),
  },
  // Landing-page FAQ (الأسئلة الشائعة)
  faqs: {
    list: async (p?: Params) =>
      wrap(await laravelGet<PaginatedResult<Record<string, unknown>>>('/admin/faqs', toQueryParams(p))),
    create: async (d: Record<string, unknown>) =>
      wrap(await laravelPost('/admin/faqs', d)),
    update: async (id: number, d: Record<string, unknown>) =>
      wrap(await laravelPut(`/admin/faqs/${id}`, d)),
    remove: async (id: number) =>
      wrap(await laravelDelete(`/admin/faqs/${id}`)),
  },
  // Landing "أرقام تتحدث" cards — fixed set of rows, edited in bulk.
  landingStats: {
    list: async () => wrap(await laravelGet('/admin/landing-stats')),
    update: async (stats: Record<string, unknown>[]) =>
      wrap(await laravelPut('/admin/landing-stats', { stats })),
  },
  // Landing partner logos (شركاء النجاح)
  partners: {
    list: async (p?: Params) =>
      wrap(await laravelGet<PaginatedResult<Record<string, unknown>>>('/admin/partners', toQueryParams(p))),
    create: async (formData: FormData) => wrap(await laravelPost('/admin/partners', formData)),
    // Multipart bodies can't ride on a real PUT, so the verb is spoofed.
    update: async (id: number, formData: FormData) => {
      formData.append('_method', 'PUT');
      return wrap(await laravelPost(`/admin/partners/${id}`, formData));
    },
    remove: async (id: number) => wrap(await laravelDelete(`/admin/partners/${id}`)),
  },
  // Public guest-page content (singleton row)
  guestPage: {
    get: async () => wrap(await laravelGet<GuestPageData>('/admin/guest-page')),
    update: async (formData: FormData) => {
      formData.append('_method', 'PUT');
      return wrap(await laravelPost<GuestPageData>('/admin/guest-page', formData));
    },
  },
  // Doc builder (مركز التوثيق) — sections, documents, and tags
  docSections: {
    list: async () => wrap(await laravelGet('/admin/doc-sections')),
    create: async (d: Record<string, unknown>) => wrap(await laravelPost('/admin/doc-sections', d)),
    update: async (id: number, d: Record<string, unknown>) => wrap(await laravelPut(`/admin/doc-sections/${id}`, d)),
    remove: async (id: number) => wrap(await laravelDelete(`/admin/doc-sections/${id}`)),
    reorder: async (ids: number[]) => wrap(await laravelPost('/admin/doc-sections/reorder', { ids })),
  },
  docs: {
    list: async (p?: { section_id?: number; q?: string }) =>
      wrap(await laravelGet('/admin/docs', toQueryParams(p))),
    get: async (id: number) => wrap(await laravelGet(`/admin/docs/${id}`)),
    create: async (d: Record<string, unknown>) => wrap(await laravelPost('/admin/docs', d)),
    update: async (id: number, d: Record<string, unknown>) => wrap(await laravelPut(`/admin/docs/${id}`, d)),
    remove: async (id: number) => wrap(await laravelDelete(`/admin/docs/${id}`)),
    reorder: async (ids: number[]) => wrap(await laravelPost('/admin/docs/reorder', { ids })),
    // Block images ride laravelUpload for byte-level progress; a screenshot-heavy
    // guide uploads a lot of files and a dead spinner is not good enough.
    uploadImage: async (id: number, formData: FormData, opts?: UploadOpts) =>
      wrap(await laravelUpload<{ path: string; url: string }>(`/admin/docs/${id}/images`, formData, opts)),
    searchStats: async () => wrap(await laravelGet('/admin/docs-search-stats')),
  },
  docTags: {
    list: async () => wrap(await laravelGet('/admin/doc-tags')),
    create: async (d: Record<string, unknown>) => wrap(await laravelPost('/admin/doc-tags', d)),
    update: async (id: number, d: Record<string, unknown>) => wrap(await laravelPut(`/admin/doc-tags/${id}`, d)),
    remove: async (id: number) => wrap(await laravelDelete(`/admin/doc-tags/${id}`)),
  },
  // Footer contact details + social links (singleton row)
  siteSettings: {
    get: async () => wrap(await laravelGet('/admin/site-settings')),
    update: async (d: Record<string, unknown>) => wrap(await laravelPut('/admin/site-settings', d)),
  },
  // Related Values (per skill domain) — shown inside the Career Paths screens
  relatedValueSkills: {
    list: async (p?: Params) =>
      wrap(await laravelGet<PaginatedResult<Record<string, unknown>>>('/admin/related-value-skills', toQueryParams(p))), // { category_id, skill_id, search, page, per_page }
    create: async (d: Record<string, unknown>) =>
      wrap(await laravelPost('/admin/related-value-skills', d)),
    update: async (id: number, d: Record<string, unknown>) =>
      wrap(await laravelPut(`/admin/related-value-skills/${id}`, d)),
    remove: async (id: number) =>
      wrap(await laravelDelete(`/admin/related-value-skills/${id}`)),
  },
  // Levels
  levels: {
    list: async (p?: Params) =>
      wrap(await laravelGet('/admin/levels', toQueryParams(p))),
    create: async (d: Record<string, unknown>) =>
      wrap(await laravelPost('/admin/levels', d)),
    update: async (id: number, d: Record<string, unknown>) =>
      wrap(await laravelPut(`/admin/levels/${id}`, d)),
    remove: async (id: number) =>
      wrap(await laravelDelete(`/admin/levels/${id}`)),
    generate: async (d: { type: 'assessment' | 'category'; owner_id: number }) =>
      wrap(await laravelPost('/admin/levels/generate', d)),
  },
  // Recommendations
  recommendations: {
    list: async (p?: Params) =>
      wrap(await laravelGet<PaginatedResult<Record<string, unknown>>>('/admin/recommendations', toQueryParams(p))),
    create: async (d: Record<string, unknown>) =>
      wrap(await laravelPost('/admin/recommendations', d)),
    update: async (id: number, d: Record<string, unknown>) =>
      wrap(await laravelPut(`/admin/recommendations/${id}`, d)),
    remove: async (id: number) =>
      wrap(await laravelDelete(`/admin/recommendations/${id}`)),
    activate: async (id: number) =>
      wrap(await laravelPost(`/admin/recommendations/${id}/activate`)),
    deactivate: async (id: number) =>
      wrap(await laravelPost(`/admin/recommendations/${id}/deactivate`)),
  },
  // Assigns
  assigns: {
    list: async (p?: Params) =>
      wrap(await laravelGet<PaginatedResult<Record<string, unknown>>>('/admin/assigns', toQueryParams(p))),
    create: async (d: Record<string, unknown>) =>
      wrap(await laravelPost('/admin/assigns', d)),
    update: async (id: number, d: Record<string, unknown>) =>
      wrap(await laravelPut(`/admin/assigns/${id}`, d)),
    revoke: async (id: number) =>
      wrap(await laravelPost(`/admin/assigns/${id}/revoke`)),
    remove: async (id: number) =>
      wrap(await laravelDelete(`/admin/assigns/${id}`)),
  },
  // Assessment-level options
  assessmentOptions: {
    list: async (assessmentId: number) =>
      wrap(await laravelGet(`/admin/assessments/${assessmentId}/options`)),
    create: async (assessmentId: number, d: Record<string, unknown>) =>
      wrap(await laravelPost(`/admin/assessments/${assessmentId}/options`, d)),
    update: async (assessmentId: number, id: number, d: Record<string, unknown>) =>
      wrap(await laravelPut(`/admin/assessments/${assessmentId}/options/${id}`, d)),
    remove: async (assessmentId: number, id: number) =>
      wrap(await laravelDelete(`/admin/assessments/${assessmentId}/options/${id}`)),
  },
  // Domain-level options — per assessment, since the domain itself is shared
  categoryOptions: {
    list: async (assessmentId: number, categoryId: number) =>
      wrap(await laravelGet(`/admin/assessments/${assessmentId}/categories/${categoryId}/options`)),
    create: async (assessmentId: number, categoryId: number, d: Record<string, unknown>) =>
      wrap(await laravelPost(`/admin/assessments/${assessmentId}/categories/${categoryId}/options`, d)),
    update: async (assessmentId: number, categoryId: number, id: number, d: Record<string, unknown>) =>
      wrap(await laravelPut(`/admin/assessments/${assessmentId}/categories/${categoryId}/options/${id}`, d)),
    remove: async (assessmentId: number, categoryId: number, id: number) =>
      wrap(await laravelDelete(`/admin/assessments/${assessmentId}/categories/${categoryId}/options/${id}`)),
  },
  // Journeys
  journeys: {
    list: async () => wrap(await laravelGet('/admin/journeys')),
    create: async (d: Record<string, unknown>) => wrap(await laravelPost('/admin/journeys', d)),
    get: async (id: number) => wrap(await laravelGet(`/admin/journeys/${id}`)),
    map: async (id: number) => wrap(await laravelGet(`/admin/journeys/${id}/map`)),
    update: async (id: number, d: Record<string, unknown>) => wrap(await laravelPut(`/admin/journeys/${id}`, d)),
    remove: async (id: number) => wrap(await laravelDelete(`/admin/journeys/${id}`)),
    activate: async (id: number) => wrap(await laravelPost(`/admin/journeys/${id}/activate`)),
    deactivate: async (id: number) => wrap(await laravelPost(`/admin/journeys/${id}/deactivate`)),
  },
  // Journey Phases
  journeyPhases: {
    list: async (journeyId: number) => wrap(await laravelGet(`/admin/journeys/${journeyId}/phases`)),
    create: async (journeyId: number, d: Record<string, unknown>) => wrap(await laravelPost(`/admin/journeys/${journeyId}/phases`, d)),
    update: async (journeyId: number, id: number, d: Record<string, unknown>) => wrap(await laravelPut(`/admin/journeys/${journeyId}/phases/${id}`, d)),
    remove: async (journeyId: number, id: number) => wrap(await laravelDelete(`/admin/journeys/${journeyId}/phases/${id}`)),
    reorder: async (journeyId: number, ids: number[]) => wrap(await laravelPost(`/admin/journeys/${journeyId}/phases/reorder`, { ids })),
  },
  // Journey Stations
  journeyStations: {
    list: async (phaseId: number) => wrap(await laravelGet(`/admin/phases/${phaseId}/stations`)),
    create: async (phaseId: number, d: Record<string, unknown>) => wrap(await laravelPost(`/admin/phases/${phaseId}/stations`, d)),
    update: async (phaseId: number, id: number, d: Record<string, unknown>) => wrap(await laravelPut(`/admin/phases/${phaseId}/stations/${id}`, d)),
    remove: async (phaseId: number, id: number) => wrap(await laravelDelete(`/admin/phases/${phaseId}/stations/${id}`)),
    reorder: async (phaseId: number, ids: number[]) => wrap(await laravelPost(`/admin/phases/${phaseId}/stations/reorder`, { ids })),
  },
  // Journey Steps
  journeySteps: {
    list: async (stationId: number) => wrap(await laravelGet(`/admin/stations/${stationId}/steps`)),
    create: async (stationId: number, d: Record<string, unknown>) => wrap(await laravelPost(`/admin/stations/${stationId}/steps`, d)),
    update: async (stationId: number, id: number, d: Record<string, unknown>) => wrap(await laravelPut(`/admin/stations/${stationId}/steps/${id}`, d)),
    remove: async (stationId: number, id: number) => wrap(await laravelDelete(`/admin/stations/${stationId}/steps/${id}`)),
    reorder: async (stationId: number, ids: number[]) => wrap(await laravelPost(`/admin/stations/${stationId}/steps/reorder`, { ids })),
  },
  // Journey Phase Activities (attached directly to a phase, no station — admin-only documentation)
  journeyActivities: {
    list: async (journeyId: number, phaseId: number) => wrap(await laravelGet(`/admin/journeys/${journeyId}/phases/${phaseId}/activities`)),
    create: async (journeyId: number, phaseId: number, d: Record<string, unknown>) => wrap(await laravelPost(`/admin/journeys/${journeyId}/phases/${phaseId}/activities`, d)),
    update: async (journeyId: number, phaseId: number, id: number, d: Record<string, unknown>) => wrap(await laravelPut(`/admin/journeys/${journeyId}/phases/${phaseId}/activities/${id}`, d)),
    remove: async (journeyId: number, phaseId: number, id: number) => wrap(await laravelDelete(`/admin/journeys/${journeyId}/phases/${phaseId}/activities/${id}`)),
    reorder: async (journeyId: number, phaseId: number, ids: number[]) => wrap(await laravelPost(`/admin/journeys/${journeyId}/phases/${phaseId}/activities/reorder`, { ids })),
  },
  // Journey Overview
  journeyOverview: {
    get: async () => wrap(await laravelGet('/admin/journey/overview')),
    students: async (p?: Params) =>
      wrap(await laravelGet('/admin/journey/students', toQueryParams(p))),
    studentDetail: async (id: number) =>
      wrap(await laravelGet(`/admin/journey/students/${id}`)),
  },
  // Skill Plans (admin oversight)
  skillPlans: {
    list: async (p?: Params) =>
      wrap(await laravelGet<PaginatedResult<Record<string, unknown>>>('/admin/skill-plans', toQueryParams(p))),
    get: async (id: number) => wrap(await laravelGet(`/admin/skill-plans/${id}`)),
    remove: async (id: number) => wrap(await laravelDelete(`/admin/skill-plans/${id}`)),
    updateNote: async (id: number, comment: string | null) =>
      wrap(await laravelPut(`/admin/skill-plans/${id}/note`, { comment })),
  },
  // Passport Designs (per journey, per category)
  passportDesigns: {
    list: async (journeyId: number) => wrap(await laravelGet(`/admin/journeys/${journeyId}/passport-designs`)),
    upsert: async (journeyId: number, categoryId: number, formData: FormData) =>
      wrap(await laravelPost(`/admin/journeys/${journeyId}/passport-designs/${categoryId}`, formData)),
    deleteImage: async (journeyId: number, categoryId: number, which: 'cover' | 'inner' | 'badge') =>
      wrap(await laravelDelete(`/admin/journeys/${journeyId}/passport-designs/${categoryId}/image/${which}`)),
    // Renders a real sample PDF (mPDF blade + embedded Arabic fonts) — the
    // authoritative WYSIWYG check. PDF rendering can take a few seconds.
    preview: async (
      journeyId: number,
      categoryId: number,
      sample: Record<string, string | number | null | undefined>,
    ) =>
      laravelPostBlob(`/admin/journeys/${journeyId}/passport-designs/${categoryId}/preview`, sample, { timeout: 30000 }),
  },
  // User Import
  importUsers: {
    template: async (role: string) => laravelDownload('/admin/users/import/template', { role }),
    upload: async (formData: FormData) => {
      const baseUrl = (import.meta.env.VITE_LARAVEL_API_BASE_URL || 'http://localhost:8000/api/v1').replace(/\/$/, '');
      const token   = getAccessToken();
      const res     = await fetch(`${baseUrl}/admin/users/import`, {
        method: 'POST',
        headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), Accept: 'application/json' },
        body: formData,
      });
      const json = await res.json() as { success: boolean; data?: { imported: number; errors: { row: number; message: string }[] } };
      if (!res.ok || !json.success) throw new Error('فشل الاستيراد');
      return json.data!;
    },
  },
  // Supporting Resources (Workshops)
  supportingResources: {
    list: async (p?: { q?: string; type?: string; page?: number; per_page?: number }) => {
      const qs: Record<string, string | number> = {};
      if (p?.q) qs.q = p.q;
      if (p?.type) qs.type = p.type;
      if (p?.page) qs.page = p.page;
      if (p?.per_page) qs.per_page = p.per_page;
      return wrap(await laravelGet('/admin/supporting-resources', qs));
    },
    // A workshop PDF can be ~100MB, which never finishes inside laravelPost's 10s
    // fetch timeout. laravelUpload is XHR-based: 10-minute ceiling and real
    // byte-level progress instead of a spinner that dies mid-transfer.
    create: async (formData: FormData, opts?: UploadOpts) =>
      wrap(await laravelUpload('/admin/supporting-resources', formData, opts)),
    update: async (id: number, formData: FormData, opts?: UploadOpts) => {
      formData.append('_method', 'PUT');
      return wrap(await laravelUpload(`/admin/supporting-resources/${id}`, formData, opts));
    },
    remove: async (id: number) => wrap(await laravelDelete(`/admin/supporting-resources/${id}`)),
    removeFile: async (resourceId: number, fileId: number) =>
      wrap(await laravelDelete(`/admin/supporting-resources/${resourceId}/files/${fileId}`)),
    reorder: async (items: { id: number; order: number }[]) =>
      wrap(await laravelPost('/admin/supporting-resources/reorder', { items })),
    /**
     * Stage a podcast audio file before its workshop is saved. Uses the XHR client so the
     * dialog can show real progress and keep Save disabled until the bytes are up.
     */
    uploadAudio: async (
      file: File,
      opts?: { onProgress?: (percent: number) => void; signal?: AbortSignal },
    ) => {
      const fd = new FormData();
      fd.append('file', file);
      return laravelUpload<UploadedAudio>('/admin/supporting-resources/upload-audio', fd, opts);
    },
  },
  notifications: {
    list: async (p?: Record<string, unknown>) =>
      wrap(await laravelGet('/admin/notifications', toQueryParams(p))),
    unreadCount: async () => wrap(await laravelGet('/admin/notifications/unread-count')),
    markRead: async (id: string) => wrap(await laravelPost(`/admin/notifications/${id}/read`)),
    markAllRead: async () => wrap(await laravelPost('/admin/notifications/read-all')),
  },
};
