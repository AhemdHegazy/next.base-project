/**
 * Admin Gateway
 * 
 * Simplified for Rigid ERP | Admin Login.
 * Only includes dashboard stats and user management.
 */

import {
  laravelGet,
  laravelGetPaginated,
  laravelPost,
  laravelPut,
  laravelDelete,
  type LaravelPaginated,
} from '@/integrations/laravel/client';
import type { ProjectOverEstimate } from '@/types/project';

/**
 * Dashboard statistics — mirrors `AnalyticsController::overview()`.
 * Headline counters + the three series that feed the Recharts
 * components on the admin dashboard.
 */
export interface DashboardStats {
  // Headline user counters
  totalUsers: number;
  totalAdmins: number;
  totalManagers: number;
  totalEngineers: number;
  usersToday: number;
  usersThisWeek: number;

  // Entity totals
  totalEmployees: number;
  totalProjects: number;
  totalClients: number;
  totalServices: number;
  totalProjectKinds: number;
  totalDepartments: number;
  totalPositions: number;
  totalEmployeeTypes: number;

  // Chart series
  userRoleBreakdown: Array<{ role: 'admin' | 'manager' | 'user'; count: number }>;
  projectStatusBreakdown: Array<{ status: string; count: number }>;
  userGrowth6Months: Array<{ month: string; label: string; count: number }>;
  projectsPerKind: Array<{ code: string; name: string; count: number }>;

  // "Projects Exceed Estimated Hours" — computed live (not cached) so the
  // over-budget list stays current. Empty when projects/time_tracking off.
  projectsOverEstimate: ProjectOverEstimate[];
}

const EMPTY_STATS: DashboardStats = {
  totalUsers: 0,
  totalAdmins: 0,
  totalManagers: 0,
  totalEngineers: 0,
  usersToday: 0,
  usersThisWeek: 0,
  totalEmployees: 0,
  totalProjects: 0,
  totalClients: 0,
  totalServices: 0,
  totalProjectKinds: 0,
  totalDepartments: 0,
  totalPositions: 0,
  totalEmployeeTypes: 0,
  userRoleBreakdown: [],
  projectStatusBreakdown: [],
  userGrowth6Months: [],
  projectsPerKind: [],
  projectsOverEstimate: [],
};

/**
 * Get dashboard statistics.
 * Falls back to an empty shape so the page renders even if the
 * endpoint is unreachable.
 */
export async function getDashboardStats(): Promise<DashboardStats> {
  try {
    const response = await laravelGet<DashboardStats>('/admin/analytics/overview');
    return response;
  } catch (error) {
    console.warn('Dashboard stats endpoint not available:', error);
    return EMPTY_STATS;
  }
}

/**
 * Get users list with pagination — uses the shared LaravelPaginated<T>
 * envelope so callers receive `{ data, meta }` at the top level.
 */
export type PaginatedUsersResponse = LaravelPaginated<unknown>;

export async function getUsers(params?: {
  role?: 'user' | 'manager' | 'admin' | 'accountant';
  status?: 'active' | 'suspended';
  search?: string;
  page?: number;
  per_page?: number;
  sort_by?: string;
  sort_order?: 'asc' | 'desc';
}): Promise<PaginatedUsersResponse> {
  return laravelGetPaginated<unknown>('/admin/users', params);
}

/**
 * Get user by ID
 */
export interface UserResponse {
  user: unknown;
}

export async function getUserById(userId: string): Promise<unknown> {
  const response = await laravelGet<UserResponse>(`/admin/users/${userId}`);
  return response.user || response;
}

/**
 * Optional "also create an employee record" block sent alongside a new
 * user. `basic_salary` is integer piasters (EGP × 100). Ignored server-side
 * for the accountant role.
 */
export interface CreateUserEmployeeBlock {
  full_name_en: string;
  full_name_ar: string;
  department: string;
  employment_type: 'full_time' | 'part_time' | 'contract';
  hire_date: string; // YYYY-MM-DD
  basic_salary: number; // piasters
  position_id?: string | null;
  national_id?: string | null;
  address?: string | null;
}

/**
 * Create user. When `employee` is present the backend creates a linked
 * employee record in the same transaction.
 */
export async function createUser(data: {
  name: string;
  email: string;
  password: string;
  role?: 'user' | 'manager' | 'admin' | 'accountant';
  phone?: string;
  /** Accepted but ignored by the backend — kept for the legacy form field. */
  university?: string;
  employee?: CreateUserEmployeeBlock;
}): Promise<unknown> {
  return await laravelPost('/admin/users', data);
}

/**
 * Update user
 */
export async function updateUser(userId: string, data: {
  name?: string;
  email?: string;
  phone?: string;
  role?: 'user' | 'manager' | 'admin' | 'accountant';
}): Promise<unknown> {
  return await laravelPut(`/admin/users/${userId}`, data);
}

/**
 * Delete user (soft delete)
 */
export async function deleteUser(userId: string): Promise<void> {
  await laravelDelete(`/admin/users/${userId}`);
}

/**
 * Suspend user
 */
export async function suspendUser(userId: string, reason?: string): Promise<unknown> {
  return await laravelPost(`/admin/users/${userId}/suspend`, { reason });
}

/**
 * Unsuspend user
 */
export async function unsuspendUser(userId: string): Promise<unknown> {
  return await laravelPost(`/admin/users/${userId}/unsuspend`);
}

/**
 * Reset user password
 */
export async function resetUserPassword(userId: string): Promise<void> {
  await laravelPost(`/admin/users/${userId}/reset-password`);
}
