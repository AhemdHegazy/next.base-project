# Claude Code Prompt — Link Timesheet Hours to Tasks (per-task time allocations)

Copy everything below the line into Claude Code, run from the repo root.

---

You are working in the **Rigid ERP** monorepo (Laravel 12 backend in `backend/`, React 18 + TS frontend in `src/`). **Read `CLAUDE.md` first** and follow every convention (API envelope, thin controllers, Service/Policy/Resource/FormRequest layering, pagination, i18n AR+EN+RTL, feature-flag gating, Definition of Done). If anything here contradicts `CLAUDE.md` or `specs/`, stop and ask before improvising.

**Use the `frontend-design` skill** for all UI work in this task (the task picker, the allocation popover, the Kanban-style ticket, and the task-detail hours panel). Invoke it before building components.

## Goal

When an engineer enters hours into a project day-cell on the weekly timesheet, let them **split that cell's hours across one or more tasks** belonging to that project (from the Task Management module). Each allocation is a persisted record, so a task accumulates hours across many days/entries. Surface each task's **total logged hours** in Task Detail for admin, manager, and engineer. Allow filtering timesheet hours by task for a given project.

Concretely:
- A project day-cell can be allocated to **multiple tasks**, each with its own hours; **the cell total = the sum of the task allocations** (this is the value shown in the grid).
- The **same task** can receive time on **multiple days** (multiple allocation records).
- Picker has **search** and inline **Task Detail**; the **selected task renders as a Kanban-style ticket** (status color, title, code, RACI badge, due date).

## How the timesheet works today (ground truth — don't break it)

- Tables: `timesheets` (weekly) → `timesheet_entries` (one row per `project_id` **or** `non_billable_category`, per `work_date`). Entry columns: `hours` DECIMAL(4,2), `overtime_hours` DECIMAL(4,2), `is_billable`, `non_billable_category`, `notes`. The frontend shows a single cell total = `hours + overtime_hours`; the backend re-splits regular/OT on save via `TimesheetService::splitHours()`.
- Save path: **bulk wipe-and-replace** — `POST /api/v1/timesheets/{timesheet}/entries/bulk` (`BulkSaveEntriesRequest` → `TimesheetService`) deletes all entries and re-inserts the full row set sent by the grid. There is **no per-cell endpoint**. The grid auto-saves on a 2s debounce.
- Frontend: `src/pages/timesheets/TimesheetGrid.tsx` (cells keyed `${rowKey}__${date}`, notes in a `<Popover>`), `src/services/timesheetsGateway.ts` (`bulkSaveEntries`, `getMyAssignedProjects`), `src/hooks/useTimesheets.ts`, `src/types/timesheet.ts` (`TimesheetEntry`, `BulkSaveRow`). Row projects come from `GET /api/v1/timesheets/my-projects` (active projects assigned to the current employee).
- Tasks: `GET /api/v1/projects/{project}/tasks` already returns project tasks scoped to the current user's RACI visibility. `Task` has `project`, `assignments`, `status`. There is **no** `task_id` on timesheet tables and **no** logged-hours field on `Task` yet.
- Editing is only allowed while the timesheet is `draft` (preserve that rule for allocations).
- Flags: timesheet module = `time_tracking`; tasks module = `tasks`.

**Critical interaction:** because the bulk save wipes and re-inserts entries, task allocations must be sent **inside the same bulk payload** (nested under each row) and recreated in the same transaction — never as a separate, easily-orphaned call. Re-fetch must rehydrate allocations into the grid.

## Data model (backend)

