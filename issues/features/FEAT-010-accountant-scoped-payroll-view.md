# FEAT-010: Read-only, project-scoped Payroll view for accountants

## Module
Payroll (`/admin/payroll` today; needs an accountant-facing equivalent).

## Priority
High — multi-layer backend change, the most involved item in this batch.

## Problem / motivation
Accountants should be able to see payroll, but only for the projects assigned to them (`projects.accountant_id`) — specifically the clients of those projects and the employees who worked on them. Today payroll is entirely admin-only, and a "period" is a company-wide concept (every employee, every project, in one date range), so this isn't just a visibility toggle — every payroll read endpoint needs project-based scoping added, and the existing "admin-only" gate is actually enforced redundantly (and inconsistently) across three different layers, all of which need updating together.

## Current state (confirmed by code read)

### Three separate, inconsistent role gates today
1. **Route middleware** (`backend/routes/api.php` line 358): the entire `admin/payroll/*` group is `role:admin` only.
2. **`PayrollPolicy`** (`backend/app/Policies/PayrollPolicy.php`): `viewAny`/`view` already allow `admin` OR `manager` — but managers can never reach these methods today because the route middleware above blocks them first. (Pre-existing dead-code inconsistency, not introduced by this change — don't "fix" manager's access as part of this issue, just be aware the Policy and route middleware currently disagree.)
3. **`ListSlipsRequest::authorize()`** (`backend/app/Http/Requests/Payroll/ListSlipsRequest.php` line 27): hardcoded `$this->user()?->hasRole('admin') ?? false` — even stricter than the other two, and it's an inline role check, which `CLAUDE.md` says to avoid (authorization should go through Policy/middleware, not ad-hoc checks like this).

All three need to be updated **consistently** to admit accountants for the read-only endpoints, or the feature will silently 403 even after the others are fixed.

### No existing project-based scoping helper for accountants
`ManagerScopeService` (`backend/app/Services/ManagerScopeService.php`) resolves the employee IDs a manager may see, but its own doc comment says it "returns an empty array if the user has no employee record (e.g. an accountant)" — it was deliberately written to exclude accountants, who need a different scoping basis (`projects.accountant_id`, not `manager_id`/`project_manager_id`).

**Recommended approach** (mirrors `ManagerScopeService`'s existing pattern — not mandatory if a simpler equivalent is implemented, but keeps the logic in one reusable place instead of duplicating `accountant_id` lookups across this issue, FEAT-009, and FEAT-011): add an `AccountantScopeService` with:
- `scopedProjectIds(User $user): array` — `Project::where('accountant_id', $user->id)->pluck('id')`.
- `scopedEmployeeIds(User $user): array` — employee IDs from the `project_employee` pivot for those project IDs (same derivation style as `ManagerScopeService`'s `$memberIds`).

### Payroll data shapes that need scoping
- `PayrollController::index`/`show` (`backend/app/Http/Controllers/Api/V1/Admin/PayrollController.php`) — list/view periods. A period itself isn't project-scoped (it's a date range), so listing periods is fine to allow, **but** `show()` (line 77) does `loadSum('slips', 'total_pay_piasters')` — a **company-wide** total. Showing an accountant the whole company's payroll total for a period (even if they can't see individual slips) is its own scope leak, same flavor as `BUG-002`'s finding for managers. For an accountant, this sum must be recomputed scoped to slip lines touching their projects, not the period-wide total.
- `PayrollController::slips`/`showSlip` — `slipsQuery()` (`PayrollService.php` line 76) supports a single `project_id` filter via `whereHas('lines', ...)`. For accountant scoping this needs to become a forced **array** restriction (an accountant has potentially many projects) — add a new restriction parameter (distinct from the user-supplied single `project_id` filter, same "force-intersect" pattern already used in `ReportingController::timeTracking` lines 46-59 for manager scoping) that narrows to `whereIn('project_id', $accountantProjectIds)` on the slip's lines.
  - **`showSlip` needs a genuine per-row authorization check**, not just a list-level filter: an accountant who knows/guesses another employee's slip UUID could otherwise view a stranger's full salary slip directly. Add a check (Policy method or inline service guard) that the requested slip has at least one line on one of the accountant's projects — 403 if not, mirroring how `ProjectPolicy::view` checks `accountant_id` per-row rather than trusting list scoping alone.
- `PayrollController::breakdown`/`clientBreakdown` (`clientProjectBreakdown()` / `clientBreakdown()` in `PayrollService.php` lines 446+/501+) — these aggregate `SalarySlipLine` by project/client. Same fix: add a forced `whereIn('project_id', $accountantProjectIds)` restriction so an accountant only sees the project/client rows for their own assignments.
- **Exports** (`exportBulkExcel`, `exportEmployeesExcel`, `exportProjectsExcel`, `exportClientsExcel`, `exportSlipExcel`) and **mutations** (`store`/`generate`, `destroy`, `markPaid`, `markSlipPaid`, `preview`) — **out of scope**, stay admin-only. The request only asks for *viewing* payroll, clients, and employees.

## Requirements

