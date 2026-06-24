# FEAT-008: Remove the "Assigned to me" task filter shortcut

## Module
Task management — filter bar, manager role.

## Priority
Low

## Problem / motivation
`src/components/tasks/TaskFilters.tsx` has a manager-only "Assigned to me" toggle (confirmed: doc comment at the top of the file explicitly explains the design — manager gets it because they have a linked employee record and may own tasks, admin doesn't). Product decision: remove this shortcut.

## Requirements
- Remove the "Assigned to me" button/toggle rendered when `isManager` (around line 245 of `TaskFilters.tsx`, `{isManager && (...)}` block) and its supporting logic: `assignedToMe` (line 112), the click handler that adds/removes `myEmployeeId` from `assigneeIds` (around line 161-164).
- The plain multi-select Engineer filter (`assignee_employee_ids`, privileged-only — admin + manager) stays as-is; a manager can still filter to themself manually via that multi-select, they just lose the one-click shortcut.
- Update the file's doc comment (lines ~34-51) — it currently documents the shortcut's existence and rationale; that explanation is now stale and should be removed/rewritten to match the simplified behavior.
- Sanity check `myEmployeeId` (`user?.employee_id`) isn't used anywhere else in the file after this removal — if it becomes dead code, remove it too.

## Out of scope
- The Engineer multi-select filter itself — stays for both admin and manager.

## Relevant files
- `src/components/tasks/TaskFilters.tsx`

## Acceptance criteria
- [ ] "Assigned to me" control no longer renders for manager on `/manager/tasks` (or anywhere else `TaskFilters` is used).
- [ ] No dead code left behind (`assignedToMe` var, click handler, stale doc comment).
- [ ] Manager can still achieve the same filter manually via the Engineer multi-select.
- [ ] No console errors; mobile breakpoint unaffected (one less control, should only simplify the layout).

## Notes
Reported against: https://erp.rigid-consultants.com/manager/tasks
