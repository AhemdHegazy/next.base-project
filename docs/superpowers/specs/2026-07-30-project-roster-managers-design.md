# Allow managers on a project's assigned team

**Date:** 2026-07-30
**Status:** Approved, ready for implementation planning

## Problem

The project create/edit form's "Assigned engineers" picker lists only employees
whose login role is `user`. Managers cannot be added to a project's roster.

This blocks a real workflow: task assignees and RACI participants are drawn from
the project's member roster (`TaskForm.tsx` → `useProjectMembers`), so a manager
who is not on the roster cannot be made responsible for a task on that project.

## Goal

On project create and edit, for both the admin routes (`/admin/projects/new`,
`/admin/projects/{id}/edit`) and the manager routes (`/manager/projects/new`,
`/manager/projects/{id}/edit`), the roster picker lists **engineers (`user`) and
managers (`manager`)**. Admins and accountants stay excluded.

All four routes render the same `ProjectFormPage` component (`App.tsx` lines 230,
250, 857, 865), so one component change covers both areas.

## Non-goals

- The separate `manager_ids` "Project managers" field is untouched.
- Task assignment logic is untouched — it already reads project members, so it
  inherits this change for free.
- No backfill or migration of existing rosters.
- No change to who may reach the project edit form (`ProjectPolicy::update`).

## Current state

The restriction is **frontend-only**:

- `ProjectForm.tsx:136` calls `useEmployeeOptions('user')`, which hits
  `GET /employees/options?role=user`.
- `SyncProjectMembersRequest` validates `employee_ids.*` as `uuid` +
  `exists:employees,id` with no role constraint, so the backend already accepts
  a manager's employee id.
- `EmployeeOptionResource` already returns `role` (the `user` relation is eager
  loaded by `EmployeeService::options()`), and `EmployeeOption` in
  `src/types/employee.ts` already types it. Role badges need no new plumbing.
- `GET /projects/{project}/members` returns `EmployeeResource`, which nests
  `user.role`, so hydrated legacy members also carry a role.

## Design

### 1. Backend — `roles[]` on `/employees/options`

`EmployeeController@options` gains an optional array param beside the existing
scalar `role`:

```php
'roles'   => ['nullable', 'array'],
'roles.*' => ['string', 'in:user,manager,admin,accountant'],
```

`EmployeeService::options()` normalises the two spellings into one code path:

```php
$roles = $filters['roles'] ?? (isset($filters['role']) ? [$filters['role']] : null);

$query->when($roles, fn (Builder $q, array $roles) => $q->whereHas(
    'user',
    fn (Builder $u) => $u->whereIn('users.role', $roles),
));
```

When both `role` and `roles` are supplied, `roles` wins. Existing single-`role`
callers (`useManagerCandidates`, `LeaveBalancesAdmin`) are unaffected.

Ordering (`full_name_en`) and the `per_page` cap (200) are unchanged. The union
shares the single 200-row cap rather than getting 200 per role; at current
headcount this is not a constraint. No route or policy change — the route is
already behind `role:admin,manager`.

### 2. Frontend plumbing

- `EmployeeOptionsParams` (`src/types/employee.ts`) gains
  `roles?: EmployeeRole[]`.
- `getEmployeeOptions` (`src/services/employeesGateway.ts`) widens its param cast
  from `Record<string, string | number | boolean | undefined | null>` to
  `LaravelGetParams`. The client already expands arrays into
  `roles[]=user&roles[]=manager` (`src/integrations/laravel/client.ts` lines
  153-154), which Laravel parses as an array. No serializer work.
- `useEmployeeOptions` (`src/hooks/useEmployees.ts`) accepts
  `EmployeeRole | EmployeeRole[]`. The React Query key already embeds the params
  object, so single-role and multi-role caches separate on their own.

### 3. ProjectForm

- `useEmployeeOptions('user')` becomes `useEmployeeOptions(['user', 'manager'])`.
- The local `EngineerOption` type gains `role?: EmployeeRole | null`. The options
  mapping carries `role` through; the legacy-member fallback (`ProjectForm.tsx`
  lines 166-168) reads `m.user?.role`.
