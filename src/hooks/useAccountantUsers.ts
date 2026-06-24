/**
 * Convenience hook that returns the list of users with `role=accountant`.
 *
 * Used by the project create/edit form to populate the "Accountant"
 * dropdown. Bounded list (caps at per_page=100, mirroring the manager
 * dropdown) — admins won't have hundreds of accountants in practice;
 * pagination is unnecessary here. The query is cached for 5 min so
 * flipping between Add/Edit doesn't refetch.
 */

import { useQuery } from '@tanstack/react-query';
import { getUsers, type AdminUser } from '@/services/adminUsersGateway';

const ACCOUNTANT_USERS_KEY = ['admin', 'users', 'accountants'] as const;

export interface AccountantOption {
  id: string;
  name: string;
  email: string;
}

export function useAccountantUsers() {
  return useQuery({
    queryKey: ACCOUNTANT_USERS_KEY,
    queryFn: () => getUsers({ role: 'accountant', status: 'active', per_page: 100 }),
    staleTime: 5 * 60 * 1000,
    select: (response): AccountantOption[] =>
      response.data.map((u: AdminUser) => ({
        id: u.id,
        name: u.name,
        email: u.email,
      })),
  });
}
