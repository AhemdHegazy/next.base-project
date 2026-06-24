# BUG-001: Can't drag/drop tasks between board columns

## Module
Task management (board view) — shared across Admin, Manager, and Employee (engineer) task pages.

## Severity
High — the kanban board is the primary way to move a task between statuses; if drag is blocked the board is effectively read-only.

## Current behavior
Dragging a task card from one status column to another does nothing (or is blocked) on:
- `/admin/tasks`
- `/manager/tasks`
- `/tasks` (engineer/employee view)

## Expected behavior
Dragging a task card to a different column updates its status smoothly (optimistic UI + persisted via API), the same way it's intended to work today.

## Investigation notes (already confirmed by code read)
This is **not missing functionality** — drag-and-drop is already implemented:
- `src/pages/admin/tasks/TasksBoard.tsx` uses `@hello-pangea/dnd` (`DragDropContext` / `Droppable` / `Draggable`), with a real `onDragEnd` that calls the `useChangeTaskStatus` mutation (cross-column) and `useReorderTask` (same-column reorder), with toasts on success/failure.
- The same `TasksBoard` is reused for all three roles via `src/pages/admin/tasks/index.tsx` (`TasksPageBase` parametrized by `Layout`; exported as `TasksPage` for `/admin/tasks` + `/manager/tasks`, and `UserTasksPage` for `/tasks`). So a fix here fixes it everywhere — there's only one board component.
- Each card sets `isDragDisabled={!task.can_change_status}` — drag is gated per-card by a `can_change_status` flag that comes from the backend (almost certainly computed in `backend/app/Http/Resources/TaskResource.php` from `backend/app/Policies/TaskPolicy.php`).

**Most likely root cause**: `can_change_status` is coming back `false` when it shouldn't — either the policy logic is wrong for one or more roles (e.g. only true for `admin`, never true for `manager`/`user`even when they should be allowed to move their own tasks), or the resource isn't passing the right user/relations to the policy check, or there's a frontend bug in how `can_change_status` is read/typed. Check in this order:
1. `backend/app/Policies/TaskPolicy.php` — the method backing "change status" (e.g. `changeStatus`/`update`) — does it actually return `true` for the manager of the project and the assigned engineer, not just admin?
2. `backend/app/Http/Resources/TaskResource.php` — confirm `can_change_status` is set via `$request->user()->can(...)` against the right policy method, and that it's actually included in the JSON for board listing endpoints (not just the detail endpoint).
3. `src/types/task.ts` / `src/pages/admin/tasks/TasksBoard.tsx` — confirm the frontend isn't defaulting `can_change_status` to falsy when the field is present but typed/parsed incorrectly.
4. If policy logic is correct and the flag is correctly `true`, check the `@hello-pangea/dnd` wiring itself (e.g. `Draggable` `index`/`draggableId` stability across re-renders, or a CSS/overflow issue on the column container preventing the drag preview from registering — common with `overflow: hidden`/`overflow-y: auto` ancestors).

## Relevant files
- `src/pages/admin/tasks/TasksBoard.tsx`
- `src/pages/admin/tasks/index.tsx`
- `backend/app/Policies/TaskPolicy.php`
- `backend/app/Http/Resources/TaskResource.php`
- `backend/app/Services/TaskService.php`
- `src/types/task.ts`

## Acceptance criteria
- [x] Admin can drag a task between columns on `/admin/tasks` and the status persists after refresh.
- [x] Manager can drag a task between columns on `/manager/tasks` for tasks in projects they manage, and the status persists.
- [x] Engineer can drag their own assigned tasks between columns on `/tasks`, and the status persists.
- [x] Cards that genuinely shouldn't be movable (per policy) still show as non-draggable, with no console errors.
- [x] Existing reorder-within-column behavior still works.
- [x] Feature test added/updated in `backend/tests/Feature/Task/TaskControllerTest.php` covering status-change authorization for each role.

## Root cause & fix (implementation note)
- **Frontend (primary):** in `TasksBoard.tsx` the `Draggable` child set `style={dragSnapshot.isDragging ? undefined : {...}}` *after* spreading `{...dragProvided.draggableProps}`. During a drag this overrode `draggableProps.style`, wiping the library's fixed-position transform, so the card never followed the cursor and cross-column drags appeared to do nothing (affected every role, including admin whose `can_change_status` is always true). Fixed by always merging `dragProvided.draggableProps.style` and only layering the entry-stagger delay on top when not dragging.
- **Backend (correctness):** `TaskPolicy::changeStatus` allowed an engineer with *any* assignment — including the passive `Informed` role — to change status, contradicting the committed (and previously failing) `test_engineer_cannot_change_status_when_only_informed`. Restricted to non-`Informed` RACI roles so an Informed-only card is correctly non-draggable. Added two list-endpoint capability-flag tests guarding the board's drag-gating data.

## Notes
Reported against:
- https://rigderp.next-version.net/admin/tasks
- https://rigderp.next-version.net/manager/tasks
- https://rigderp.next-version.net/tasks
