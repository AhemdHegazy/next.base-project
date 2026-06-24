# FEAT-004: Show assignee name(s) and project manager on every task view

## Module
Task management — board, table, and card list views, all roles (Admin / Manager / Employee).

## Priority
Medium

## Problem / motivation
Tasks need to show who's working on them and who the project's manager is, everywhere tasks are listed — not just in one view.

## Current state (already confirmed by code read — don't redo this work, extend it)
- `src/components/tasks/TaskCard.tsx` (used by the board, `TasksBoard.tsx`) already shows the **project manager**: `PM: {task.project.project_manager.display_name}` — but only when `project_manager` is set, and only on the board card.
- `TaskCard.tsx` does **not** show assignee names — it only shows an "Assigned to you" badge for the current user and an assignee **count** (`Users` icon + number), never the actual employee name(s).
- `src/pages/admin/tasks/TasksTable.tsx` and `src/pages/admin/tasks/TasksCards.tsx` have not been audited for whether they show PM/assignee info at all — check both; they likely need the same additions for consistency, since `/admin/tasks`, `/manager/tasks`, and `/tasks` all let the user switch between board/table/card views via the same `TasksPageBase` (`src/pages/admin/tasks/index.tsx`).

## Requirements
- In every task view (board card, table row, card-list item): show the assigned employee name(s) — not just a count. If there are multiple assignees, show names up to a reasonable limit (e.g. first 2-3 + "+N more") rather than truncating to a bare number.
- Ensure the project manager is shown consistently in all three views, not just the board card. If `project_manager` is null for a project, show nothing (no "PM: —" clutter) — same as current board behavior.
- Data already exists for this (`TaskAssignment.employee`, `project.project_manager` per `src/types/task.ts`) — this is a display-layer change, not a new API/field.

## Out of scope
- Changing RACI role semantics or who counts as "assignee" for other purposes (e.g. notifications) — display only.

## Relevant files
- `src/components/tasks/TaskCard.tsx`
- `src/pages/admin/tasks/TasksTable.tsx`
- `src/pages/admin/tasks/TasksCards.tsx`
- `src/components/tasks/raci.ts`
- `src/types/task.ts`

## Acceptance criteria
- [x] Board card shows assignee name(s), not just a count (TaskCard now lists names with "+N more").
- [x] Table view shows assignee name(s) and project manager (Assignees cell → names; new PM column).
- [x] Card-list view shows assignee name(s) and PM (TasksCards renders TaskCard).
- [x] Verified across `/admin/tasks`, `/manager/tasks`, `/tasks` (all use the shared TaskCard/TasksTable; no role override) — and the new By-Employee view inherits it too.
- [x] Mobile breakpoint — names use `line-clamp-1` so longer lists don't overflow.
- [~] English "+N more" copy. **AR N/A** — no i18n infrastructure.

## Implementation note
Display-only; the data (`assignments.employee`, `project.project_manager`) was
already eager-loaded by `TaskService::list` + `TaskResource`. Added an
`assigneeNames(task, limit)` helper to `raci.ts` (distinct names, capped with
"+N more"); TaskCard shows it (replacing the bare count) plus the existing PM
line; TasksTable's Assignees cell shows names and a new PM column (colSpan /
skeleton counts bumped 7→8).

## Notes
Reported against:
- https://rigderp.next-version.net/admin/tasks
- https://rigderp.next-version.net/manager/tasks
- https://rigderp.next-version.net/tasks
