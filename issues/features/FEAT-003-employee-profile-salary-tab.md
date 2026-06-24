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
- [x] Salary tab on employee profile is enabled and functional.
- [x] Month picker and custom date-range picker both work.
- [x] Breakdown matches the same calculation logic used by real payroll generation — `previewEmployeeSalary` and `generatePeriod` now share one pure `computeEmployeeSalary` helper; a feature test reconciles the preview against a generated `SalarySlip`.
- [x] No `PayrollPeriod`/`SalarySlip` rows are created by viewing this tab (asserted in the test).
- [x] Loading/empty/error states present.
- [x] Feature test comparing the preview output to a known-good payroll calculation for the same employee/period.
- [~] Mobile breakpoint checked (responsive grids/stacked filters at 375px). **AR labels N/A** — the frontend has no i18n infrastructure (no `useTranslation`/`ar.json`/`en.json`); every existing page hardcodes English. Added strings follow that same convention; wiring i18n is out of scope for this issue. Flagged in the final summary.

## Implementation note
- Backend: extracted the pay formula into `PayrollService::computeEmployeeSalary()` (pure, no persistence) and refactored `generatePeriod` to use it, guaranteeing preview == real run. New `previewEmployeeSalary()` + admin-only endpoint `GET /api/v1/admin/payroll/employees/{employee}/salary-preview` (route in the `role:admin` payroll group; controller also authorizes `generate` so it stays admin-only even after FEAT-010 opens read endpoints to accountants). `EmployeeSalaryPreviewRequest` validates `month` OR `date_from`+`date_to`. Tests: `EmployeeSalaryPreviewTest` (reconcile + persists-nothing + month param + non-admin 403 + validation 422); `PayrollGenerationTest` still green after the refactor.
- Frontend: new `SalaryTab` (month / custom-range picker + summary cards + per-project breakdown table, with loading/empty/error states), `useEmployeeSalaryPreview` hook + gateway. Tab enabled in `EmployeeDetail` and kept admin-only (BUG-002 gate). Aggregation report → no `DataTablePagination` (documented exemption).

## Notes
Reported against: https://rigderp.next-version.net/admin/employees/0fef6345-93e4-4893-9fff-c3bb7f669983 (Salary tab)
