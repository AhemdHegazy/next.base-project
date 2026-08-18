/**
 * Student API Service
 *
 * Wraps Laravel endpoints under `/student/*` used by the student dashboard.
 * Mirrors the shape previously exposed by `frontend/src/api/student.ts`.
 */
import { laravelGet, laravelPut, laravelPost, laravelDelete } from '@/integrations/laravel/client';
import type { AxiosLikeResponse } from './adminApiService';

const wrap = <T,>(data: T): AxiosLikeResponse<T> => ({ data });

export interface StudentProfilePayload {
  name?: string;
  phone?: string | null;
  area_id?: number | null;
  district_id?: number | null;
  department_id?: number | null;
  school_id?: number | null;
  current_password?: string;
  password?: string;
  password_confirmation?: string;
}

export interface LocationItem {
  id: number;
  name_ar: string;
  name_en: string;
}

export interface SchoolItem extends LocationItem {
  area_id: number;
  department_id: number;
}

export const studentApi = {
  assessments: {
    list: async () => wrap(await laravelGet('/student/assessments')),
    get: async (id: number) => wrap(await laravelGet(`/student/assessments/${id}`)),
    history: async (page = 1) => wrap(await laravelGet(`/student/my-assessments?page=${page}`)),
  },
  attempts: {
    start: async (assessmentId: number) => wrap(await laravelPost(`/student/assessments/${assessmentId}/start`, {})),
    get: async (attemptId: number) => wrap(await laravelGet(`/student/attempts/${attemptId}`)),
    take: async (attemptId: number) => wrap(await laravelGet(`/student/attempts/${attemptId}/take`)),
    answer: async (attemptId: number, data: { question_id: number; option_id: number }) =>
      wrap(await laravelPost(`/student/attempts/${attemptId}/answer`, data)),
    submit: async (attemptId: number) => wrap(await laravelPost(`/student/attempts/${attemptId}/submit`, {})),
    results: async (attemptId: number) => wrap(await laravelGet(`/student/attempts/${attemptId}/results`)),
  },
  journey: async () => wrap(await laravelGet('/student/journey')),
  steps: {
    get: async (stepId: number) => wrap(await laravelGet(`/student/journey/steps/${stepId}`)),
    submission: async (stepId: number) => wrap(await laravelGet(`/student/journey/steps/${stepId}/submission`)),
    submit: async (stepId: number, content: Record<string, unknown>) =>
      wrap(await laravelPost(`/student/journey/steps/${stepId}/submit`, content)),
    save: async (stepId: number, content: Record<string, unknown>) =>
      wrap(await laravelPost(`/student/journey/steps/${stepId}/save`, content)),
    board: async (stepId: number) => wrap(await laravelGet(`/student/journey/steps/${stepId}/board`)),
    createPost: async (stepId: number, data: Record<string, unknown>) =>
      wrap(await laravelPost(`/student/journey/steps/${stepId}/posts`, data)),
  },
  posts: {
    react: async (postId: number, type: string) =>
      wrap(await laravelPost(`/student/journey/posts/${postId}/react`, { type })),
    comments: async (postId: number) => wrap(await laravelGet(`/student/journey/posts/${postId}/comments`)),
    addComment: async (postId: number, body: string) =>
      wrap(await laravelPost(`/student/journey/posts/${postId}/comments`, { body })),
    addReply: async (commentId: number, body: string) =>
      wrap(await laravelPost(`/student/journey/comments/${commentId}/replies`, { body })),
  },
  skillPlan: {
    sections: {
      create: async (stepId: number, data: Record<string, unknown>) =>
        wrap(await laravelPost(`/student/journey/steps/${stepId}/plan/sections`, data)),
      update: async (stepId: number, sectionId: number, data: Record<string, unknown>) =>
        wrap(await laravelPut(`/student/journey/steps/${stepId}/plan/sections/${sectionId}`, data)),
      remove: async (stepId: number, sectionId: number) =>
        wrap(await laravelDelete(`/student/journey/steps/${stepId}/plan/sections/${sectionId}`)),
    },
    works: {
      create: async (stepId: number, data: Record<string, unknown>) =>
        wrap(await laravelPost(`/student/journey/steps/${stepId}/plan/works`, data)),
      update: async (stepId: number, workId: number, data: Record<string, unknown>) =>
        wrap(await laravelPut(`/student/journey/steps/${stepId}/plan/works/${workId}`, data)),
      remove: async (stepId: number, workId: number) =>
        wrap(await laravelDelete(`/student/journey/steps/${stepId}/plan/works/${workId}`)),
    },
  },
  passport: {
    get: async () => wrap(await laravelGet('/student/journey/passport')),
    /** Acknowledge a celebration tier (1 = passport, 2 = badge) so it never fires again. */
    celebrate: async (level: 1 | 2) =>
      wrap(await laravelPost('/student/journey/passport/celebrate', { level })),
    getPublic: async (uuid: string) => wrap(await laravelGet(`/public/passport/${uuid}`)),
    progressReport: async () => wrap(await laravelGet('/student/journey/progress-report')),
    nominations: async () => wrap(await laravelGet('/student/journey/nominations')),
    finalReport: async () => wrap(await laravelGet('/student/journey/final-report')),
  },
  dashboard: async () => wrap(await laravelGet('/student/dashboard')),
  grades: async () => wrap(await laravelGet('/student/grades')),
  teacher: async () => wrap(await laravelGet('/student/teacher')),
  progress: async () => wrap(await laravelGet('/student/progress')),
  getProfile: async () => wrap(await laravelGet('/student/profile')),
  updateProfile: async (payload: StudentProfilePayload) =>
    wrap(await laravelPut('/student/profile', payload)),
  getAreas: async () => wrap(await laravelGet('/public/areas')),
  getDistricts: async (areaId: number) =>
    wrap(await laravelGet(`/public/districts?area_id=${areaId}`)),
  getDepartments: async (areaId: number) =>
    wrap(await laravelGet(`/public/departments?area_id=${areaId}`)),
  getSchools: async (departmentId: number, search = '') =>
    wrap(await laravelGet(`/public/schools?department_id=${departmentId}&search=${encodeURIComponent(search)}`)),
  addSchool: async (payload: { name_ar: string; name_en?: string; area_id: number; department_id: number }) =>
    wrap(await laravelPost('/public/schools', payload)),
  supportingResources: {
    list: async (p?: { type?: string }) =>
      wrap(await laravelGet('/student/supporting-resources', p as Record<string, string | number | boolean> | undefined)),
    /** Short-lived signed URL — fetch without Authorization to avoid CORS preflight races. */
    fileUrl: async (id: number) =>
      wrap(await laravelGet<{ url: string }>(`/student/supporting-resources/${id}/file-url`)),
  },
  notifications: {
    list: async (p?: Record<string, unknown>) =>
      wrap(await laravelGet('/student/notifications', p as Record<string, string | number | boolean> | undefined)),
    unreadCount: async () => wrap(await laravelGet('/student/notifications/unread-count')),
    markRead: async (id: string) => wrap(await laravelPost(`/student/notifications/${id}/read`)),
    markAllRead: async () => wrap(await laravelPost('/student/notifications/read-all')),
  },
  /** The single thread with the assigned teacher. `after_id` keeps polling cheap. */
  chat: {
    conversation: async () => wrap(await laravelGet('/student/chat/conversation')),
    messages: async (p?: { after_id?: number; per_page?: number }) =>
      wrap(await laravelGet('/student/chat/messages', p as Record<string, string | number | boolean> | undefined)),
    send: async (formData: FormData) => wrap(await laravelPost('/student/chat/messages', formData)),
    markRead: async () => wrap(await laravelPost('/student/chat/read')),
    unreadCount: async () => wrap(await laravelGet('/student/chat/unread-count')),
  },
};
