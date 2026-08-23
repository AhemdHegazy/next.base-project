# Claude Code Prompt — Finish the Manager role (nav, dashboard, tasks, timesheets)

Copy everything below the line into Claude Code, run from the repo root.

---

You are working in the **Rigid ERP** monorepo (Laravel 12 in `backend/`, React 18 + TS in `src/`). **Read `CLAUDE.md` first** and follow its conventions (thin controllers, Service/Policy/Resource layering, API envelope, pagination, i18n AR+EN+RTL, no `any`, loading/empty/error states, mobile at 375px, feature-flag gating). **Use the `frontend-design` skill** for all new UI (dashboard cards/charts, filter bars, the RACI highlight). If anything contradicts `CLAUDE.md`, stop and ask.

## Context — a lot already exists; this is consolidation + gap-filling

- Managers render inside the **role-aware `AdminLayout`** (`src/components/admin/AdminLayout.tsx`), whose nav is filtered by `user.role`. It already lets managers reach **Projects** (`/admin/projects`, server-scoped to `project_manager_id`), **Employees**, **Clients**, the **timesheet review queue** (`/admin/timesheets`), **Tasks** (`/admin/tasks`, allows `admin|manager|user`), and a **`ManagerDashboard`** at `/admin`.
- BUT the manager often lands in the **trimmed `UserLayout`** (`/me`, `/timesheets`, `/tasks`) shared with engineers. Its "My tasks" links to `/tasks`, which is guarded `allowedRoles={['user']}` → **that's why "My tasks" 404s for managers.**
- Backend scoping already done: `ProjectController::index` forces `project_manager_id = manager's employee id`; `TimesheetController` approval is manager-scoped (direct reports + engineers on managed projects via `managerScopedEmployeeIds()`); `TaskPolicy` lets a manager create/edit/delete and change status on tasks in projects they manage. `ReportingService` (`GET /reports/time-tracking`) aggregates approved hours by client/project/kind/service over a date range and is manager-scopable.

**Architectural decision (follow unless it conflicts with intentional design — if so, ask):** make the **AdminLayout role-aware shell the manager's primary workspace**. Managers should land there after login (not stranded in `UserLayout`), with a coherent manager sidebar: **Dashboard, Projects, Tasks, Timesheets** (plus the Employees/Clients they already have). Keep self-service (own profile, own timesheets) reachable, but the manager's home and task/project/timesheet work happens in the management shell.

## A. Navigation & routing fixes

1. **Fix the broken Tasks link for managers.** The manager's sidebar "Tasks" entry must point to a route that allows `manager` (use `/admin/tasks`, which already renders `TasksPage` and allows `admin|manager|user`). Label it **"Tasks"** for managers (not "My tasks"). Don't break the engineer's `/tasks` (UserLayout, `user`-only) experience.
2. **Projects in the manager sidebar.** Confirm the `AdminLayout` nav shows **Projects** for `manager` (it's allowed + server-scoped). If the manager is currently being routed through `UserLayout` (which has no Projects), fix the landing/routing so managers use the management shell where Projects already exists. Manager sees only projects where `project_manager_id` = their employee id (already enforced server-side — verify, don't loosen).
3. **Manager landing.** After login (and on visiting `/me` as a stop-gap), a manager's primary nav should expose Dashboard/Projects/Tasks/Timesheets. Ensure no dead "My tasks"/missing-Projects state remains.

## B. Manager Dashboard (`/admin` → `ManagerDashboard`)

Enrich the existing `ManagerDashboard` (in `src/pages/admin/Dashboard.tsx`) into a real dashboard with stats + charts (Recharts, matching the admin dashboard style; use `frontend-design`). All data **scoped to the manager's projects/team** (reuse existing scoped endpoints; add a small manager-analytics endpoint only if needed — avoid N+1, aggregate server-side). Show:
- **KPI cards:** # managed projects, # tasks (by status), # pending (submitted) timesheets awaiting approval, total approved hours this month for the team.
- **Charts:** tasks by status (donut), hours logged over time / by project (bar), and optionally projects over estimated hours (reuse the existing over-estimate data).
- **Action lists:** pending timesheets to review (link to review), and tasks where the manager is in RACI / needs action.
- Loading/empty/error states; mobile 375px.

## C. Tasks for the manager

Managers already can create/edit/delete + change status on tasks in their managed projects (policy enforced). Make the Tasks page (`TasksPage` / board) fully usable for managers and add the requested capabilities:

