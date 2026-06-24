# FEAT-002: "Tasks" tab on employee profile

## Module
Employee management / Task management

## Priority
Medium

## Problem / motivation
On the employee profile (`/admin/employees/:id`), there's no way to see which tasks an employee is working on without leaving the page and filtering the global Tasks view manually. Add a dedicated tab listing the employee's tasks.

## Requirements
- Add a new tab ("Tasks") to `src/pages/admin/employees/EmployeeDetail.tsx`, alongside the existing Information / Projects / Timesheets tabs (and the disabled Leave / Salary / Documents placeholders — don't touch those).
- List all tasks where this employee appears in `task_assignments` (any RACI role, or filter to "Responsible/Accountable" only if that reads better — use judgment, but default to "all tasks they're assigned to in any role" unless that's clearly too noisy).
- Each row/card should show at least: task title, project, status, due date, and link through to the task detail page.
- Reuse the existing tasks list endpoint with an `employee_id` filter rather than building a parallel one — check `backend/app/Http/Requests/Task/ListTasksRequest.php` and `backend/app/Services/TaskService.php` first; if employee-based filtering doesn't already exist, add it there.
- Paginate this list per the repo's standard `DataTablePagination` rules (this will not be a handful of rows for busy employees).
- Loading / empty / error states required.

## Out of scope
- Editing tasks from this tab — link out to the task detail page instead.

## Relevant files
- `src/pages/admin/employees/EmployeeDetail.tsx`
- `backend/app/Http/Requests/Task/ListTasksRequest.php`
- `backend/app/Services/TaskService.php`
- `backend/app/Http/Controllers/Api/V1/TaskController.php`
- `src/hooks/useTasks.ts`
- `src/services/tasksGateway.ts`
- `src/components/common/DataTablePagination.tsx`

## Acceptance criteria
- [ ] New "Tasks" tab visible on employee profile, paginated.
- [ ] Filtering tasks by employee works server-side (not a client-side filter of an unbounded list).
- [ ] Loading/empty/error states present.
- [ ] Clicking a task navigates to its detail page.
- [ ] Mobile breakpoint (375px) checked.
- [ ] AR + EN labels.

## Notes
Reported against: https://rigderp.next-version.net/admin/employees/0fef6345-93e4-4893-9fff-c3bb7f669983
