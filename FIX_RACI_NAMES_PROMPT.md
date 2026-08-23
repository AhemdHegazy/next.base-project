# Claude Code Prompt — Show RACI assignees as names, not UUIDs (all roles, everywhere)

Copy everything below the line into Claude Code, run from the repo root.

---

You are working in the **Rigid ERP** monorepo (Laravel 12 in `backend/`, React 18 + TS in `src/`). **Read `CLAUDE.md` first** and follow its conventions. If anything contradicts it, stop and ask.

## Bug

In the task RACI tab (and anywhere assignees are shown), some assignees render as a raw employee **UUID** instead of the person's name — e.g. "Responsible: 582c9d9a-708b-…" instead of "Mona Adel". Some names resolve, others don't, and it's worse for the engineer (`user`) role.

## Root cause (already traced — confirm, then fix)

1. **Frontend** `src/components/tasks/TaskRaciSection.tsx` resolves each assignee by looking it up in a **separately-fetched `projectMembers` array** (`useProjectMembers`) and falls back to `a.employee_id` when not found:
   ```tsx
   const emp = projectMembers.find((e) => e.id === a.employee_id);
   ... {emp?.display_name ?? a.employee_id}
   ```
   `projectMembers` is **scoped/role-limited**, so for an engineer (or whenever a teammate isn't in that list) the lookup misses and the UUID shows — even though the assignment payload itself already carries the employee.
2. **Backend** `TaskResource` already embeds the employee on each assignment **when the relation is loaded**:
   ```php
   'employee' => $a->relationLoaded('employee') ? ['id','display_name','employee_code','avatar_url'] : null,
   ```
   But `assignments.employee` is eager-loaded only on **show/create/update** — `TaskService::list()` and the project-scoped list do **not** load it, so list/board responses send `employee: null`.

So the embedded `display_name` is the reliable source of truth, but (a) the list endpoints don't populate it, and (b) the frontend doesn't use it.

## Fix (do both — backend + frontend)

1. **Backend — always embed the assignee on every task payload.** In `backend/app/Services/TaskService.php`, add `assignments.employee` to the eager-load in `list()` and in the project-scoped listing (`listByProject`/whatever feeds `GET /projects/{project}/tasks`), matching what `show()` already does:
   ```php
   ->with(['status', 'reporter', 'assignments.employee', 'project.client'])
   ```
   Confirm `show`, `store`, `update` still load it (they do). Net result: `GET /tasks`, `GET /projects/{project}/tasks`, `GET /tasks/{id}`, create and update all return `assignments[].employee.display_name`.
   - Watch the query cost: `assignments.employee` is a nested eager-load, fine for paginated lists. Don't introduce N+1.
   - Authorization note: showing a teammate's display name on a task the user can already see is fine and intended — the embedded name must appear regardless of whether the viewer could otherwise list that employee. Do **not** gate the assignment's `display_name` behind employee-visibility scoping.

2. **Frontend — display the embedded name, not the members lookup.** In `TaskRaciSection.tsx` (and anywhere else assignees render — check `TasksBoard.tsx` cards, `TasksTable`, `TasksCards`, and the TaskForm assignment editor), prefer the assignment's embedded employee:
   ```tsx
   {a.employee?.display_name ?? emp?.display_name ?? a.employee_id}
   ```
   The `?? a.employee_id` stays only as a last-ditch guard; with the backend fix it should never trigger. Show the avatar from `a.employee?.avatar_url` if present.
   - If `TaskRaciSection` only used `projectMembers` for name resolution, you can drop that dependency for display (keep `useProjectMembers` only where it's needed for the *assignment editor* dropdown, not for read-only display).

3. **Types** — `src/types/task.ts` already declares `TaskAssignment.employee?: { id; display_name; employee_code; avatar_url? }`. Keep it; ensure all assignee-rendering components read `display_name` from it. No `any`.

## Verify

- As **admin**, **manager**, and **engineer** (`user`), open the RACI tab on a task whose assignees include people outside the viewer's normally-visible set — every R/A/C/I entry shows a **name** (and avatar where available), no UUIDs, in the detail panel, on board cards, and in table/cards views.
- Confirm no extra UUID leakage anywhere assignees appear.
- Run `composer test`, `composer lint:fix`, `composer analyze` (no new PHPStan errors above baseline), `bun run lint`, `bun run build`. Add/adjust a `TaskResource`/list test asserting `assignments[].employee.display_name` is present in the list response.

## Deliverable

Apply the backend eager-load + frontend display fix, verify across all three roles and all task views, and summarize the files changed and the test added. **Ask before** changing the assignment payload shape or adding employee-visibility gating to assignee names.