Add a junction table **`timesheet_entry_task_allocations`** (don't put `task_id` directly on `timesheet_entries`, since one cell can map to many tasks):

- `id` uuid, `timesheet_entry_id` uuid FK → `timesheet_entries` (cascade delete), `task_id` uuid FK → `tasks` (restrict/null on delete — decide and note), `hours` DECIMAL(4,2), optional `notes` text, timestamps.
- Indexes on `timesheet_entry_id` and `task_id`. Unique `(timesheet_entry_id, task_id)` so a task appears once per cell (its hours is that cell's allocation to that task).
- Migration reversible.

Models/relations:
- New `TimesheetEntryTaskAllocation` model (HasUuids), belongsTo entry + task.
- `TimesheetEntry::taskAllocations(): HasMany`.
- `Task::timeAllocations(): HasMany` (through the junction) and a computed/aggregated **`logged_hours`** (sum of allocation hours) — expose via the resource, don't store a denormalized column unless there's a measured need (note the choice).

## Backend behaviour

1. **Bulk save** — extend `BulkSaveEntriesRequest` so each row may carry `task_allocations: [{ task_id, hours, notes? }]`. Validation:
   - Every `task_id` must belong to the row's `project_id` (reject task↔project mismatch) and be visible to the acting user (RACI/role scope, reuse the same scoping as `GET /projects/{project}/tasks`).
   - Allocation `hours` ≥ 0; **sum of a row's allocations must equal the row's `hours`** (the cell total). If you prefer to allow partial/unallocated hours, make the rule `sum ≤ hours` and document it — but default to **strict equality** since the UI derives the cell total from the allocations.
   - Non-billable rows (no `project_id`) may **not** carry task allocations.
   - Keep the existing 24h/day cap and week-range checks.
2. **`TimesheetService`** — within the existing wipe-and-replace transaction, after (re)creating each entry, create its allocation rows. Allocations die with their entry (cascade). Keep `splitHours()` working on the entry total.
3. **Resources** — `TimesheetEntryResource` includes `task_allocations` (each with task id, title, code, status color, hours) so the grid can rehydrate. `TaskResource` / a `TaskDetail` payload includes `logged_hours` (total) and optionally a per-day/per-entry breakdown for the detail view.
4. **Task hours rollup endpoint** — add `GET /api/v1/tasks/{task}/time-allocations` (and/or include a breakdown in the task detail response) returning the allocations for that task grouped by date/employee, authorized by `TaskPolicy@view` (admin all; manager managed-project; engineer if assigned/own). Paginate if it can grow.
5. **Filter by task** — support filtering timesheet entries/allocations by `task_id` for a project (query param on the relevant list endpoint) so totals per task can be reported.
6. **Feature gating** — the allocation feature requires **both** `time_tracking` and `tasks`. When `tasks` is disabled, the timesheet grid must still work exactly as today (no picker, no allocations); previously-stored allocations are preserved and read-only. Follow the cross-module rules in `CLAUDE.md`.

## Frontend behaviour (use the `frontend-design` skill)

1. **Cell allocation popover** — enhance the existing day-cell popover (currently "What did you work on?"). For a **project** row cell, show a panel where the engineer:
   - Adds one or more tasks via a **searchable task picker** (data from `GET /projects/{project}/tasks`, scoped to the user). Search by title/code.
   - Sets **hours per task**; the **cell total auto-sums** from the allocations and writes back into the grid cell (read-only or reconciled — the sum is the source of truth).
   - Sees each selected task rendered as a **Kanban-style ticket** (status color bar, title, code like `23-M01`, status name, RACI-role badge for the current user, due date) — match the look of `TasksBoard.tsx` cards.
   - Can open **Task Detail** inline (reuse/adapt `TaskDetail.tsx`) from the ticket.
   - Keep the free-text note too (per entry, or per allocation — pick per-entry to match the current schema unless you add allocation notes).
2. **Persistence** — extend `BulkSaveRow` and `buildPayload()` in `TimesheetGrid.tsx` to include `task_allocations`. Rehydrate allocations from `TimesheetEntryResource` on load. Keep the 2s autosave debounce. Block edits when the sheet isn't `draft`.
3. **Validation UX** — if a row's allocation sum ≠ cell hours, show an inline error and block submit (mirror the backend rule). Toast on save success/error.
4. **Task Detail hours** — in Task Detail (admin, manager, engineer views) add a **Logged hours** section: total + a breakdown (by date, and by employee for admin/manager) sourced from the new task time-allocations endpoint. Loading/empty/error states required.
5. **Types/gateway/hooks** — extend `src/types/timesheet.ts` (`TaskAllocation`, add to `TimesheetEntry`/`BulkSaveRow`), `src/types/task.ts` (`logged_hours`, breakdown). Add gateway + hooks for the project task picker (if not already wired) and the task time-allocations query. No `any`. Lists paginate via `DataTablePagination` where applicable.
6. **i18n** — all new strings via `t('timesheets.*')` / `t('tasks.*')`, AR + EN in `src/i18n/{ar,en}.json`, verify RTL at 375px (the popover/picker must be usable on mobile).

## Tests & Definition of Done

- Backend feature tests: bulk save with allocations (happy path); task↔project mismatch rejected; allocation-sum ≠ cell-hours rejected; non-billable row with allocations rejected; allocations cascade-deleted on entry wipe and survive a re-save; task time-allocations endpoint authorized per role (admin/manager/engineer) and unauthorized denied; `logged_hours` rollup correct across multiple days. Update existing timesheet bulk-save tests for the new payload shape.
- Cross-flag test: with `tasks` disabled, the grid saves entries normally and the picker/allocations are absent; stored allocations remain readable.
- Migrations run forward and backward cleanly.
- Frontend: loading/empty/error states; mobile at 375px; no console errors.
- Run `composer test`, `composer lint:fix`, `composer analyze` (no new PHPStan errors above baseline), `bun run lint`, `bun run build`. Fix anything you introduce.

## Deliverable

Implement end-to-end (backend → tests → frontend → tests → lint/build). Then summarize: files changed, the allocation data model and how it rides inside the bulk-save transaction, the new endpoints, the validation rule chosen (strict equality vs ≤), and the tests added. **Ask before** choosing a non-reversible migration, denormalizing `logged_hours` onto `tasks`, relaxing the allocation-sum rule, or any deviation from `CLAUDE.md`.
