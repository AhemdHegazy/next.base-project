# Claude Code Prompt — Alert when a project exceeds its estimated hours

Copy everything below the line into Claude Code, run from the repo root.

---

You are working in the **Rigid ERP** monorepo (Laravel 12 backend in `backend/`, React 18 + TS frontend in `src/`). **Read `CLAUDE.md` first** and follow every convention (API envelope, thin controllers, Service/Policy/Resource/FormRequest layering, pagination, i18n AR+EN+RTL, feature-flag gating, Definition of Done). If anything here contradicts `CLAUDE.md` or `specs/`, stop and ask before improvising.

## Goal

When the **total logged hours for a project, summed across ALL employees**, exceeds the project's **estimated hours**, the system must:
1. **Alert the employee** entering time (inline warning + toast on the timesheet grid when their save pushes the project over).
2. **Alert the project manager** (notification).
3. **Highlight the project row with a red background** wherever projects are listed — for all employees (the timesheet project rows) and in the admin/manager projects table.
4. **Show a dashboard section** for admin and manager titled **"Projects Exceed Estimated Hours"** listing the over-budget projects.

## Decisions already made (defaults — change only if asked)

- **Threshold estimate:** compare against `projects.estimated_hours_admin`; if it is `null`, fall back to `estimated_hours_manager`. If **both** are null, the project has no budget → never flagged.
- **Hours basis for the alert:** sum `timesheet_entries.hours + timesheet_entries.overtime_hours` across **all employees** for the project, from **all non-rejected timesheets** (`draft` + `submitted` + `approved`) so the warning fires live while hours are being entered. **Do not change** the existing approved-only rollup used for financial metrics — add a separate computation.
- **Notifications:** on the **first** crossing (transition from at/under → over), notify the **employee** who pushed it over and the **project manager**, **once per breach** (not on every save). Admins see it on the dashboard. Re-notify only if the project drops back under and crosses again.

If you believe a different choice is clearly better, stop and ask before coding.

## Ground truth (don't break these)

- `Project` has `estimated_hours_admin` and `estimated_hours_manager` (both `decimal(8,2)`, nullable). No single "estimated_hours" column.
- Existing rollup: `app/Services/ProjectMetricsService.php` sums `te.hours + te.overtime_hours` grouped by employee but **filtered to `TimesheetStatus::Approved` only** — that's for cost/utilisation metrics. Reuse the join pattern but add an **all-non-rejected** variant for the breach check.
- Project metrics endpoint exists: `GET /api/v1/projects/{project}/metrics` (`ProjectController`).
- Timesheet save: bulk wipe-and-replace `POST /api/v1/timesheets/{timesheet}/entries/bulk` (`TimesheetService`). The grid auto-saves on a 2s debounce. Employee project rows come from `GET /api/v1/timesheets/my-projects`.
- Notifications: database-channel Laravel notifications already work (`app/Notifications/TaskAssignedNotification.php` is the pattern; `$user->notify(...)`). Endpoints exist: `GET /notifications`, `POST /notifications/{id}/read`, `POST /notifications/read-all`, surfaced in a bell dropdown.
- Dashboard: admin analytics via `GET /api/v1/admin/analytics/overview` (`Admin\AnalyticsController`), frontend `src/pages/admin/Dashboard.tsx`; managers get a separate dashboard (role check in that file).
- Projects table: `src/pages/admin/projects/ProjectsList.tsx` — rows are plain `<TableRow className="h-10 cursor-pointer">` with no conditional styling today.
- Flags: `time_tracking`, `projects`. This feature needs **both** `time_tracking` and `projects`.

## Backend work

1. **Breach computation (`ProjectMetricsService` or a small dedicated `ProjectHoursBudgetService`):**
   - `totalLoggedHours(Project): float` — `SUM(hours + overtime_hours)` across all employees, timesheets where `status != rejected`.
   - `estimateFor(Project): ?float` — `estimated_hours_admin ?? estimated_hours_manager`.
   - `isOverEstimate(Project): bool` and `overBy(Project): float` (logged − estimate, ≥0). Null estimate ⇒ not over.
   - Provide a **batch** version that computes these for a set of projects in **one query** (group by `project_id`) — the list table and dashboard must not do N+1.

2. **Expose on project responses:** add `estimated_hours` (the resolved threshold), `actual_hours_all` (all-non-rejected total), `is_over_estimate`, `over_by` to `ProjectResource` (or a light list-row resource) so the list table can render red without extra calls. Keep the existing approved-only metrics untouched.

