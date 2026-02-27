/**
 * Admin Users Gateway
 * 
 * PR #9B: Admin User Management - All user management operations now go through Laravel API.
 * Replaces Supabase-based admin user calls.
 */

import { laravelGet, laravelPost, laravelPut, laravelDelete } from '@/integrations/laravel/client';

/**
 * User interface matching Laravel User model
 */
export interface AdminUser {
  id: string;
  name: string;
  email: string;
  role: 'user' | 'provider' | 'admin';
  phone?: string | null;
  avatar_url?: string | null;
  interests?: string[] | null;
  suspended_at?: string | null;
  created_at: string;
  updated_at: string;
  // Related data (when loaded)
  provider?: unknown;
  bookings?: unknown[];
  reviews?: unknown[];
  savedItems?: unknown[];
}

/**
 * Paginated users response
 */
export interface PaginatedUsersResponse {
  data: AdminUser[];
  meta: {
    current_page: number;
    per_page: number;
    total: number;
    last_page: number;
  };
}

/**
 * Single user response
 */
export interface UserResponse {
  user: AdminUser;
}

/**
 * Suspend user response
 */
export interface SuspendUserResponse {
  user: AdminUser;
}

/**
 * Reset password response
 */
export interface ResetPasswordResponse {
  user: AdminUser;
  temporary_password: string;
}

/**
 * Get users list with filtering and pagination
 * 
 * GET /api/v1/admin/users
 * 
 * @param params - Query parameters for filtering and pagination
 * @returns Paginated users response
 */
export async function getUsers(params?: {
  role?: 'user' | 'provider' | 'admin';
  status?: 'active' | 'suspended';
  created_at_from?: string;
  created_at_to?: string;
  search?: string;
  sort_by?: string;
  sort_order?: 'asc' | 'desc';
  per_page?: number;
  page?: number;
}): Promise<PaginatedUsersResponse> {
  const response = await laravelGet<PaginatedUsersResponse>('/admin/users', params);
  return response;
}

/**
 * Get user by ID
 * 
 * GET /api/v1/admin/users/{id}
 * 
 * @param userId - User ID
 * @returns User response
 */
export async function getUserById(userId: string): Promise<UserResponse> {
  const response = await laravelGet<UserResponse>(`/admin/users/${userId}`);
  return response;
}

/**
 * Suspend a user
 * 
 * POST /api/v1/admin/users/{id}/suspend
 * 
 * @param userId - User ID
 * @param reason - Optional suspension reason
 * @returns Suspend user response
 */
export async function suspendUser(
  userId: string,
  reason?: string
): Promise<SuspendUserResponse> {
  const body: { reason?: string } = {};
  if (reason) {
    body.reason = reason;
  }
  
  const response = await laravelPost<SuspendUserResponse>(
    `/admin/users/${userId}/suspend`,
    body
  );
  return response;
}

/**
 * Unsuspend (reactivate) a user
 * 
 * POST /api/v1/admin/users/{id}/unsuspend
 * 
 * @param userId - User ID
 * @returns User response
 */
export async function unsuspendUser(userId: string): Promise<UserResponse> {
  const response = await laravelPost<UserResponse>(
    `/admin/users/${userId}/unsuspend`
  );
  return response;
}

/**
 * Reset user password
 * 
 * POST /api/v1/admin/users/{id}/reset-password
 * 
 * @param userId - User ID
 * @returns Reset password response with temporary password
 */
export async function resetUserPassword(
  userId: string
): Promise<ResetPasswordResponse> {
  const response = await laravelPost<ResetPasswordResponse>(
    `/admin/users/${userId}/reset-password`
  );
  return response;
}

/**
 * Create a new admin user
 * 
 * POST /api/v1/admin/users
 * 
 * @param data - User data
 * @returns User response
 */
export async function createAdminUser(data: {
  name: string;
  email: string;
  password: string;
  phone?: string;
}): Promise<UserResponse> {
  const response = await laravelPost<UserResponse>('/admin/users', {
    ...data,
    role: 'admin',
  });
  return response;
}

/**
 * Update an admin user
 * 
 * PUT /api/v1/admin/users/{id}
 * 
 * @param userId - User ID
 * @param data - Updated user data
 * @returns User response
 */
export async function updateAdminUser(
  userId: string,
  data: {
    name?: string;
    email?: string;
    phone?: string;
  }
): Promise<UserResponse> {
  const response = await laravelPut<UserResponse>(`/admin/users/${userId}`, data);
  return response;
}

/**
 * Delete an admin user
 * 
 * DELETE /api/v1/admin/users/{id}
 * 
 * @param userId - User ID
 */
export async function deleteAdminUser(userId: string): Promise<void> {
  await laravelDelete(`/admin/users/${userId}`);
}

