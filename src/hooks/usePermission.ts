import { useAuth } from '@/contexts/AuthContext';
import type { AccessPermissionKey } from '@/types/access';

/**
 * True when the signed-in user holds the named Access grant.
 *
 * The primary admin is treated as holding every key (the API already
 * expands `permissions` for them). Fail-closed while auth is empty.
 */
export function usePermission(key: AccessPermissionKey): boolean {
  const { user } = useAuth();
  if (!user) {
    return false;
  }
  if (user.is_primary) {
    return true;
  }
  return user.permissions?.includes(key) ?? false;
}

export function useCanSeeCompensation(): boolean {
  const payroll = usePermission('payroll.view');
  const salary = usePermission('employees.view_salary');
  return payroll || salary;
}
