<?php

namespace App\Enums;

/**
 * Named capabilities granted from Settings → Access.
 *
 * Role is still the eligibility floor: a manager can never receive a
 * payroll key, an accountant can never receive timesheets.view. The
 * primary admin is treated as holding every key without grant rows.
 */
enum AccessPermission: string
{
    case PayrollView = 'payroll.view';
    case PayrollCreate = 'payroll.create';
    case PayrollViewEmployee = 'payroll.view_employee';
    case PayrollCreateSingle = 'payroll.create_single';
    case InvoicingReportingView = 'invoicing_reporting.view';
    case TimesheetsView = 'timesheets.view';
    case MonthlySummaryView = 'monthly_summary.view';
    case TimeTrackingReportingView = 'time_tracking_reporting.view';
    case EmployeesView = 'employees.view';
    case EmployeesViewSalary = 'employees.view_salary';
    case ProjectsViewActualCost = 'projects.view_actual_cost';

    /**
     * @return list<string>
     */
    public function eligibleRoles(): array
    {
        return match ($this) {
            self::PayrollView,
            self::PayrollCreate,
            self::PayrollViewEmployee,
            self::PayrollCreateSingle,
            self::InvoicingReportingView,
            self::EmployeesView,
            self::EmployeesViewSalary => ['admin', 'accountant'],
            self::ProjectsViewActualCost => ['accountant'],
            self::TimesheetsView,
            self::MonthlySummaryView,
            self::TimeTrackingReportingView => ['admin', 'manager'],
        };
    }

    public function group(): string
    {
        return match ($this) {
            self::PayrollView,
            self::PayrollCreate,
            self::PayrollViewEmployee,
            self::PayrollCreateSingle => 'payroll',
            self::InvoicingReportingView => 'invoicing',
            self::TimesheetsView,
            self::MonthlySummaryView,
            self::TimeTrackingReportingView => 'time_tracking',
            self::EmployeesView,
            self::EmployeesViewSalary => 'employees',
            self::ProjectsViewActualCost => 'projects',
        };
    }

    public function label(): string
    {
        return match ($this) {
            self::PayrollView => 'View payroll',
            self::PayrollCreate => 'Create payroll',
            self::PayrollViewEmployee => 'View per-employee payroll',
            self::PayrollCreateSingle => 'Create payroll for one employee',
            self::InvoicingReportingView => 'View invoicing reporting',
            self::TimesheetsView => 'View timesheets (review)',
            self::MonthlySummaryView => 'View monthly summary',
            self::TimeTrackingReportingView => 'View time tracking reporting',
            self::EmployeesView => 'View employee directory',
            self::EmployeesViewSalary => 'View employee salary',
            self::ProjectsViewActualCost => 'View actual cost and actual price',
        };
    }

    public function description(): string
    {
        return match ($this) {
            self::PayrollView => 'Open Payroll periods, slips, and breakdowns. Slip pay amounts are visible.',
            self::PayrollCreate => 'Generate a monthly payroll period. Accountants are limited to employees on their assigned projects. Mark paid, delete, and export stay admin-only.',
            self::PayrollViewEmployee => 'Open the Salary tab on an employee profile and the per-employee salary preview.',
            self::PayrollCreateSingle => 'Add a salary slip for one employee to the month’s period (creates the period if needed).',
            self::InvoicingReportingView => 'Open Invoicing Reporting. Accountants still only see assigned projects.',
            self::TimesheetsView => 'Open the team timesheet review list. Own timesheets stay available without this grant.',
            self::MonthlySummaryView => 'Open Monthly Summary (hours). Pay figures stay behind payroll or salary access.',
            self::TimeTrackingReportingView => 'Open Time Tracking Reporting. Managers still only see led projects.',
            self::EmployeesView => 'Open the employee directory. Accountants see only employees on assigned projects, read-only.',
            self::EmployeesViewSalary => 'See basic salary and hourly rate on employee records.',
            self::ProjectsViewActualCost => 'Show Actual cost and Actual Price on assigned projects (finance summary tile, cost card, cost-vs-estimate lists, and related alerts). Without this grant, accountants still see contract, collected, and expected price.',
        };
    }

    public function isEligible(string $role): bool
    {
        return in_array($role, $this->eligibleRoles(), true);
    }

    /**
     * @return list<self>
     */
    public static function forRole(string $role): array
    {
        return array_values(array_filter(
            self::cases(),
            fn (self $permission) => $permission->isEligible($role),
        ));
    }

    /**
     * @return list<string>
     */
    public static function values(): array
    {
        return array_map(fn (self $c) => $c->value, self::cases());
    }
}
