# FEAT-009: Real accountant projects list + finance-only project detail view

## Module
Accountant — projects (`/accountant/projects`, `/accountant/projects/:id`).

## Priority
High — core navigation entry is currently broken.

## Problem / motivation
The accountant sidebar has a "My projects" entry (`AccountantLayout.tsx` line 57, `path: '/accountant/projects'`) that's supposed to list the projects assigned to that accountant. It doesn't — confirmed via `src/App.tsx` lines 806-813: both `/accountant` and `/accountant/projects` route to the exact same `<AccountantDashboard />` component. There is no actual projects list page. Separately, the project detail page (`AccountantProjectDetail.tsx`, the component `/accountant/projects/:id` *does* correctly route to) shows the wrong set of tabs/cards for an accountant — it should mirror the admin detail page's money-focused view, not its hours/files view.

## Backend — already done, no changes needed
Confirmed by reading the code (don't re-verify, build on this):
- `GET /api/v1/projects` (`ProjectController::index`, lines 61-83) already force-narrows the list to `accountant_id = $user->id` when the caller is an accountant — no extra backend filter param needed, just call the existing endpoint as that user.
- `ProjectPolicy::view()` (lines 44-46) already grants an accountant `view` on a project when `$project->accountant_id === $user->id`.
- `GET /api/v1/projects/{project}/metrics` (`ProjectMetricsController`) already authorizes via `view` (above) and only nulls money fields for `role=user` (engineers) — `ProjectMetricsService.php` line 154, `$actor->isUser()` — so an accountant already receives full cost/price data from this endpoint today, it's just not rendered anywhere yet.

This is almost entirely a **frontend** task.

## Requirements

### 1. Build a real accountant projects list page
- New page, e.g. `src/pages/accountant/projects/AccountantProjectsList.tsx`, modeled on `src/pages/admin/projects/ProjectsList.tsx` but read-only (no create/edit/delete actions — accountants don't have project-mutation rights per `ProjectPolicy`).
- Use the existing `useProjectsList(params)` hook (`src/hooks/useProjects.ts` line 36) with no extra filter params — the backend already scopes to the caller's `accountant_id`. Must paginate via the shared `DataTablePagination` component per `CLAUDE.md`'s mandatory-pagination rule.
- Each row links to `/accountant/projects/:id`.
- Wire the real route: in `src/App.tsx`, change the `/accountant/projects` route (lines 807-812) to render the new `AccountantProjectsList` instead of `<AccountantDashboard />`. Leave `/accountant` (the dashboard) and `/accountant/projects/:id` (already correct) untouched.

### 2. Project detail page — money-visible, hours/files hidden
`src/pages/accountant/projects/AccountantProjectDetail.tsx` currently has tabs `Overview | Files | Payments | Hours | (Invoices if invoicingEnabled)` and already renders `FinanceSummaryCard` (line 106). Per the request:
- **Add** the `ProjectMetricsCard` (`src/pages/admin/projects/ProjectMetricsCard.tsx`) right after `FinanceSummaryCard` — same placement admin uses (`src/pages/admin/projects/ProjectDetail.tsx` lines 255-259).
- `ProjectMetricsCard` currently has a `hideMoney = user?.role === 'user' || user?.role === 'manager'` gate (hides Actual cost / Expected price) but its "Hours worked" card has **no** gating — it always renders. Accountant needs the *inverse*: show Actual cost + Expected price, hide Hours worked. Add a new `hideHours` condition (e.g. `user?.role === 'accountant'`) and wrap the Hours-worked card's JSX in `{!hideHours && (...)}`. Don't change `hideMoney`'s existing behavior for `user`/`manager`.
- **Remove** the "Files" tab (`TabsTrigger`/`TabsContent`) and the "Hours" tab entirely from `AccountantProjectDetail.tsx`.
- "Hide Tasks tab" — not applicable, there's no Tasks tab on this page today (admin's detail page has one; this one never did). No action needed, just don't add one as part of this work.
- Keep "Payments" and the conditional "Invoices" tab as-is — these are exactly the money/payment/invoice views the request asks to keep visible.
- Adjust the `TabsList` grid-column count to match the new (smaller) tab count.

## Out of scope
- Any change to admin's own projects list/detail pages.
- Project mutation (create/edit/status-change) for accountants — policy already forbids it; don't add UI for it.

## Relevant files
- `src/App.tsx` (lines ~806-820)
- `src/components/layout/AccountantLayout.tsx` (nav already points here — line 57 — no change needed)
- `src/pages/admin/projects/ProjectsList.tsx` (pattern to follow)
- `src/pages/accountant/projects/AccountantProjectDetail.tsx`
- `src/pages/admin/projects/ProjectMetricsCard.tsx`
- `src/hooks/useProjects.ts`
- `src/pages/accountant/ProjectDetail.tsx` — **dead file, not routed anywhere** (confirmed via import grep); do not build on it, and consider deleting it in this same change since it's unused legacy cruft adjacent to the area being touched (flag if removing feels out of scope, but it's a one-line `rm` with zero references).

## Acceptance criteria
- [x] `/accountant/projects` shows a real, paginated list of only the projects where `accountant_id` matches the logged-in accountant (new `AccountantProjectsList`, `useProjectsList`, `DataTablePagination`; backend already scopes).
- [x] Clicking a project opens `/accountant/projects/:id` with Overview, Payments, and (if enabled) Invoices tabs only — Files and Hours tabs removed; no Tasks tab ever existed.
- [x] Detail page shows `FinanceSummaryCard` and `ProjectMetricsCard`'s Actual cost / Expected price cards; the Hours-worked card is hidden (new `hideHours` for `role === 'accountant'`).
- [x] Admin's view of the same `ProjectMetricsCard` is unchanged — admin has `hideMoney=false` & `hideHours=false`, so all three cards still show.
- [x] Loading/empty/error states on the new list page; mobile breakpoint (md:table + mobile card list).
- [~] **AR strings N/A** — no i18n infrastructure (hardcoded-English convention); flagged in the final summary.
- [x] Feature test: not previously covered for accountants (only manager/engineer/admin in `ProjectManagerScopingTest`), so added `test_accountant_only_sees_projects_assigned_to_them`. Also fixed that file's pre-existing 503 failures by seeding `FeatureFlagSeeder` (it was missing the seed every sibling test file has).

## Implementation note
Frontend + one backend test. Backend project scoping was already in place
(`ProjectController::index` force-sets `accountant_id`). Deleted the dead,
unrouted `src/pages/accountant/ProjectDetail.tsx`. Re-pointed `/accountant/projects`
in `App.tsx` from the dashboard to the new list. `ProjectMetricsCard` gained an
inverse-of-`hideMoney` gate (`hideHours` for accountants) so it shows money
cards but hides Hours.

## Notes
Reported against:
- https://erp.rigid-consultants.com/accountant/projects
- Reference (admin equivalent): https://erp.rigid-consultants.com/admin/projects, https://erp.rigid-consultants.com/admin/projects/43740b13-f28a-4366-9ee9-2c90c6f57bce
