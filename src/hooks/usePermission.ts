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

/**
 * Project labour cost figures: Actual cost card and Finance Summary
 * Actual Price. Engineers and managers never see them. Admins always
 * do. Accountants need the `projects.view_actual_cost` grant.
 */
export function useCanSeeProjectActualCost(): boolean {
  const { user } = useAuth();
  const granted = usePermission('projects.view_actual_cost');
  if (!user) {
    return false;
  }
  if (user.role === 'user' || user.role === 'manager') {
    return false;
  }
  if (user.role === 'admin') {
    return true;
  }
  return granted;
}
