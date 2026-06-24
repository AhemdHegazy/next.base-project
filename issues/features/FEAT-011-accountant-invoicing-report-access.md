# FEAT-011: Accountant access to Invoice Reporting, scoped to their projects

## Module
Reporting — Invoicing Reporting (`/admin/reports/invoicing`).

## Priority
Medium

## Problem / motivation
Accountants should be able to view the Invoice Reporting page, but today it's gated to `admin`/`manager` only on both the frontend route and the backend endpoint. Per the same scoping principle used for payroll (`FEAT-010`) and projects (`FEAT-009`), an accountant's view should be narrowed to the projects assigned to them (`projects.accountant_id`), not the whole company's invoicing activity.

## Dependency note — read before implementing
`FEAT-007` splits the `/reports/invoicing` backend route into its own `role:admin` group (removing manager) and re-guards/removes the `/manager/reports/invoicing` frontend route. Process `FEAT-007` first (lower file number, runs earlier in the queue) so this issue starts from that end state: backend route already `role:admin`-only, frontend `/admin/reports/invoicing` guard still showing `allowedRoles={['admin', 'manager']}` (FEAT-007 doesn't touch that specific line — only the `/manager/...` route). This issue's job is to turn `role:admin` → `role:admin,accountant` on the backend and `['admin', 'manager']` → `['admin', 'accountant']` on the frontend guard (dropping manager, consistent with FEAT-007's intent that managers shouldn't see invoicing at all). If `FEAT-007` hasn't actually run yet when this is picked up, adapt accordingly but land on the same end state — don't reintroduce manager access while adding accountant.

## Current state (confirmed by code read)
- Backend: `backend/app/Http/Controllers/Api/V1/ReportingController.php::invoicing()` — `InvoicingReportRequest::authorize()` just returns `true` (relies entirely on route middleware for the role check, per its own doc comment). It already accepts a `project_ids` array filter that's forwarded to `ReportingService::invoicingReport()`.
- Backend scoping precedent: `ReportingController::timeTracking()` (lines 37-60) already force-intersects a manager's requested `employee_ids` against `ManagerScopeService::scopedEmployeeIds($user)`, falling back to a sentinel non-existent UUID when the intersection is empty so the query matches nothing rather than silently returning everything. Mirror this exact pattern for accountants on the invoicing endpoint, but scoped by **project** instead of employee.
- Frontend: `src/App.tsx` line 522-530, the `/admin/reports/invoicing` route is `<AdminRouteGuard allowedRoles={['admin', 'manager']}>`. There's already a direct precedent for admitting accountants into an `/admin/*`-prefixed page without a parallel `/accountant/*` route: lines 387-396, the bank-accounts and invoice-branding settings pages use `<AdminRouteGuard allowedRoles={['admin', 'accountant']}>`, and `AccountantLayout.tsx`'s nav already links accountants straight to those `/admin/settings/...` paths (lines 58-59). Follow the same approach here rather than building a parallel `/accountant/reports/invoicing` page.

## Requirements

### Backend
1. Split or extend the `/reports/invoicing` route's role middleware (`backend/routes/api.php`, the `feature:reports` group containing `Route::get('invoicing', ...)`) to `role:admin,accountant` (per the dependency note above — manager should not be in this list).
2. In `ReportingController::invoicing()`, when the caller `isAccountant()`, force-restrict the report to their own projects: derive their assigned project IDs (`Project::where('accountant_id', $user->id)->pluck('id')` — or the shared scoping helper if `FEAT-010`'s `AccountantScopeService` already exists by the time this runs, reuse it) and intersect with any client-requested `project_ids`, same empty-set-means-match-nothing handling as the manager/`employee_ids` pattern above. An accountant with no assigned projects should see an all-zero report, not the full company's numbers.
3. Likely also worth restricting `client_ids` to only the clients of the accountant's own projects (so the Clients filter dropdown/aggregation can't be used to peek at unrelated clients) — derive from the same scoped project set.

### Frontend
4. `src/App.tsx` line 525: change `allowedRoles={['admin', 'manager']}` to `allowedRoles={['admin', 'accountant']}`.
5. Add an "Invoicing Reporting" nav entry to `AccountantLayout.tsx`'s `navItems` (alongside the existing "Bank accounts"/"Invoice branding" entries, lines 58-59), pointing at `/admin/reports/invoicing`, gated by `flag: 'reports'` (matching the route's own `feature:reports` gate — don't reuse `flag: 'invoicing'`, that's a different flag gating a different module).
6. `InvoicingReportPage` itself (`src/pages/admin/reports/InvoicingReport.tsx`) needs no structural change for this issue beyond what `BUG-004` already fixes (grid layout) — the Projects/Clients filters will naturally just operate within whatever the backend already scoped down to.

## Out of scope
- Any change to manager's access — `FEAT-007` already owns removing it; don't re-add or re-litigate it here.
- The KPI grid layout — covered by `BUG-004`, not duplicated here.

## Relevant files
- `backend/routes/api.php` (the `feature:reports` group)
- `backend/app/Http/Controllers/Api/V1/ReportingController.php`
- `backend/app/Services/ReportingService.php` (`invoicingReport()`)
- `backend/app/Models/Project.php` (`accountant_id`)
- `src/App.tsx` (line 522-530)
- `src/components/layout/AccountantLayout.tsx` (lines 55-60)

## Acceptance criteria
- [x] Accountant can open `/admin/reports/invoicing` and see KPIs/exceedance tables limited to their own assigned projects (and those projects' clients).
- [x] An accountant with zero assigned projects sees an all-zero/empty report, not company-wide totals.
- [x] Manager still cannot access this report (`FEAT-007`'s restriction holds).
- [x] Admin's view is completely unaffected (sees everything, as today).
- [x] Accountant sidebar shows the new "Invoicing Reporting" entry when the `reports` flag is on.
- [x] Feature test: accountant token gets scoped results; accountant with no projects gets an empty report; manager token still gets 403.

## Implementation note
- Backend: invoicing route widened `role:admin` → `role:admin,accountant`
  (building on FEAT-007). `ReportingController::invoicing` force-intersects an
  accountant's requested `project_ids` with `AccountantScopeService::scopedProjectIds`
  (sentinel UUID when empty), and narrows a requested `client_ids` to clients of
  their projects. **Also fixed a latent leak** in `ReportingService::invoicingKpis`:
  an empty filtered project set was treated as "no filter = all projects" for the
  WIP project/client counts — so a zero-match filter (a no-project accountant)
  would have shown company-wide WIP counts. Now empty ⇒ 0, consistent with
  `projects_value`.
- Frontend: `/admin/reports/invoicing` guard `['admin','manager']` →
  `['admin','accountant']`; new flag-gated "Invoicing Reporting" entry in
  `AccountantLayout` pointing at the same `/admin/...` path.
- Tests: accountant sees only their assigned projects; zero-project accountant
  gets an all-zero report; manager 403 (from FEAT-007). AR labels N/A (no i18n).

## Notes
Reported against: https://erp.rigid-consultants.com/admin/reports/invoicing
