# FEAT-005: Replace Admin/Engineer due dates with a single Due Date

## Module
Task management — backend schema + every task creation/edit surface.

## Priority
Medium-High

## Problem / motivation
Tasks currently have two separate due date fields — `admin_due_date` and `engineer_due_date` (confirmed in `backend/app/Models/Task.php` fillable, the `2026_05_29_100002_create_tasks_table.php` migration, `taskFormSchema.ts`, and the New Task dialog UI). This is more than needed — replace both with a single `due_date` field everywhere a task can be created or edited: the Tasks page dialog, and the Tasks tab inside a project's detail page.

## Requirements
- **Backend**: add a new nullable `due_date` column to `tasks` (new migration, reversible). Backfill existing rows: use `admin_due_date` if set, otherwise `engineer_due_date`, otherwise null. After confirming nothing else depends on the two old columns (see consumers below), drop `admin_due_date` and `engineer_due_date` in a follow-up migration — don't leave dead columns lying around once everything is migrated off them.
- **Consumers to update** (all currently reference `admin_due_date`/`engineer_due_date` — grep both terms across the repo to find every reference, this list is a starting point, not exhaustive):
  - `backend/app/Http/Requests/Task/StoreTaskRequest.php`, `UpdateTaskRequest.php`, `ListTasksRequest.php` (filter params)
  - `backend/app/Http/Resources/TaskResource.php`
  - `backend/app/Services/TaskService.php`
  - `backend/app/Console/Commands/SendTaskDueReminders.php` and `backend/app/Notifications/TaskDueSoonNotification.php` (these presumably check one or both dates to decide when to remind — make sure reminder logic still fires correctly off the single `due_date`)
  - `backend/database/seeders/DemoTasksSeeder.php`
  - `backend/tests/Feature/Task/TaskControllerTest.php`
  - `src/types/task.ts`
  - `src/pages/admin/tasks/taskFormSchema.ts`, `TaskForm.tsx` (New Task dialog — remove the two date pickers, add one "Due Date" picker)
  - `src/pages/admin/tasks/TasksTable.tsx`, `TasksCards.tsx`, `src/components/tasks/TaskCard.tsx`, `TaskDetail.tsx` (anywhere either due date is displayed)
  - Project detail page → Tasks tab (task creation entry point there too — same form/schema should already be shared, but verify)
- Sort/filter-by-due-date functionality (if any exists today, e.g. in `ListTasksRequest`) should keep working against the new single column.

## Out of scope
- Changing reminder timing/thresholds — just point existing logic at the new field.

## Relevant files
See "Consumers to update" above.

## Acceptance criteria
- [x] New Task dialog (Tasks page and Project → Tasks tab) has exactly one "Due Date" field, no Admin/Engineer split.
- [x] Migration adds `due_date`, backfills correctly, and a follow-up migration drops the two old columns once nothing references them.
- [x] Both migrations run forward and backward cleanly.
- [x] `SendTaskDueReminders` / `TaskDueSoonNotification` still fire correctly using `due_date`.
- [x] All list/detail views show the single due date.
- [x] Existing tests updated to match; new validation-failure test for the single field.
- [~] "Due Date" label set; "Admin/Engineer Due Date" removed. **AR N/A** — no i18n infrastructure (hardcoded-English convention).

## Implementation note
Two reversible migrations (add `due_date` + backfill `COALESCE(admin_due_date,
engineer_due_date)`, then drop the legacy pair; `due_date` indexed). Every
consumer found via grep was updated: model fillable/casts, Store/Update/ListTasks
requests (dropped `due_date_field`, sort whitelist → `due_date`), TaskResource,
TaskService filter+sort, the reminder command + two notifications, the demo
seeder, and the frontend (types, form schema + single picker, table, card,
detail, dashboard, timesheet cell popover). Added two single-field create/validation
tests; Task suite 36 green.

## Notes
Reported against:
- https://rigderp.next-version.net/tasks
- Project detail → Tasks tab
- Screenshot of current New Task dialog shows "Admin Due Date" and "Engineer Due Date" as separate pickers — these collapse into one "Due Date" field.
