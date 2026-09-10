/**
 * User Options Gateway
 *
 * Wraps `GET /api/v1/users/options` — the slim picker source for
 * user-backed dropdowns. `/admin/users` stays admin-only and keeps
 * serving the Users admin screens.
 *
 * Managers may only request `role=accountant` (project form).
 * Admins may pass `roles[]` so leave-balance allocation lists every
 * login from the users table.
 */

import { laravelGetPaginated, type LaravelGetParams } from '@/integrations/laravel/client';

export type UserOptionRole = 'user' | 'manager' | 'admin' | 'accountant';

export interface UserOption {
  id: string;
  name: string;
  email: string;
  role: UserOptionRole;
  employee_id: string | null;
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

export interface UserOptionsParams {
  role?: UserOptionRole;
  roles?: UserOptionRole[];
  status?: 'active' | 'suspended';
  per_page?: number;
  page?: number;
}

export async function getUserOptions(
  params: UserOptionsParams = {},
): Promise<UserOptionListResponse> {
  return laravelGetPaginated<UserOption>('/users/options', params as LaravelGetParams);
}

const USER_OPTIONS_MAX_PER_PAGE = 200;

/** Page through `/users/options` so pickers are not capped at 200 rows. */
export async function getAllUserOptions(
  params: UserOptionsParams = {},
): Promise<UserOption[]> {
  const first = await getUserOptions({
    ...params,
    page: 1,
    per_page: USER_OPTIONS_MAX_PER_PAGE,
  });
  const lastPage = first.meta.last_page ?? 1;
  if (lastPage <= 1) {
    return first.data;
  }

  const rest = await Promise.all(
    Array.from({ length: lastPage - 1 }, (_, i) =>
      getUserOptions({
        ...params,
        page: i + 2,
        per_page: USER_OPTIONS_MAX_PER_PAGE,
      }),
    ),
  );

  return [first.data, ...rest.map(r => r.data)].flat();
}

/**
 * GET /api/v1/users/options?role=accountant
 *
 * `role` is validated server-side down to `accountant` for managers —
 * this is not a general user directory for them.
 */
export async function getAccountantOptions(): Promise<UserOptionListResponse> {
  return getUserOptions({
    role: 'accountant',
    status: 'active',
    per_page: 200,
  });
}