- `EngineerMultiSelect` is renamed `TeamMultiSelect`. Its strings become
  "Select team members…", "N member(s) selected", "Search team members…",
  "No team members found."
- Card title becomes **Assigned team**. Description becomes: "Engineers and
  managers on this project's team. Only assigned members can log hours against
  the project. The list shows active employees with an engineer or manager login
  account — admins and accountants are not listed."
- Each dropdown row and each selected chip renders a small `outline` badge —
  `Engineer` or `Manager` — derived from `option.role`. A row with an unknown or
  null role renders no badge rather than a guessed one.
- No client-side sorting is added: the server returns the union already ordered
  by `full_name_en`. Legacy roster members not present in the options list keep
  being appended after the sorted block, exactly as today.

The picker stays unpaginated. This remains a CLAUDE.md-sanctioned exception
(bounded picker list, hard-capped at `per_page=200` server-side); the existing
comment on the component explaining the exemption is kept and updated.

### 4. Ripple

- `ProjectDetail.tsx` line 389 label becomes `Assigned team (N)`; line 407 empty
  state becomes "No team members assigned yet." The `lead` pivot badge behaviour
  is untouched.
- Docs, per the CLAUDE.md definition of done: `src/docs/content/features/projects.md`
  states in both the AR block (lines 33-38) and the EN block (lines 129-135) that
  the picker lists only engineers and that managers never appear. Both blocks are
  rewritten to describe engineers + managers, and the Overview-tab "Team" lines
  (AR line 71, EN line 172) drop "assigned engineers" for "assigned team".
  `docs-kit/content/features/projects.md` is the authoring source that
  `docs:sync` copies *over* the live tree, but it had drifted behind and lacked
  the picker paragraph entirely. Rather than leave it stale — which would let a
  future sync silently revert this page — the finished live file is copied over
  the kit version by hand. The sync script itself is never run: it would delete
  `src/docs/content/features/leave.md`, which exists only in the live tree
  (filed as BUG-006).
- Existing docs screenshots showing the old "Assigned engineers" label become
  stale. Re-shooting them is a follow-up, not part of this change.

### 5. Tests

- `backend/tests/Feature/Employee/EmployeeOptionsTest.php`
  - `roles[]=user&roles[]=manager` returns engineers and managers and excludes
    admins and accountants.
  - An unrecognised value in `roles[]` returns 422.
  - `role=manager` alone still returns only managers (regression guard for the
    normalisation).
- `backend/tests/Feature/Project/ProjectAssignmentTest.php`
  - Syncing a roster that includes a manager's employee id persists that row to
    the `project_employee` pivot.

## Accepted consequences

These follow from roster membership and are intended, not defects to fix here:

- A manager on a roster can log hours against that project
  (`TimesheetService.php:562` gates timesheet rows on the assigned-project set).
- A manager on a roster enters the visible-employee scope of that project's
  accountant (`AccountantScopeService.php:52`) and of any manager who manages the
  project (`ManagerScopeService`).
- If the project's project manager is also picked into the roster, their pivot
  row is written with `role='lead'` — existing `ProjectService::syncMembers`
  behaviour, now reachable for managers.
- A rostered manager changes the project's expected price (usually raises it,
  but lowers it when the manager's hourly rate is unset), because expected
  price is derived from the roster's average `hourly_rate_piasters` and a
  manager typically bills at a higher rate than an engineer — but `avg()`
  pulls the figure down for any rostered member whose rate hasn't been set
  yet (`backend/app/Services/ProjectMetricsService.php:86-98`). This can move
  `cost_vs_estimated_pct` and flip `estimated_price_breached` in either
  direction, and it can add or remove the project from the accountant's
  over-budget list (`backend/app/Services/AccountantAnalyticsService.php:290-307`,
  which mirrors the same average-rate calculation for that list). Accepted:
  staffing changes are expected to move these derived figures.

## Verification

- `composer test` (backend) passes, including the new cases.
- `bun run lint` and `bun run build` pass.
- Manual: as admin and as manager, on both `new` and `edit`, the picker lists
  engineers and managers with correct badges, a manager can be added and saved,
  and the saved manager appears as a selectable assignee on that project's tasks.
- Mobile breakpoint at 375 px still renders the picker and chips correctly.