3. **Dashboard data — "Projects Exceed Estimated Hours":**
   - Add to the admin analytics overview (and the manager dashboard source) a `projectsOverEstimate` array: each item `{ id, code, name, estimated_hours, actual_hours, over_by, manager }`, ordered by `over_by` desc. **Admin** sees all projects; **manager** sees only projects they manage (`project_manager_id == own employee id`). Authorize accordingly — don't leak other managers' projects.
   - If the manager dashboard has no analytics endpoint yet, add a scoped one (e.g. `GET /api/v1/dashboard/projects-over-estimate`) gated by `feature:projects` and authorized per role.

4. **Live employee alert on save:** in the timesheet bulk-save flow, after persisting, recompute breach for each project the employee touched and return a `warnings` block in the save response, e.g. `warnings: [{ project_id, code, name, estimated_hours, actual_hours, over_by }]`. This drives the inline grid alert. (Don't fail the save — over-budget is a warning, not an error, unless `specs/` says otherwise — confirm.)

5. **Notifications (once per breach):** create `ProjectHoursExceededNotification` (database channel, payload: project id/code/name, estimated_hours, actual_hours, over_by). Dispatch on the **transition** under→over only. Implement idempotency: track breach state so repeated saves don't re-notify — e.g. a nullable `hours_breached_at` timestamp on `projects` (set when crossing over, cleared when it drops back under) checked inside the save transaction. Recipients: the saving employee's user + the project manager's user. Reversible migration for the new column.

6. **Feature gating & cross-module rules:** all new endpoints behind the appropriate flags. If `projects` is disabled, the timesheet grid must still work with no budget warnings. Follow `CLAUDE.md` cross-module behaviour.

## Frontend work

1. **Timesheet grid (employee-facing red highlight + alert):** in `TimesheetGrid.tsx`, tint a **project row red** when that project is over estimate (use the breach flags from `my-projects` or the save response — extend `getMyAssignedProjects` to include `is_over_estimate`/`over_by`). When a save returns `warnings`, show a **toast** and an **inline banner** naming the project and how many hours over. Mobile-friendly at 375px.

2. **Projects list table:** in `ProjectsList.tsx`, apply a red row background when `is_over_estimate` (e.g. `cn('h-10 cursor-pointer', project.is_over_estimate && 'bg-red-50 dark:bg-red-950/40')`), with a small "Over by Xh" badge and a tooltip. Don't break row click-through.

3. **Dashboard section (admin + manager):** add a card/section titled **"Projects Exceed Estimated Hours"** (i18n key, both languages) listing the over-budget projects with estimated vs actual and over-by, each linking to the project detail. Render for both admin and manager dashboards (manager sees only their managed projects). Loading/empty ("No projects over budget") / error states required. Use a typed hook + gateway; no `any`.

4. **Types/gateway/hooks:** extend `src/types/project.ts` and the timesheet types with the new fields; add gateway methods + hooks for the dashboard over-estimate list. Lists paginate via `DataTablePagination` if they can grow.

5. **i18n:** all strings via `t(...)`, AR + EN in `src/i18n/{ar,en}.json` (include the title "Projects Exceed Estimated Hours" / "مشاريع تجاوزت الساعات المقدّرة"), verify RTL at 375px.

## Tests & Definition of Done

- Backend feature tests: total-logged-hours across multiple employees is correct; breach true only when total > resolved estimate; null-estimate projects never flagged; admin↔manager fallback works; dashboard list scoped correctly per role (manager sees only own projects, denied others); save response includes `warnings` when over; notification dispatched exactly **once** on under→over transition and not re-sent on subsequent saves, re-sent after dropping under and crossing again; `feature:projects` off ⇒ no warnings and grid still saves.
- Migration (`hours_breached_at`) runs forward and backward cleanly.
- Frontend: red styling renders for over-budget rows in both the grid and the projects table; dashboard section shows correct data with loading/empty/error; mobile at 375px; no console errors.
- Run `composer test`, `composer lint:fix`, `composer analyze` (no new PHPStan errors above baseline), `bun run lint`, `bun run build`. Fix anything you introduce.

## Deliverable

Implement end-to-end (backend → tests → frontend → tests → lint/build). Then summarize: files changed, the breach computation and which estimate/hours basis was used, how once-per-breach notifications are de-duplicated, the new/extended endpoints, and the tests added. **Ask before** making the save *fail* on breach (vs warn), choosing a non-reversible migration, changing the approved-only financial metrics, or any deviation from `CLAUDE.md`.