### Backend
1. Update the route group (`backend/routes/api.php` line 356-375): split into a read-only sub-group (`index`, `show`, `slips`, `showSlip`, `breakdown`, `clientBreakdown`) on `role:admin,accountant`, and keep `store`, `destroy`, `markPaid`, `markSlipPaid`, `preview`, and all `export*` routes on `role:admin` only.
2. Update `PayrollPolicy::viewAny`/`view` to also allow `accountant` (alongside the existing admin/manager check — don't remove the manager allowance even though it's currently unreachable).
3. Fix `ListSlipsRequest::authorize()` to match — allow `admin` or `accountant` (this FormRequest also backs the exports, so either branch the rule by route/action or leave exports on a separate, stricter request/check; don't accidentally open exports to accountants while fixing this).
4. Add the project/employee scoping helper (see "Recommended approach" above) and apply it in the controller: when `$user->isAccountant()`, force-restrict `slipsQuery`, `clientProjectBreakdown`, `clientBreakdown`, and the `show()` total to the accountant's `scopedProjectIds()`. If an accountant has zero assigned projects, all of these should resolve to an empty/zero result, not "no filter = everything" (same defensive empty-set handling already used in `ReportingController::timeTracking` lines 57-59 for managers).
5. Add a per-row check on `showSlip` (see above) so direct slip-ID access is also scoped, not just the list.

### Frontend
6. New accountant-facing payroll page(s) — reuse the admin components (`PayrollPeriodsList.tsx`, `PayrollPeriodDetail.tsx`, `PayrollBreakdownView.tsx`) where practical, gated to read-only for accountant: hide "Generate Payroll" (`PayrollPeriodsList.tsx` line ~99), the per-period "Delete" action (line ~190), "Mark All Paid" / per-slip "Mark Paid" / all "Export…" buttons (`PayrollPeriodDetail.tsx` lines ~327-543). Follow the same inline role-gate style already used elsewhere in this codebase (e.g. `ProjectMetricsCard`'s `hideMoney`) — e.g. `const isAdmin = user?.role === 'admin'` and wrap each mutating control in `{isAdmin && (...)}`.
7. New route, e.g. `/accountant/payroll` (+ `/accountant/payroll/:periodId`), wrapped in `AccountantRouteGuard` (`src/App.tsx`, same pattern as the `/accountant/*` routes already there).
8. Add a "Payroll" nav entry to `AccountantLayout.tsx`'s `navItems` (line 55-60), gated by `flag: 'payroll'` (matching the backend's `feature:payroll` gate already used on this module).
9. The breakdown/client views should make it obvious to the accountant which employees/clients belong to which of their projects — this is the existing `breakdown` (by project) and `breakdown/clients` (by client) data, just scoped; no new aggregation shape needed.

## Out of scope
- Payroll generation, deletion, mark-paid, and exports for accountants — admin-only, unchanged.
- Fixing the pre-existing manager/Policy/route-middleware inconsistency described above — note it, don't fix it here (separate concern, not requested).

## Relevant files
- `backend/routes/api.php` (lines 356-375)
- `backend/app/Policies/PayrollPolicy.php`
- `backend/app/Http/Requests/Payroll/ListSlipsRequest.php`
- `backend/app/Http/Controllers/Api/V1/Admin/PayrollController.php`
- `backend/app/Services/PayrollService.php` (`slipsQuery`, `clientProjectBreakdown`, `clientBreakdown`)
- `backend/app/Services/ManagerScopeService.php` (pattern reference)
- `backend/app/Models/Project.php` (`accountant_id`)
- `src/pages/admin/payroll/PayrollPeriodsList.tsx`
- `src/pages/admin/payroll/PayrollPeriodDetail.tsx`
- `src/pages/admin/payroll/PayrollBreakdownView.tsx`
- `src/components/layout/AccountantLayout.tsx`
- `src/App.tsx`

## Acceptance criteria
- [x] Accountant can list payroll periods and open one, but `GET .../slips`, `.../breakdown`, `.../breakdown/clients` only return rows touching their own assigned projects.
- [x] An accountant with zero assigned projects sees empty payroll data, not the full company data.
- [x] Requesting a specific salary slip by ID that has no lines on the accountant's projects returns 403.
- [x] Period `show()` totals reflect only the accountant's scoped lines, not the company-wide sum, when viewed by an accountant.
- [x] Accountant sees no Generate/Delete/Mark Paid/Export controls anywhere in this view (FE gated on `isAdmin`; BE 403 via `role:admin` route group).
- [x] Admin's existing payroll experience is completely unchanged (admin path untouched in services/controller; `isAdmin=true` shows every control).
- [x] Feature tests covering all of the above — `AccountantPayrollScopeTest` (8 tests); full Payroll suite (38) green after the changes.

## Implementation note
- Backend: new `AccountantScopeService` (project + employee scoping). `PayrollService` slips/breakdown/clientBreakdown gained a `?array $restrictProjectIds` force-intersect (empty ⇒ matches nothing) + `scopedPeriodTotal`/`scopedSlipCount`. Controller injects the scope service, applies `restrictionFor($user)` to slips/breakdowns, scopes the `show()` total+count, and adds a per-row 403 guard on `showSlip`. `PayrollPolicy` view abilities + `ListSlips/ListBreakdownRequest::authorize` now admit accountants (exports still `role:admin` via route middleware). Route group split into `role:admin,accountant` (reads) and `role:admin` (mutations/exports/previews). `PayrollPeriodResource` now casts the sum to int (consistency with the scoped total + the TS `number` type).
- Frontend: shared `usePayrollArea` hook (role → Layout + base path + `isAdmin`); the 4 payroll pages (list/detail/slip/breakdown) reuse it — Generate/Delete/Mark-Paid/Export controls wrapped in `{isAdmin && …}`, links use the role base path. New `/accountant/payroll/*` routes (AccountantRouteGuard + `feature:payroll`) and a flag-gated "Payroll" nav entry in `AccountantLayout`.
- Out of scope (per issue): the pre-existing manager/Policy/route-middleware inconsistency is noted, not fixed. AR labels N/A (no i18n infra).

## Notes
Reported against: https://erp.rigid-consultants.com/admin/payroll (accountant needs an equivalent, project-scoped view — not raw access to this exact admin page).
