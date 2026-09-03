# Claude Code Prompt — Task filters for Admin & Engineer

Copy everything below the line into Claude Code, run from the repo root.

---

You are working in the **Rigid ERP** monorepo (Laravel 12 in `backend/`, React 18 + TS in `src/`). **Read `CLAUDE.md` first** and follow its conventions (thin controllers/Service layering, API envelope, pagination, i18n AR+EN+RTL, no `any`, loading/empty/error states, mobile 375px, feature-flag gating). **Use the `frontend-design` skill** for the filter bar UI. If anything contradicts `CLAUDE.md`, stop and ask.

## Goal

Add a richer, **role-aware** filter set to the Tasks page (`TasksPage` in `src/pages/admin/tasks/index.tsx`, filter bar `src/components/tasks/TaskFilters.tsx`) — shared by admin, manager and engineer.

- **Admin (and manager):** Project, Client, **Assigned to me**, **By engineer in the selected project**, Due date **from** / Due date **to**, Task status, and search across **title or description**.
- **Engineer (`user`):** Due date **from** / **to**, Task status, search across **title or description**, Project, Client. (Engineers do NOT get the "assigned to me" / "by engineer" assignee filters.)

The tasks list is already role-scoped server-side (`Task::scopeForUser` / `TaskPolicy`), so filters only narrow within what each role may already see — do not change scoping.

## What already exists (reuse, don't rebuild)

Backend `TaskService::list()` already supports these filter params: `project_id`, `client_id`, `status_id`, `assignee_employee_id`, `raci_role`, `reporter_user_id`, and `search` (**title only**). `TaskListParams` (`src/types/task.ts`) already declares most of these. The project status list (`useTaskStatuses`), projects list (`useProjectsList`), and **project members** (`useProjectMembers(projectId)` → `GET /projects/{id}/members`) hooks all exist.

## Backend gaps to fill (`backend/app/Services/TaskService.php` + the index FormRequest)

1. **Due-date range:** add `due_from` and `due_to` filters. Decide which column they apply to — default **`engineer_due_date`**; if useful, support a `due_field` param to switch to `admin_due_date`. Apply as `>= due_from` / `<= due_to`, each independently optional. Document the choice in a comment.
2. **Search across title OR description:** broaden the existing `search` from title-only to `WHERE (title LIKE ? OR description LIKE ?)`.
3. Validate the new params in the tasks index FormRequest (dates must be valid dates; `due_from <= due_to` when both present). Keep everything optional.
4. Ensure these compose correctly with the existing role scope and the other filters (no leakage past `scopeForUser`).

## Frontend (`TaskFilters.tsx` + types)

1. Extend `TaskListParams` with `due_from?: string`, `due_to?: string` (and `due_field?` if you add it). No `any`.
2. Build a **role-aware filter bar**. Read the current role from `useAuth()`:
   - **Always shown (all roles):** Search (title/description), Task status (`useTaskStatuses`), Project (`useProjectsList`, already role-scoped), Client (`client_id`), Due date from, Due date to.
   - **Admin/manager only:** **Assigned to me** toggle (sets `assignee_employee_id` to the current user's employee id — see note) and **By engineer** dropdown populated from `useProjectMembers(selectedProjectId)`, enabled only once a Project is selected.
   - For "Assigned to me", the frontend needs the current user's **employee id**. If `useAuth().user` doesn't expose it, add `employee_id` (or `employee:{id}`) to the `/auth/me` payload + AuthContext type cleanly, no `any`. (If it's already there, just use it.)
3. **Behavior:** changing any filter resets pagination to page 1. Provide a "Clear filters" action. Due-date pickers use the app's existing date input/popover; "to" must not be before "from" (mirror the backend rule with inline validation). When the selected Project changes, reset the "By engineer" value.
4. Keep the bar responsive at 375px (collapse into a sheet/stack on mobile if needed) and run all labels through `t(...)` with AR + EN entries; RTL correct.
5. The same `TaskFilters` should render the reduced set for engineers and the full set for admin/manager — drive visibility off role, not duplicated components.

## Tests & Definition of Done

- Backend: tests that `due_from`/`due_to` filter correctly (boundary inclusive), that search matches title OR description, that `due_from > due_to` is rejected, and that all new filters still respect `scopeForUser` for each role (engineer can't widen beyond their tasks).
- Frontend: admin/manager see the full filter set incl. assignee/engineer; engineer sees only the reduced set; every filter narrows results and resets to page 1; clear-filters works; mobile 375px; no console errors.
- AR + EN labels added; RTL verified.
- Run `composer test`, `composer lint:fix`, `composer analyze` (no new PHPStan errors above baseline), `bun run lint`, `bun run build`.

## Deliverable

Implement the backend filters + the role-aware filter bar, verify for admin and engineer, and summarize: files changed, the `due_field` decision, how `/auth/me` was extended (if needed), and the tests added. **Ask before** changing task scoping, adding a filter that bypasses `scopeForUser`, or any deviation from `CLAUDE.md`.
