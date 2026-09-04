export type AccessPermissionKey =
  | 'payroll.view'
  | 'payroll.create'
  | 'payroll.view_employee'
  | 'payroll.create_single'
  | 'invoicing_reporting.view'
  | 'timesheets.view'
  | 'monthly_summary.view'
  | 'time_tracking_reporting.view'
  | 'employees.view'
  | 'employees.view_salary'
  | 'projects.view_actual_cost';

export type AccessEligibleRole = 'admin' | 'manager' | 'accountant';

export interface AccessUser {
  id: string;
  name: string;
  email: string;
  role: AccessEligibleRole | string;
  is_primary: boolean;
}

export interface AccessPermissionRow {
  key: AccessPermissionKey;
  group: string;
  label: string;
  description: string;
  eligible_roles: AccessEligibleRole[];
  user_ids: string[];
}

export interface AccessCatalog {
  permissions: AccessPermissionRow[];
  users: AccessUser[];
}
