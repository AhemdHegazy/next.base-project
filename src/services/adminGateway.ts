/**
 * Admin Gateway
 * 
 * Simplified for authentication + admin template.
 * Only includes dashboard stats and user management.
 */

import { laravelGet, laravelPost, laravelPut, laravelDelete } from '@/integrations/laravel/client';

/**
 * Dashboard statistics
 */
export interface DashboardStats {
  totalUsers: number;
  totalAdmins: number;
  usersToday: number;
  usersThisWeek: number;
}

/**
 * Get dashboard statistics
 */
export async function getDashboardStats(): Promise<DashboardStats> {
  try {
    const response = await laravelGet<DashboardStats>('/admin/analytics/overview');
    return response;
  } catch (error) {
    console.warn('Dashboard stats endpoint not available:', error);
    return {
      totalUsers: 0,
      totalAdmins: 0,
      usersToday: 0,
      usersThisWeek: 0,
    };
  }
}

/**
 * Get users list with pagination
 */
export interface PaginatedUsersResponse {
  data: unknown[];
  meta: {
    current_page: number;
    per_page: number;
    total: number;
    last_page: number;
  };
}

export async function getUsers(params?: {
  role?: 'user' | 'admin' | 'provider';
  status?: 'active' | 'suspended';
  search?: string;
  page?: number;
  per_page?: number;
  sort_by?: string;
  sort_order?: 'asc' | 'desc';
}): Promise<PaginatedUsersResponse> {
  const response = await laravelGet<PaginatedUsersResponse>('/admin/users', params);
  return response;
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
 * Create user
 */
export async function createUser(data: {
  name: string;
  email: string;
  password: string;
  role?: 'user' | 'admin' | 'provider';
  phone?: string;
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
  role?: 'user' | 'admin' | 'provider';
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
