/**
 * Convenience hook that returns the list of users with `role=accountant`.
 *
 * Used by the project create/edit form to populate the "Accountant"
 * dropdown. Backed by `/users/options`, not `/admin/users` — the latter
 * is admin-only middleware, so managers 403'd on it and were left with
 * an empty dropdown. Options returns id/name/email for accountants only
 * and is open to admins + managers.
 *
 * Bounded list (caps at per_page=200 server-side) — a firm won't have
 * hundreds of accountants; pagination is unnecessary here. Cached for
 * 5 min so flipping between Add/Edit doesn't refetch.
 */

import { useQuery } from '@tanstack/react-query';
import { getAccountantOptions } from '@/services/userOptionsGateway';

const ACCOUNTANT_USERS_KEY = ['users', 'options', 'accountants'] as const;

export interface AccountantOption {
  id: string;
  name: string;
  email: string;
}

export function useAccountantUsers(enabled = true) {
  return useQuery({
    queryKey: ACCOUNTANT_USERS_KEY,
    queryFn: () => getAccountantOptions(),
    staleTime: 5 * 60 * 1000,
    enabled,
    select: (response): AccountantOption[] =>
      response.data.map(u => ({
        id: u.id,
        name: u.name,
        email: u.email,
      })),
  });
}