1. **Scope:** manager sees **all tasks on projects they manage** (already via `Task::scopeForUser`/policy — verify). Create/edit/delete buttons driven by the existing `can_*` capability flags.
2. **RACI "needs action" highlight.** Visually flag tasks where **the current manager is an assignee in any RACI role** with a distinct **border + subtle flash/pulse animation** on the card (and a marker in table/cards views). 
   - The frontend needs the current user's **employee id** to compare against `assignments[].employee.id`. Today `/auth/me` returns the user without the employee record — **add `employee: { id, employee_code, display_name }` (or at least `employee_id`) to the `/auth/me` payload / AuthContext user** so the UI can detect "this is mine". Do this cleanly (Resource + type), no `any`.
   - Implement the animation with a Tailwind keyframe (e.g. a pulsing ring in the primary/accent color); **respect `prefers-reduced-motion`** (no flashing for users who opt out — fall back to a static ring).
3. **Filters** — extend `TaskFilters.tsx` and the backend so managers can filter by:
   - **Project** (exists), **Client** (`client_id` — backend supports, add to UI), **Status** (exists).
   - **Assigned to me** (toggle → `assignee_employee_id` = manager's own employee id, or `raci_role`-aware "where I'm assigned").
   - **By engineer in the project** (`assignee_employee_id` dropdown populated from `useProjectMembers(projectId)` — the project members endpoint already exists; enable the dropdown once a project is selected).
   - **Due date from / to** — ⚠️ **backend gap:** `TaskService::list()` has no due-date filtering. Add `due_from`/`due_to` (decide whether they apply to `engineer_due_date`, `admin_due_date`, or both — default engineer due date, note it) and add the date-range pickers to the UI.
   - **Task status** (exists) and **search across title OR description** — ⚠️ **backend gap:** current `search` matches `title` only; extend it to `title OR description`.
   - Changing any filter resets pagination to page 1.
4. Add `due_from`/`due_to` (and the broadened search) to `TaskListParams` (TS) and the backend validation/query. No `any`.

## D. Timesheets for the manager

1. **Review & approve (mostly exists).** Managers reach the review queue at `/admin/timesheets` (manager-scoped). Ensure they can **see submitted timesheets for engineers they manage and Approve/Reject** (`useApproveTimesheet`/`useRejectTimesheet` exist). 
2. **Filters** — add server-side filters to the review list (today search is client-side, page-only): **status**, **employee**, **project** (engineers on a given managed project), and **date range (from/to)** in addition to year/month. Make search server-side across employee name/code. Filter changes reset to page 1.
3. **Statistics** — give managers timesheet analytics scoped to their team/projects:
   - Hours **by project**, hours **by client**, and hours **for a project by a specific engineer (or engineers)**, over a **date-range (from/to)** plus any other useful dimension filters.
   - **Reuse `ReportingService` / `GET /reports/time-tracking`** (it already breaks approved hours down by client/project/kind/service over a date range) — pass the manager's scoped `employee_ids`. Build a manager-facing Time-Tracking report/stats page (or a stats section on the dashboard) consuming it, with charts + a breakdown table and the from/to + dimension filters. Avoid building a parallel aggregation if the reporting endpoint already covers it.
   - Note: hours split into regular/overtime by work rules; metrics count **approved** timesheets — surface that caveat in the UI.

## Tests & Definition of Done

- Backend: tests for the new task filters (due-date range, title-OR-description search) and that they respect manager scoping; `/auth/me` returns the employee id; timesheet review list filters scoped to the manager's team; reporting endpoint returns correct manager-scoped aggregates and denies other roles appropriately.
- Frontend: "Tasks" nav works for managers (no 404); Projects visible in the manager shell; dashboard renders scoped stats/charts with loading/empty/error; RACI-assigned tasks show the animated highlight (and a static ring under `prefers-reduced-motion`); all new filters work and reset pagination; timesheet review + approve works; stats page renders. Mobile 375px; no console errors.
- AR + EN strings for all new labels; RTL correct.
- Run `composer test`, `composer lint:fix`, `composer analyze` (no new PHPStan errors above baseline), `bun run lint`, `bun run build`.

## Deliverable

Implement A→D, verify the manager journey end-to-end (login → dashboard → projects → tasks with filters + RACI highlight → review & approve timesheets → stats), and summarize: files changed, the shell/routing decision made, new endpoints/filters added, how `/auth/me` was extended, and tests added. **Ask before** changing role guards in a way that affects engineers/admins, loosening manager scoping, building a new aggregation that duplicates `ReportingService`, or any deviation from `CLAUDE.md`.
