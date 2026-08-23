# Claude Code Prompt — Give the Engineer (user) role a Tasks sidebar + page

Copy everything below the line into Claude Code, run from the repo root.

---

You are working in the **Rigid ERP** monorepo (React 18 + TS frontend in `src/`, Laravel 12 in `backend/`). **Read `CLAUDE.md` first** and follow its conventions (feature-flag gating, i18n AR+EN+RTL, no `any`, loading/empty/error states, mobile at 375px). If anything contradicts `CLAUDE.md`, stop and ask.

## Context — most of this already exists

The Task Management module already supports the engineer (`user`) role end-to-end:
- `src/pages/admin/tasks/index.tsx` (`TasksPage`) derives `canCreate` from `['admin','manager','user']` and reads per-record capability flags (`can_edit`, `can_delete`, `can_change_status`, `can_edit_assignments`) from the API — no hardcoded admin assumption.
- `TasksBoard.tsx` checks `can_change_status` before moving a card between columns; `TaskDetail.tsx` handles comments (`useTaskComments` / `useAddTaskComment`) and status changes (`useChangeTaskStatus` → `PATCH /tasks/{id}/status`).
- Backend `TaskPolicy` + `Task::scopeForUser` already scope `GET /api/v1/tasks` and `GET /api/v1/projects/{project}/tasks` to the engineer's own projects/assignments, and allow engineers to create tasks on projects they belong to.
- The `/admin/tasks` route already permits `['admin','manager','user']`, but it renders inside `AdminLayout` (the full admin sidebar).

**The only gap:** the engineer's trimmed sidebar (`src/components/layout/UserLayout.tsx`, `userNavItems`) has **no Tasks entry**, and there is **no engineer-shell route** for tasks — so engineers using the `/me` + `/timesheets` layout can't reach the tasks page. Fix that, scoped to the engineer experience.

## What to implement

1. **Sidebar entry (engineer):** in `src/components/layout/UserLayout.tsx`, add a Tasks item to `userNavItems`, mirroring how "My timesheets" is declared:
   ```tsx
   { icon: ListChecks, label: 'My tasks', path: '/tasks', flag: 'tasks' },
   ```
   Import an appropriate `lucide-react` icon (e.g. `ListChecks`/`ClipboardList`). The existing render already wraps flagged items in `<Feature flag={flag}>`, so it auto-hides when `tasks` is off. Use the i18n key, not a hardcoded label (add AR + EN strings, e.g. "My tasks" / "مهامي").

2. **Engineer route:** in `src/App.tsx`, add a `/tasks` route that reuses `TasksPage` but renders it inside `UserLayout` (so the engineer keeps their own shell), guarded for the engineer role and the feature flag — mirroring the `/me` vs `/admin/me` split that `MyProfile` uses:
   ```tsx
   <Route path="/tasks" element={
     <AdminRouteGuard allowedRoles={['user']}>
       <FeatureRoute flag="tasks">
         <UserLayout title="Tasks"><TasksPage /></UserLayout>
       </FeatureRoute>
     </AdminRouteGuard>
   } />
   ```
   Keep `/admin/tasks` unchanged for admin/manager. `TasksPage` currently wraps itself in `AdminLayout` inside `index.tsx` — refactor so the layout is supplied at the route level (follow the `MyProfileBase Layout={...}` pattern) so the same page can render under either `UserLayout` or `AdminLayout` without duplicating the page. Don't break the existing admin route.

3. **Engineer scope is project-bound:** the engineer must only see/act on tasks for **projects they work on**. This is already enforced server-side — confirm it holds on `/tasks`. The project filter dropdown in `TaskFilters` should list only the engineer's projects (it uses `useProjectsList`, which is server-scoped; verify an engineer doesn't see other projects). If any list leaks beyond their projects, fix the scope on the backend (policy/scope), not with client-side filtering.

4. **Verify the engineer can, on `/tasks`:** create a task (on a project they belong to) via the existing `TaskForm`; open `TaskDetail`; write a comment; and **move a task across the board** (drag between status columns) when `can_change_status` is true — and is correctly blocked (with the existing toast) when it isn't. These flows already exist; your job is to make them reachable and confirm they work in the engineer shell. Per the agreed permission model, an engineer can edit/delete only tasks **they created** — make sure the capability flags drive button visibility here too.

## Definition of done

- Engineer sidebar shows "My tasks" (only when the `tasks` flag is on); clicking it opens the tasks page inside the engineer layout (not the admin sidebar).
- `/admin/tasks` still works for admin/manager exactly as before; no regression.
- Engineer sees only their projects' tasks; create / detail / comment / drag-to-change-status all work and respect capability flags.
- AR + EN labels added; RTL correct; works at 375px; no console errors.
- `bun run lint` and `bun run build` pass. If you touched backend scope, run `composer test`, `composer lint:fix`, `composer analyze`.

## Deliverable

Make the change, verify the four engineer flows, and summarize the files touched and how `TasksPage` was made layout-agnostic. **Ask before** introducing a separate duplicate tasks page (prefer reusing `TasksPage`) or changing any backend authorization.
