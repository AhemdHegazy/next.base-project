/**
 * Active user-account pickers (engineers, managers, accountants, admins).
 *
 * Backed by `/users/options`, not `/employees/options`. Accountants
 * often have a login and no employee row — the Users page lists them,
 * and leave allocation must too.
 */

import { useQuery } from '@tanstack/react-query';

import {
  getAllUserOptions,
  type UserOptionRole,
} from '@/services/userOptionsGateway';

const USER_OPTIONS_KEY = ['users', 'options'] as const;

export function useUserOptions(
  roles: UserOptionRole[],
  enabled = true,
) {
  return useQuery({
    queryKey: [...USER_OPTIONS_KEY, 'all', { roles, status: 'active' as const }],
    queryFn: () => getAllUserOptions({ roles, status: 'active' }),
    staleTime: 5 * 60 * 1000,
    enabled,
  });
}
