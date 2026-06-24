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
- [ ] New "By Employee" view available in the existing view switcher on `/admin/tasks` and `/manager/tasks`.
- [ ] All six filters (employee, project, client, date from/to, text search, status) work and combine correctly (AND semantics).
- [ ] Manager view respects existing project-scoping rules — a manager only sees employees/tasks on projects they manage.
- [ ] Loading/empty/error states present; pagination approach documented with a code comment.
- [ ] Mobile breakpoint checked — multi-column layouts are the riskiest part of this at 375px, confirm it degrades to something usable (e.g. stacked/scrollable).
- [ ] AR + EN labels, RTL sane (columns should flip order in RTL).

## Notes
Reported against: https://rigderp.next-version.net/admin/tasks
