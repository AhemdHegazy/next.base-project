/**
 * User Options Gateway
 *
 * Wraps `GET /api/v1/users/options` — the slim, non-admin-only picker
 * source for user-backed dropdowns. `/admin/users` stays admin-only and
 * keeps serving the Users admin screens; this exists so a manager can
 * populate the project form's Accountant dropdown without being handed
 * the whole user directory.
 */

import { laravelGetPaginated } from '@/integrations/laravel/client';

export interface UserOption {
  id: string;
  name: string;
  email: string;
  role: 'user' | 'manager' | 'admin' | 'accountant';
}

export interface UserOptionListResponse {
  data: UserOption[];
  meta: {
    page: number;
    per_page: number;
    total: number;
    last_page: number;
  };
}

/**
 * GET /api/v1/users/options?role=accountant
 *
 * `role` is validated server-side down to `accountant` — this is not a
 * general user directory for managers.
 */
export async function getAccountantOptions(): Promise<UserOptionListResponse> {
  return laravelGetPaginated<UserOption>('/users/options', {
    role: 'accountant',
    status: 'active',
    per_page: 200,
  });
}
