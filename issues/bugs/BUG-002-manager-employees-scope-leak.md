# BUG-002: Manager employees view exposes data and actions beyond role scope

## Module
Employee management — manager role.

## Severity
High — manager can currently see every employee company-wide (not just their team), and the UI offers admin-only actions that will 403 if clicked.

## Current behavior (confirmed by code read)
Three separate gaps, all on `/manager/employees` and `/manager/employees/:id`:

1. **List is unscoped.** `backend/app/Http/Controllers/Api/V1/EmployeeController.php::index()` only calls `$this->authorize('viewAny', Employee::class)` (an all-or-nothing gate — admin or manager can call the endpoint at all) and then `EmployeeService::list()`, which applies zero actor-based scoping (see its body — search/department/status/employment_type/role filters only, no manager restriction). Result: a manager's employee list shows **every employee in the company**, not just their team.
2. **Detail view uses the wrong scoping dimension.** `backend/app/Policies/EmployeePolicy.php::view()` does restrict managers, but via the **reporting tree** (`manager_id` chain / direct reports) — not via **project management**, which is how every other manager-scoped feature works (`backend/app/Services/ManagerScopeService::scopedEmployeeIds()`, already used by `TimesheetController` and `ReportingController`, scopes by "employee's own row, their direct reports, plus engineers on projects this manager manages via `project_manager_id` / the `project_employee` pivot"). The two surfaces disagree on what "the manager's team" means.
3. **Actions menu shows admin-only actions to managers.** `src/pages/admin/employees/EmployeesList.tsx` renders a "..." dropdown (View profile / Edit / Create Login / Mark inactive / Archive) with no role gating. Backend-side, `EmployeePolicy::update()`, `delete()`, `toggleStatus()`, and `createAccount()` are already **admin-only** — so a manager clicking Edit/Archive/etc. gets a 403, but the UI shouldn't offer them in the first place.

Also reported: once the employee **Salary** tab is built (see FEAT-003, currently a disabled placeholder), it must be admin-only — managers should not see it.

## Expected behavior
- `/manager/employees` list only shows employees the manager actually manages — defined the same way the rest of the app already defines "the manager's team": `ManagerScopeService::scopedEmployeeIds()`.
- `/manager/employees/:id` detail view uses that same scope for authorization, consistently with the list (a manager shouldn't be able to deep-link to an employee outside their scope just because the reporting-tree check happened to allow it, or be blocked from someone the list shows).
- The Salary tab (FEAT-003) is never rendered for manager (or engineer) — admin only.
- The "..." actions dropdown is hidden entirely for the manager role on `/manager/employees` (manager is view-only here) — or, if a "View profile" link is still wanted, keep only that and drop Edit / Create Login / Mark inactive / Archive.

## Relevant files
- `backend/app/Http/Controllers/Api/V1/EmployeeController.php` (`index`, `show`)
- `backend/app/Services/EmployeeService.php` (`list()` — needs actor-aware scoping)
- `backend/app/Policies/EmployeePolicy.php` (`view()` — currently reporting-tree based; align with `ManagerScopeService`)
- `backend/app/Services/ManagerScopeService.php` (`scopedEmployeeIds()` — reuse, don't reimplement)
- `src/pages/admin/employees/EmployeesList.tsx` (actions dropdown, mounted for both `/admin/employees` and `/manager/employees` — gate by role, don't break the admin view)
- `src/pages/admin/employees/EmployeeDetail.tsx` (Salary tab gating)

## Acceptance criteria
- [x] `EmployeeService::list()` accepts the acting user and, for managers, filters to `ManagerScopeService::scopedEmployeeIds($user)`. Admin sees everyone, unchanged.
- [x] `EmployeePolicy::view()` for managers uses the same scope as the list (replace or merge the reporting-tree check so the two can't drift again).
- [x] Manager's `/manager/employees` actions column ("...") is hidden, or reduced to view-only — admin's `/admin/employees` is unaffected.
- [x] Salary tab never renders for manager/engineer roles, regardless of FEAT-003's implementation state.
- [x] Feature tests: manager sees only scoped employees on `index`; manager gets 403/404 on `show` for an out-of-scope employee; admin behavior unchanged in both.
- [x] Mobile breakpoint checked for the now-narrower manager employees table (one less column).

## Implementation note
- Backend: `EmployeeService::list()` now injects `ManagerScopeService` and force-narrows the query to `scopedEmployeeIds($actor)` for managers (admins unrestricted; empty scope ⇒ no rows). `EmployeePolicy::view()` replaced its reporting-tree walk with the same `scopedEmployeeIds()` check so list and detail can't drift; the now-dead `isInReportingTree` helper was removed. `EmployeeController::index` passes `$request->user()`.
- Frontend: both `EmployeesList` and `EmployeeDetail` are shared admin/manager pages; gated the mutating affordances (Add employee, per-row actions column + header Edit/Archive/Create-login/Toggle dropdown) and the Salary tab on `user?.role === 'admin'`. The mobile cards view never rendered row actions, so it's unchanged at 375px; the desktop table simply drops its actions column for managers.
- Tests: new `tests/Feature/Employee/EmployeeScopeTest.php` (5 tests) covers manager-scoped index, manager 403 on out-of-scope detail, and unchanged admin access.

## Notes
Reported against:
- https://erp.rigid-consultants.com/manager/employees
- https://erp.rigid-consultants.com/manager/employees/369514a1-38f9-4c79-a439-c451be1a899c

Cross-reference: FEAT-003 (employee Salary tab) — that work must respect the restriction described here from day one.
