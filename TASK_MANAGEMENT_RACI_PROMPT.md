# Claude Code Prompt — Task Management RACI Permission Model

Copy everything below the line into Claude Code, run from the repo root.

---

You are working in the **Rigid ERP** monorepo (Laravel 12 backend in `backend/`, React 18 + TS frontend in `src/`). **Read `CLAUDE.md` first** and follow every convention in it (API envelope, thin controllers, Service/Policy/Resource/FormRequest layering, pagination rules, i18n AR+EN+RTL, feature-flag gating, Definition of Done). Do not improvise around the plan — if a requirement contradicts `CLAUDE.md` or `specs/`, stop and ask.

## Context: the Tasks module already exists — do NOT rebuild it

A Tasks + RACI module is already built (~80%). These files exist and must be **edited, not recreated**:

- Backend: `app/Models/Task.php`, `TaskAssignment.php`, `TaskStatus.php`, `TaskComment.php`, `TaskAttachment.php`; `app/Http/Controllers/Api/V1/TaskController.php`; `app/Services/TaskService.php`; `app/Policies/TaskPolicy.php`; `app/Http/Requests/Task/StoreTaskRequest.php`, `UpdateTaskRequest.php`; `app/Http/Resources/TaskResource.php`; `app/Enums/TaskRaciRole.php`; migrations under `database/migrations/2026_05_29_1000*`.
- Frontend: `src/pages/admin/tasks/*` (`index.tsx`, `TaskForm.tsx`, `TasksTable.tsx`, `TasksCards.tsx`, `TasksBoard.tsx`, `TaskDetail.tsx`, `taskFormSchema.ts`); `src/services/tasksGateway.ts`; `src/hooks/useTasks.ts`, `useTaskStatuses.ts`; `src/types/task.ts`.

Key existing facts:
- `Task.reporter_user_id` is the **creator** (relationship `reporter()` → `User`). Use it as the source of truth for "who created the task."
- RACI roles enum: `Responsible`, `Accountable`, `Consulted`, `Informed`.
- The module is gated by the `tasks` feature flag (`feature:tasks` middleware on routes; `<FeatureRoute flag="tasks">` + `<Feature flag="tasks">` on the frontend). Keep all new surfaces behind this flag.
- Roles are exactly `admin`, `manager`, `user` (engineer). `User` has `isAdmin()`, `isManager()`, `isUser()`. A `manager` manages a project when `project.project_manager_id === user.employee.id`. Engineers are linked to tasks through `task_assignments.employee_id`.

## The problem to fix

The current `TaskPolicy` does **not** implement the required permission model. Today: `create` is admin/manager only; `update` is admin-all / manager-own-project / engineer-none; `delete` is admin-only; engineers only *see* tasks assigned to them. This must change to a **creator-aware (reporter-based) model** described below.

## Target permission matrix (implement exactly)

Let **creator role** = the role of `task.reporter`’s user at lookup time (resolve via `task->reporter->role`; treat a null reporter as admin-owned/locked for safety).

**Admin**
- Full control of every task: view, create, edit, delete, move status, edit RACI assignments — regardless of creator or project.

**Manager**
- Scope: tasks in projects they manage (`project_manager_id === own employee id`).
- Can create tasks in their managed projects.
- Can **edit and move status and edit RACI** for any task in their managed projects.
- Can **delete** tasks they created **or** tasks created by an engineer (`user`), within their managed projects.
- **Cannot delete** tasks created by an **admin** (may still view/move status per project scope, but the delete action is denied).

**Engineer (`user`)**
- Can **view** tasks where they hold *any* RACI role (Responsible, Accountable, Consulted, or Informed) **and** tasks they themselves created.
- Can **create** tasks (on projects they are a member of — validate membership via `project_employee`).
- Can **edit and delete** only tasks they created themselves (`reporter_user_id === own user id`).
- **Cannot edit or delete** tasks created by an admin or a manager.
- Can **move status** on tasks they created and on tasks where they are Responsible (keep the existing Responsible rule, add the creator case).

## Backend changes

1. **`app/Policies/TaskPolicy.php`** — rewrite `create`, `update`, `delete`, `changeStatus`, and the RACI-edit capability to the matrix above. Add a private helper to resolve creator role. Add an `editAssignments(User, Task)` ability (admin always; manager within managed project; engineer only on own-created tasks) and authorize it wherever assignments are synced. Keep `view`, `viewAny`, `comment` consistent with the new visibility (engineer view must also allow own-created tasks).

