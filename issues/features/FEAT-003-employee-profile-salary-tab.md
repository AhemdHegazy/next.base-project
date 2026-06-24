# FEAT-003: Enable the employee "Salary" tab (per-timesheet salary / mini payroll)

## Module
Employee management / Payroll / Timesheets

## Priority
High

## Problem / motivation
The employee profile (`src/pages/admin/employees/EmployeeDetail.tsx`) already has a **Salary** tab scaffolded in the tab list, but it's currently a disabled placeholder with copy saying it's "Coming in Phase 5". The actual payroll module (`backend/app/Services/PayrollService.php`, `PayrollPeriod`/`SalarySlip`/`SalarySlipLine` models) already exists for running full payroll periods. This task is to enable a **per-employee, ad-hoc view**: salary computed from that employee's timesheets for a selected month or custom date range, without needing to run/finalize a full payroll period — effectively a "mini payroll" preview for one person.

## Requirements
- Enable the Salary tab on the employee profile.
- Let the admin pick either: a specific month, or a custom date range (`date_from` / `date_to`).
- Compute and display the salary breakdown for that employee over the selected period, sourced from their timesheet entries (regular hours, overtime, any existing rate/deduction logic already used by `PayrollService`/`SalarySlip` generation — reuse that calculation logic, don't reimplement salary math from scratch).
- This is a **read-only preview** — it must NOT create/modify a `PayrollPeriod` or `SalarySlip` record. If the existing payroll calculation logic is tightly coupled to period generation, extract the pure calculation into a reusable method/service call rather than duplicating the formula.
- Show a breakdown consistent with how `SalarySlipLine` presents lines elsewhere (so the numbers are recognizable to anyone who's seen a real payroll slip), and total.
- Money formatting: stored/computed in integer piasters per `CLAUDE.md`, formatted as EGP for display.

## Out of scope
- Editing/overriding the computed salary from this tab.
- Triggering an actual payroll run from here.

## Relevant files
- `src/pages/admin/employees/EmployeeDetail.tsx` (placeholder copy around the Salary tab, currently says "Coming in Phase 5")
- `backend/app/Services/PayrollService.php`
- `backend/app/Models/PayrollPeriod.php`, `SalarySlip.php`, `SalarySlipLine.php`
- `backend/app/Http/Resources/SalarySlipResource.php`, `SalarySlipLineResource.php`
- `backend/app/Http/Controllers/Api/V1/Admin/PayrollController.php`
- `src/hooks/usePayroll.ts`
- `src/services/payrollGateway.ts`
- `src/utils/money.ts`

## Acceptance criteria
- [ ] Salary tab on employee profile is enabled and functional.
- [ ] Month picker and custom date-range picker both work.
- [ ] Breakdown matches the same calculation logic used by real payroll generation (verify against an existing `SalarySlip` for a period that overlaps — numbers should reconcile for the overlapping days).
- [ ] No `PayrollPeriod`/`SalarySlip` rows are created by viewing this tab.
- [ ] Loading/empty/error states present.
- [ ] Feature test comparing the preview output to a known-good payroll calculation for the same employee/period.
- [ ] AR + EN labels, mobile breakpoint checked.

## Notes
Reported against: https://rigderp.next-version.net/admin/employees/0fef6345-93e4-4893-9fff-c3bb7f669983 (Salary tab)
