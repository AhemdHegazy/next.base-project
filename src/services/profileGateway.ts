/**
 * Profile Gateway — self-service account editing.
 *
 * Wraps the `/auth/profile*` and `/auth/change-password` endpoints the
 * logged-in user calls to edit their OWN account (any role: admin,
 * manager, user, accountant). Distinct from `adminUsersGateway` (which
 * manages OTHER users) and the OTP flows in `authService`.
 *
 * Every mutation returns the refreshed `LaravelUser` in the same
 * `{ user }` envelope as `GET /auth/me`, so the auth session can be
 * reloaded from it.
 */

import {
  laravelDelete,
  laravelPatch,
  laravelPost,
  laravelUpload,
} from '@/integrations/laravel/client';
import type { LaravelUser } from '@/services/authService';

/**
 * Personal fields a user may change on their own profile. Employment /
 * HR fields (role, salary, department, status, …) are intentionally
 * absent — those stay admin-managed and are rejected server-side.
 *
 * `full_name_*` and `address` only take effect when the caller has a
 * linked employee record; the backend ignores them otherwise.
 */
export interface UpdateProfilePayload {
  name?: string;
  email?: string;
  phone?: string | null;
  full_name_en?: string;
  full_name_ar?: string;
  address?: string | null;
}

export interface ChangePasswordPayload {
  current_password: string;
  password: string;
  password_confirmation: string;
}

/** PATCH /api/v1/auth/profile */
export async function updateMyProfile(
  payload: UpdateProfilePayload,
): Promise<LaravelUser> {
  const { user } = await laravelPatch<{ user: LaravelUser }>('/auth/profile', payload);
  return user;
}

/**
 * POST /api/v1/auth/profile/avatar — multipart, single `image` field.
 * Returns the refreshed user with the new `avatar_url`.
 */
export async function uploadMyAvatar(file: File): Promise<LaravelUser> {
  const formData = new FormData();
  formData.append('image', file);
  const { user } = await laravelUpload<{ user: LaravelUser }>('/auth/profile/avatar', formData);
  return user;
}

/** DELETE /api/v1/auth/profile/avatar — clears the avatar. */
export async function deleteMyAvatar(): Promise<LaravelUser> {
  const { user } = await laravelDelete<{ user: LaravelUser }>('/auth/profile/avatar');
  return user;
}

/**
 * POST /api/v1/auth/change-password — verifies `current_password`, then
 * sets the new one. The current session stays valid (no forced re-login).
 */
export async function changeMyPassword(payload: ChangePasswordPayload): Promise<void> {
  await laravelPost<null>('/auth/change-password', payload);
}