2. **`app/Models/Task.php` `scopeForUser`** — broaden the engineer branch so it returns tasks where the employee has any assignment **OR** `reporter_user_id === $user->id`. Manager and admin branches stay as-is. This keeps list/index endpoints consistent with the new `view` rule.

3. **`app/Services/TaskService.php`** — on `createTask`, always set `reporter_user_id` to the acting user. In `syncAssignments`, enforce that the actor is allowed to edit assignments (call the new policy ability) and keep the existing "all assignees must be project members" validation. Ensure engineer-created tasks validate the engineer is a member of the target project.

4. **FormRequests** (`StoreTaskRequest`, `UpdateTaskRequest`) — update `authorize()` to delegate to the policy (`create` / `update`). Make sure validation still covers `project_id`, `title`, `task_status_id`, dates, and nested `assignments[].employee_id` + `assignments[].raci_role`.

5. **`TaskController`** — keep it thin: `authorize()` for each action (`view`, `create`, `update`, `delete`, `changeStatus`), delegate to the service, return `TaskResource`. Do **not** put role checks inline — they belong in the policy.

6. **`TaskResource`** — add per-record capability booleans the frontend can trust, computed from the policy for the current user: `can_edit`, `can_delete`, `can_change_status`, `can_edit_assignments`. Use `Gate`/policy, not inline role logic.

7. **Routing** — confirm `feature:tasks` still wraps all task routes and that engineer-reachable routes are not behind `role:admin,manager`. Use policy authorization, not route-level role middleware, to enforce per-task rules. Keep admin-only `task-statuses` write routes as they are.

## Frontend changes

1. **Manager access** — ensure managers reach the Tasks UI for their managed projects (sidebar entry + project tab, see below), not only admins. The pages currently live under `src/pages/admin/tasks/` — make them reachable for `manager` and `user` roles too (move/alias routes as needed and wrap with `<FeatureRoute flag="tasks">`). Don't hard-code admin-only routing.

2. **Surface tasks in two places** (per the request):
   - A **Tasks** sidebar entry (wrapped in `<Feature flag="tasks">`), visible to admin, manager, and engineer.
   - A **Tasks tab inside the Project detail page** scoped to that project (use the existing `/projects/{project}/tasks` project-scoped endpoint and `useProjectTasksList`).

3. **Permission-aware UI** — drive every action button (Edit, Delete, Move status / drag on the Kanban board, Edit RACI) off the new `can_edit` / `can_delete` / `can_change_status` / `can_edit_assignments` flags from `TaskResource`, **not** off role strings in the client. Hide or disable actions the user can’t perform. Destructive delete goes through the shadcn `AlertDialog`.

4. **Engineer experience** — engineers can add tasks (form limited to projects they belong to), edit/delete only their own, move status where permitted, and see every task where they hold any RACI role. The Kanban board (`TasksBoard.tsx`) drag-between-columns must respect `can_change_status` per card.

5. **Types/gateway/hooks** — extend `src/types/task.ts` with the new capability flags; no `any`. Keep `tasksGateway.ts` using `laravelGetPaginated` for lists (preserve the `{data, meta}` envelope) and `DataTablePagination` on every list view. Invalidate the right query keys in `useTasks.ts` after create/update/delete/status/RACI mutations. Every mutation shows a success/error toast.

6. **i18n** — all new strings go through `t('tasks.*')` with AR + EN entries in `src/i18n/ar.json` and `en.json`; verify RTL layout at 375px.

## Tests & Definition of Done

- Backend: extend/author `tests/Feature/Task/TaskControllerTest.php` (and a policy test) covering, for **each role**, the full matrix: engineer create + edit/delete own + denied on admin/manager-created; manager edit/delete own + engineer-created + denied delete on admin-created; admin full; status-move and RACI-edit permissions; visibility (engineer sees assigned-in-any-RACI + own-created). Cover happy path + 403 denial + validation failure per endpoint.
- Migrations run forward and backward cleanly (none should be needed unless a column is missing — prefer reusing `reporter_user_id`).
- Frontend pages keep loading/empty/error states; mobile breakpoint at 375px; no console errors.
- Run `composer test`, `composer lint:fix`, `composer analyze` (no new PHPStan errors above baseline) and `bun run lint` + `bun run build`. Fix anything you introduce.

## Deliverable

Implement the above end-to-end (backend → tests → frontend → tests → lint/build), then give me a short summary of: every file changed, the final permission matrix as implemented, and the test cases added. Ask before introducing any new migration, new role, or any deviation from `CLAUDE.md`.
