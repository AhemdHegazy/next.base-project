# FEAT-006: "By Employee" view for tasks, with filters

## Module
Task management

## Priority
High

## Problem / motivation
Today tasks can be viewed as a board, table, or card list (`src/pages/admin/tasks/TasksBoard.tsx`, `TasksTable.tsx`, `TasksCards.tsx`, switched via `TasksPageBase` in `src/pages/admin/tasks/index.tsx`). Add a fourth view: one column per employee, each column containing that employee's tasks — so an admin can scan workload across the team at a glance.

## Requirements
- Add a new view mode ("By Employee") alongside Board / Table / Cards in the existing view switcher on `/admin/tasks` (and `/manager/tasks`, scoped to that manager's projects per existing manager scoping rules — see `ManagerScopeService.php`).
- Layout: one column per employee; each column lists that employee's tasks (title, project, status, due date — consistent with what FEAT-004 ends up showing elsewhere). An employee with zero matching tasks can either be hidden or shown empty — use judgment, but prefer hiding empty columns so the view stays scannable when filters are narrow.
- Filters (apply across the whole "By Employee" view, not per-column):
  - Engineer/employee (multi-select likely, reuse `src/components/ui/multi-select.tsx` if it fits)
  - Project
  - Client
  - Date range (`date_from` / `date_to` — against due date)
  - Text search (matches task title or description)
  - Status
- Reuse the existing tasks list endpoint and extend its query params rather than building a new endpoint — check `backend/app/Http/Requests/Task/ListTasksRequest.php` first for which filters already exist (project/status/date filtering likely already there per `TASK_FILTERS_PROMPT.md`) and only add what's missing (client filter, free-text search, employee multi-select if not already supported).
- This view will be loading many tasks across many employees at once — paginate sensibly per employee column, or paginate the overall result set and group client-side if the typical task count is small enough; pick whichever keeps the page responsive, and note the choice with a code comment per the pagination exception rules in `CLAUDE.md`.
- Loading / empty / error states required, consistent with the other three views.

## Out of scope
- Drag-and-drop between employee columns (that's not a status change, so don't wire it into the same DnD context as the board).

## Relevant files
- `src/pages/admin/tasks/index.tsx`
- `src/pages/admin/tasks/TasksBoard.tsx`, `TasksTable.tsx`, `TasksCards.tsx` (pattern to follow for the new view component)
- `backend/app/Http/Requests/Task/ListTasksRequest.php`
- `backend/app/Services/TaskService.php`, `ManagerScopeService.php`
- `src/hooks/useTasks.ts`
- `src/services/tasksGateway.ts`
- `src/components/tasks/TaskFilters.tsx`
- `src/components/ui/multi-select.tsx`

## Acceptance criteria
- [x] New "By Employee" view available in the existing view switcher on `/admin/tasks` and `/manager/tasks` (shared `TasksPageBase`).
- [x] All six filters (employee, project, client, date from/to, text search, status) work and combine correctly (AND semantics) — every one was already supported by `ListTasksRequest` + `TaskService::list`; no backend change needed.
- [x] Manager view respects existing project-scoping rules — `Task::scopeForUser` (`forUser`) already scopes the list, so the grouped view inherits it.
- [x] Loading/empty/error states present; pagination approach documented with a code comment (fetches the full filtered set via `useAllTasksList` and groups client-side, like the Board).
- [x] Mobile breakpoint — horizontal-scroll columns with a fixed min-width degrade to a swipeable single-column-at-a-time view at 375px.
- [~] RTL: the `flex` column row honours `dir`. **AR labels N/A** — no i18n infrastructure in the frontend (hardcoded-English convention, as documented in `TaskFilters`); flagged in the final summary.

## Implementation note
Frontend-only. The backend already supported every required filter
(`project_ids`, `client_ids`, `assignee_employee_ids`, `status_id`, `search`,
`due_from`/`due_to`) and manager scoping (`Task::scopeForUser`), so nothing was
added there. New `TasksByEmployee` view groups the filtered task set by
assignee (a person with multiple RACI roles on one task is counted once; tasks
with no assignee collapse into a trailing "Unassigned" column; employees with
zero matching tasks are hidden). Wired into the existing view switcher in
`tasks/index.tsx` alongside Table / Cards / Board. Reuses the shared
`TaskCard` and page-level `TaskFilters`.

## Notes
Reported against: https://rigderp.next-version.net/admin/tasks
