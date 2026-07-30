# Managers on a project's assigned team — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let admins and managers pick **managers as well as engineers** into a project's assigned-team roster on project create and edit, so a manager can later be made responsible for a task on that project.

**Architecture:** The restriction is frontend-only today — `ProjectForm.tsx` asks `/employees/options` for `role=user`, while the backend's `SyncProjectMembersRequest` already accepts any employee id. We add an optional `roles[]` array filter to `/employees/options`, point the roster picker at `['user','manager']`, and relabel the section "Assigned team" with per-row role badges. One shared `ProjectFormPage` component serves all four routes (`/admin/projects/new`, `/admin/projects/:id/edit`, `/manager/projects/new`, `/manager/projects/:id/edit`), so the picker change lands in both areas at once.

**Tech Stack:** Laravel 12 / PHP 8.2 (PHPUnit), React 18 + TypeScript + Vite, TanStack Query, shadcn/ui (Command + Popover + Badge), Vitest.

**Spec:** `docs/superpowers/specs/2026-07-30-project-roster-managers-design.md`

## Global Constraints

- **Roles staffable onto a roster:** exactly `user` (Engineer) and `manager` (Manager). Admins and accountants stay out of the picker.
- **Section label:** `Assigned team` — replaces `Assigned engineers` in the form and on the project detail page.
- **Badge labels:** `Engineer` for `user`, `Manager` for `manager`, `Admin` for `admin`, `Accountant` for `accountant`. A row with a `null`/unknown role renders **no badge** — never a guessed one.
- **Backend test runner:** `vendor/bin/phpunit` run from `backend/`, with `DB_DATABASE=rigid_erp_test` set inline. **Never `php artisan test`** — it runs parallel workers that race `migrate:fresh` on the shared MySQL test DB and produce spurious "table already exists" failures.
- **Do NOT run `composer analyze` or `composer lint:fix`.** Both abort on pre-existing config breakage in this repo (PHPStan: "extension.neon included multiple times"; Pint: removed fixers). Use `php -l` for PHP syntax checks.
- **Frontend gates are `npx eslint` and `npx vite build`.** `bun` is not on PATH — use `npx`. Do **not** gate on `npx tsc` — the repo has many pre-existing `tsc` errors and `vite build` does not typecheck.
- **Do NOT run `bun run docs:sync` / `node scripts/sync-docs.mjs`.** It does `rm -rf src/docs/content` then copies `docs-kit/content` over it, which would delete `src/docs/content/features/leave.md` (present only in the live copy) and 28 lines of `projects.md`. Docs edits in this plan are applied to both files by hand instead.
- **Money/pagination conventions are untouched** by this plan. The roster picker stays unpaginated — a CLAUDE.md-sanctioned exception (bounded picker list, server-capped at `per_page=200`).

## File Structure

| File | Change | Responsibility |
| --- | --- | --- |
| `backend/app/Http/Controllers/Api/V1/EmployeeController.php` | Modify | Validate the new `roles[]` param |
| `backend/app/Services/EmployeeService.php` | Modify | Normalise `role`/`roles` into one `whereIn` filter |
| `backend/tests/Feature/Employee/EmployeeOptionsTest.php` | Modify | Cover `roles[]` selection, role passthrough, rejection |
| `backend/tests/Feature/Project/ProjectAssignmentTest.php` | Modify | Repair the class (missing feature-flag seed) + pin manager-on-roster |
| `src/types/employee.ts` | Modify | Add `roles?: EmployeeRole[]` to `EmployeeOptionsParams` |
| `src/services/employeesGateway.ts` | Modify | Widen the param cast so arrays survive |
| `src/services/employeesGateway.test.ts` | Create | Pin the `roles` param name |
| `src/hooks/useEmployees.ts` | Modify | Accept `EmployeeRole \| EmployeeRole[]` |
| `src/pages/admin/projects/ProjectForm.tsx` | Modify | The feature: roles, relabel, role badges |
| `src/pages/admin/projects/ProjectDetail.tsx` | Modify | Relabel the detail-page row |
| `src/docs/content/features/projects.md` | Modify | Live docs, AR + EN |
| `docs-kit/content/features/projects.md` | Modify | Authoring source — port page so a future sync doesn't regress it |

---

### Task 1: Backend — `roles[]` filter on `/employees/options`

**Files:**
- Modify: `backend/app/Http/Controllers/Api/V1/EmployeeController.php:60-73`
- Modify: `backend/app/Services/EmployeeService.php:86-119`
- Test: `backend/tests/Feature/Employee/EmployeeOptionsTest.php`

**Interfaces:**
- Consumes: nothing from earlier tasks.
- Produces: `GET /api/v1/employees/options?roles[]=user&roles[]=manager&status=active` → the standard `{ data, meta }` envelope of `EmployeeOptionResource` rows, each carrying `id`, `employee_code`, `display_name`, `full_name_en`, `full_name_ar`, `status`, `role`. Task 3 consumes this.

**Context:** `EmployeeOptionResource` already emits `role` via `whenLoaded('user')`, and `EmployeeService::options()` already does `Employee::query()->with('user')`, so `role` is populated on every row today. No resource change is needed anywhere in this plan.

- [ ] **Step 1: Write the failing tests**

Append these four methods to `backend/tests/Feature/Employee/EmployeeOptionsTest.php`, immediately before the closing `}` of the class. The existing `setUp()` already provides `$this->admin`, `$this->managerUser`, `$this->managerEmployee`, `$this->engineerInScope`, `$this->engineerOutOfScope`, `$this->engineerWithoutLogin`, and the `makeUser()` / `as()` helpers — use them, do not re-create them.

```php
    /**
     * The project roster picker asks for engineers and managers in one
     * call. Admins and accountants must stay out of that list.
     */
    public function test_roles_array_selects_engineers_and_managers(): void
    {
        $adminEmployee = Employee::factory()->create([
            'user_id' => $this->makeUser('admin')->id,
        ]);
        $accountantEmployee = Employee::factory()->create([
            'user_id' => $this->makeUser('accountant')->id,
        ]);

        $ids = collect(
            $this->as($this->admin)
                ->getJson('/api/v1/employees/options?roles[]=user&roles[]=manager&status=active')
                ->assertStatus(200)
                ->json('data')
        )->pluck('id')->all();

        $this->assertContains($this->engineerInScope->id, $ids);
        $this->assertContains($this->engineerOutOfScope->id, $ids);
        $this->assertContains($this->managerEmployee->id, $ids);

        $this->assertNotContains($adminEmployee->id, $ids);
        $this->assertNotContains($accountantEmployee->id, $ids);
        $this->assertNotContains($this->engineerWithoutLogin->id, $ids);
    }

    /**
     * A manager staffs their project from the whole firm, so the
     * multi-role list must be as wide for them as it is for an admin.
     */
    public function test_roles_array_is_unscoped_for_a_manager(): void
    {
        $ids = collect(
            $this->as($this->managerUser)
                ->getJson('/api/v1/employees/options?roles[]=user&roles[]=manager&status=active')
                ->assertStatus(200)
                ->json('data')
        )->pluck('id')->all();

        $this->assertContains($this->engineerOutOfScope->id, $ids);
        $this->assertContains($this->managerEmployee->id, $ids);
    }

    /**
     * The frontend renders an Engineer/Manager badge per row, so each row
     * has to say which role it is.
     */
    public function test_roles_array_rows_carry_their_role(): void
    {
        $rows = collect(
            $this->as($this->admin)
                ->getJson('/api/v1/employees/options?roles[]=user&roles[]=manager&status=active')
                ->assertStatus(200)
                ->json('data')
        )->keyBy('id');

        $this->assertSame('manager', $rows[$this->managerEmployee->id]['role']);
        $this->assertSame('user', $rows[$this->engineerInScope->id]['role']);
    }

    public function test_invalid_role_inside_roles_array_is_rejected(): void
    {
        $this->as($this->admin)
            ->getJson('/api/v1/employees/options?roles[]=user&roles[]=superuser')
            ->assertStatus(422);
    }
```

- [ ] **Step 2: Run the tests to verify they fail**

```bash
cd backend && DB_DATABASE=rigid_erp_test vendor/bin/phpunit tests/Feature/Employee/EmployeeOptionsTest.php
```

Expected: **exactly 2 of the 4 new tests fail**, and the 9 pre-existing tests still pass (`Tests: 13, Failures: 2`).

- `test_roles_array_selects_engineers_and_managers` — **FAILS**. `$request->validate()` silently ignores the unrecognised `roles` key, so no role filter is applied and the endpoint returns every active employee. The `assertNotContains` lines for the admin, the accountant, and the login-less employee are what break.
- `test_invalid_role_inside_roles_array_is_rejected` — **FAILS** with "Expected response status code [422] but received 200", because nothing validates `roles.*` yet.
- `test_roles_array_is_unscoped_for_a_manager` — **passes already**. It only asserts presence, and an unfiltered list is a superset. It becomes meaningful once the filter exists.
- `test_roles_array_rows_carry_their_role` — **passes already**. `EmployeeOptionResource` emits `role` today. It pins that the frontend badges have data to read.

Do not try to make those last two fail. Two genuinely-red tests plus two pins is the intended state here.

- [ ] **Step 3: Validate the new param in the controller**

In `backend/app/Http/Controllers/Api/V1/EmployeeController.php`, replace the `$filters = $request->validate([...]);` block inside `options()` with:

```php
        $filters = $request->validate([
            'role' => ['nullable', 'string', 'in:user,manager,admin,accountant'],
            'roles' => ['nullable', 'array'],
            'roles.*' => ['string', 'in:user,manager,admin,accountant'],
            'status' => ['nullable', 'string', 'in:active,inactive,terminated'],
            'search' => ['nullable', 'string', 'max:255'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:200'],
        ]);
```

Then add this paragraph to the method's docblock, directly above the `Must be registered BEFORE the apiResource route` line:

```php
     * Accepts either a single `role` or a `roles[]` array — the project
     * roster picker asks for engineers and managers in one call. `roles`
     * wins when both are supplied.
     *
```

- [ ] **Step 4: Normalise both spellings in the service**

In `backend/app/Services/EmployeeService.php`, inside `options()`, replace this block:

```php
        $query->when(
            $filters['role'] ?? null,
            fn (Builder $q, string $role) => $q->whereHas(
                'user',
                fn (Builder $u) => $u->where('users.role', $role),
            ),
        );
```

with:

```php
        // One code path for both spellings: `roles[]` is what the project
        // roster picker sends (engineers + managers in one call), `role`
        // is the older single-value form still used by the project-manager
        // and leave-balance pickers. `roles` wins when both are present.
        // An empty `roles[]` applies no role filter, same as omitting it.
        $roles = $filters['roles'] ?? (isset($filters['role']) ? [$filters['role']] : null);

        $query->when(
            $roles,
            fn (Builder $q, array $roles) => $q->whereHas(
                'user',
                fn (Builder $u) => $u->whereIn('users.role', $roles),
            ),
        );
```

Also update the method's `@param` docblock line from:

```php
     * @param  array{role?: string, status?: string, search?: string, per_page?: int}  $filters
```

to:

```php
     * @param  array{role?: string, roles?: array<int, string>, status?: string, search?: string, per_page?: int}  $filters
```

And change the docblock sentence `` `role` is matched against the linked user account, so employees with no login never appear `` to `` `role`/`roles` are matched against the linked user account, so employees with no login never appear ``.

- [ ] **Step 5: Check PHP syntax**

```bash
cd backend && php -l app/Http/Controllers/Api/V1/EmployeeController.php && php -l app/Services/EmployeeService.php
```

Expected: `No syntax errors detected` for both files.

- [ ] **Step 6: Run the tests to verify they pass**

```bash
cd backend && DB_DATABASE=rigid_erp_test vendor/bin/phpunit tests/Feature/Employee/EmployeeOptionsTest.php
```

Expected: `OK (13 tests, ...)` — the 9 original tests plus the 4 new ones. `test_role_filter_selects_managers` passing is the regression guard that the single-`role` form still works.

- [ ] **Step 7: Verify no other caller of the options endpoint regressed**

```bash
cd backend && DB_DATABASE=rigid_erp_test vendor/bin/phpunit tests/Feature/Project/AccountantOptionsTest.php tests/Feature/Employee
```

Expected: OK, no failures.

- [ ] **Step 8: Commit**

```bash
git add backend/app/Http/Controllers/Api/V1/EmployeeController.php backend/app/Services/EmployeeService.php backend/tests/Feature/Employee/EmployeeOptionsTest.php
git commit -m "feat(employees): accept a roles[] filter on /employees/options"
```

---

### Task 2: Backend — repair `ProjectAssignmentTest` and pin manager-on-roster

**Files:**
- Modify: `backend/tests/Feature/Project/ProjectAssignmentTest.php:1-30` (imports + `setUp`)
- Modify: `backend/tests/Feature/Project/ProjectAssignmentTest.php` (append one test)

**Interfaces:**
- Consumes: nothing from Task 1.
- Produces: nothing consumed by later tasks. This task exists to prove the backend genuinely persists a manager onto `project_employee`, which is the assumption Task 4's UI change rests on.

**Context — read before starting:** all 9 tests in this class currently fail with HTTP 503. It is the **only** class in `tests/Feature/Project/` that does not seed `FeatureFlagSeeder`, and the `feature:` middleware is fail-closed, so every request 503s. This is pre-existing breakage, not something this feature caused. Fixing it is in scope because we cannot add a meaningful test to a class where every request 503s.

- [ ] **Step 1: Confirm the pre-existing failure**

```bash
cd backend && DB_DATABASE=rigid_erp_test vendor/bin/phpunit tests/Feature/Project/ProjectAssignmentTest.php
```

Expected: `FAILURES! Tests: 9, Assertions: 9, Failures: 9.` — every failure of the form "Expected response status code [200] but received 503". Record this; it is the baseline.

- [ ] **Step 2: Seed the feature flags**

In `backend/tests/Feature/Project/ProjectAssignmentTest.php`, add this import after `use App\Models\User;`:

```php
use Database\Seeders\FeatureFlagSeeder;
```

Then in `setUp()`, add the seed call immediately after `parent::setUp();`:

```php
    protected function setUp(): void
    {
        parent::setUp();

        // The `feature:projects` middleware is fail-closed, so without the
        // flag rows every request in this class 503s. Matches every other
        // class in tests/Feature/Project.
        $this->seed(FeatureFlagSeeder::class);

        $this->admin = User::create([
```

- [ ] **Step 3: Run to verify the class is green**

```bash
cd backend && DB_DATABASE=rigid_erp_test vendor/bin/phpunit tests/Feature/Project/ProjectAssignmentTest.php
```

Expected: `OK (9 tests, ...)`. All 9 previously-503 tests now pass.

- [ ] **Step 4: Add the manager-on-roster test**

Append this method to `ProjectAssignmentTest`, immediately before the closing `}` of the class. `$this->otherManagerEmployee` is deliberately the project's PM so that `$this->managerEmployee` is asserted as a plain `member` — that keeps this test independent of the separate `lead`-pivot rule already covered by `test_pm_employee_in_roster_gets_lead_role`.

```php
    /**
     * A manager may be staffed onto a project's roster alongside
     * engineers — the roster is what task assignment and RACI draw from,
     * so a manager who is not on it cannot own a task on the project.
     *
     * This pins behaviour the request layer already allows
     * (`SyncProjectMembersRequest` validates ids, not roles). It guards
     * against a future role restriction being added there.
     */
    public function test_a_manager_can_be_staffed_onto_the_roster(): void
    {
        $project = Project::factory()->create([
            'project_manager_id' => $this->otherManagerEmployee->id,
        ]);

        $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->putJson("/api/v1/projects/{$project->id}/members", [
                'employee_ids' => [$this->managerEmployee->id, $this->engineerEmployee->id],
            ])->assertStatus(200);

        $this->assertDatabaseCount('project_employee', 2);
        $this->assertDatabaseHas('project_employee', [
            'project_id' => $project->id,
            'employee_id' => $this->managerEmployee->id,
            'role' => 'member',
        ]);
        $this->assertDatabaseHas('project_employee', [
            'project_id' => $project->id,
            'employee_id' => $this->engineerEmployee->id,
            'role' => 'member',
        ]);
    }
```

- [ ] **Step 5: Run to verify**

```bash
cd backend && DB_DATABASE=rigid_erp_test vendor/bin/phpunit tests/Feature/Project/ProjectAssignmentTest.php
```

Expected: `OK (10 tests, ...)`.

**This new test passes on its first run — that is correct, not a mistake.** The backend already accepts any employee id, so there is no red phase. Do not change production code to force a failure. If it *fails*, something in `SyncProjectMembersRequest` or `ProjectService::syncMembers` restricts roles and the spec's core assumption is wrong — stop and report that rather than working around it.

- [ ] **Step 6: Run the whole project suite for collateral damage**

```bash
cd backend && DB_DATABASE=rigid_erp_test vendor/bin/phpunit tests/Feature/Project
```

Expected: OK. If `ProjectManagerScopingTest` fails, check whether it seeds `FeatureFlagSeeder` — it does, so any failure there is unrelated to this change; report it rather than fixing it here.

- [ ] **Step 7: Commit**

```bash
git add backend/tests/Feature/Project/ProjectAssignmentTest.php
git commit -m "test(projects): seed feature flags and pin manager-on-roster sync"
```

---

### Task 3: Frontend plumbing — types, gateway, hook

**Files:**
- Modify: `src/types/employee.ts:139-146`
- Modify: `src/services/employeesGateway.ts:8-15,57-64`
- Create: `src/services/employeesGateway.test.ts`
- Modify: `src/hooks/useEmployees.ts:34-39,54-74`

**Interfaces:**
- Consumes: the `roles[]` param from Task 1.
- Produces: `useEmployeeOptions(role: EmployeeRole | EmployeeRole[], enabled = true)` returning a TanStack Query result whose `data` is `EmployeeOptionListResponse` (`{ data: EmployeeOption[]; meta: {...} }`). `EmployeeOption` already includes `role?: EmployeeRole | null`. Task 4 consumes this.

**Context:** `laravelGetPaginated` already expands array params into `roles[]=user&roles[]=manager` — see `appendParams` at `src/integrations/laravel/client.ts:149-159`, and the `LaravelGetParams` index signature at `:141-143` already permits `string[]`. The only blocker is the narrower cast inside `getEmployeeOptions`. (Note: the comment in `reportingGateway.ts:80-83` claiming the params helper is scalar-only is stale — ignore it, do not copy that hand-rolled pattern.)

- [ ] **Step 1: Add `roles` to the params type**

In `src/types/employee.ts`, replace the `EmployeeOptionsParams` interface with:

```ts
/** Query string params accepted by `GET /api/v1/employees/options`. */
export interface EmployeeOptionsParams {
  role?: EmployeeRole;
  /**
   * Multi-role variant, serialized as `roles[]=user&roles[]=manager`.
   * Takes precedence over `role` server-side. Used by the project roster
   * picker, which offers engineers and managers as one list.
   */
  roles?: EmployeeRole[];
  status?: EmployeeStatus;
  search?: string;
  page?: number;
  per_page?: number;
}
```

- [ ] **Step 2: Widen the gateway cast**

In `src/services/employeesGateway.ts`, add `LaravelGetParams` to the type-only import from the client. The file currently imports the functions as a value import at lines 8-15; add a separate type import directly beneath it:

```ts
import type { LaravelGetParams } from '@/integrations/laravel/client';
```

Then replace the body of `getEmployeeOptions`:

```ts
export async function getEmployeeOptions(
  params: EmployeeOptionsParams = {},
): Promise<EmployeeOptionListResponse> {
  // `LaravelGetParams` (not the scalar-only Record used by the other
  // getters) so `roles: ['user','manager']` survives as `roles[]=…`.
  return laravelGetPaginated<EmployeeOption>(
    '/employees/options',
    params as LaravelGetParams,
  );
}
```

- [ ] **Step 3: Write the gateway test**

Create `src/services/employeesGateway.test.ts`. The mock must list every client function this module imports, or the module fails to load:

```ts
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { laravelGetPaginated } from '@/integrations/laravel/client';
import { getEmployeeOptions } from './employeesGateway';

vi.mock('@/integrations/laravel/client', () => ({
  laravelDelete: vi.fn(),
  laravelGet: vi.fn(),
  laravelGetPaginated: vi.fn(),
  laravelPost: vi.fn(),
  laravelPut: vi.fn(),
  laravelUpload: vi.fn(),
}));

describe('employeesGateway.getEmployeeOptions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(laravelGetPaginated).mockResolvedValue({
      data: [],
      meta: { page: 1, per_page: 200, total: 0, last_page: 1 },
    });
  });

  it('forwards a multi-role filter as a roles array', async () => {
    await getEmployeeOptions({ roles: ['user', 'manager'], status: 'active', per_page: 200 });

    expect(laravelGetPaginated).toHaveBeenCalledWith('/employees/options', {
      roles: ['user', 'manager'],
      status: 'active',
      per_page: 200,
    });
  });

  it('still forwards the single-role filter unchanged', async () => {
    await getEmployeeOptions({ role: 'manager', status: 'active', per_page: 200 });

    expect(laravelGetPaginated).toHaveBeenCalledWith('/employees/options', {
      role: 'manager',
      status: 'active',
      per_page: 200,
    });
  });
});
```

- [ ] **Step 4: Run the test to verify it passes**

```bash
npx vitest run src/services/employeesGateway.test.ts
```

Expected: 2 passed. (Both pass immediately — they characterise the gateway contract and pin the param name against typos; the widened cast in Step 2 is what makes the array type-legal.)

- [ ] **Step 5: Teach the hook to take an array**

In `src/hooks/useEmployees.ts`, add `EmployeeOptionsParams` to the existing type import block (lines 34-39), giving:

```ts
import type {
  EmployeeCreatePayload,
  EmployeeListParams,
  EmployeeOptionsParams,
  EmployeeRole,
  EmployeeUpdatePayload,
} from '@/types/employee';
```

Then replace `useEmployeeOptions` and its docblock:

```ts
/**
 * Employees with a login of the given role (or any of the given roles),
 * for picker dropdowns.
 *
 * Backed by `/employees/options`, NOT `/employees` — the list endpoint
 * narrows managers to their own reports, which left a PM staffing a
 * project from an empty dropdown. Options is company-wide for admins
 * and managers alike and returns name + code + role only.
 *
 * Pass an array to get several roles in one request — the project roster
 * picker asks for `['user', 'manager']`.
 *
 * Pagination is exempt here per CLAUDE.md (bounded picker list,
 * hard-capped at per_page=200 server-side).
 */
export function useEmployeeOptions(
  role: EmployeeRole | EmployeeRole[],
  enabled = true,
) {
  const params: EmployeeOptionsParams = Array.isArray(role)
    ? { roles: role, status: 'active', per_page: 200 }
    : { role, status: 'active', per_page: 200 };

  return useQuery({
    queryKey: [...EMPLOYEES_KEY, 'options', params],
    queryFn: () => getEmployeeOptions(params),
    staleTime: 5 * 60 * 1000,
    enabled,
  });
}
```

`useManagerCandidates` directly below it keeps calling `useEmployeeOptions('manager', enabled)` — leave it exactly as it is.

- [ ] **Step 6: Lint the touched files**

```bash
npx eslint src/types/employee.ts src/services/employeesGateway.ts src/services/employeesGateway.test.ts src/hooks/useEmployees.ts
```

Expected: no output (clean).

- [ ] **Step 7: Verify existing single-role callers still build**

```bash
npx vite build
```

Expected: build succeeds. `LeaveBalancesAdmin.tsx` (three single-role calls) and `ProjectForm.tsx` (`useManagerCandidates`) are the callers that must keep compiling.

- [ ] **Step 8: Commit**

```bash
git add src/types/employee.ts src/services/employeesGateway.ts src/services/employeesGateway.test.ts src/hooks/useEmployees.ts
git commit -m "feat(employees): support multi-role employee option queries"
```

---

### Task 4: Frontend — the roster picker

**Files:**
- Modify: `src/pages/admin/projects/ProjectForm.tsx` — imports (~line 82), new module constant (~line 87), roster query (lines 130-136), options memo (lines 154-170), the card (lines 801-827), the picker component (lines 1194-1309)

**Interfaces:**
- Consumes: `useEmployeeOptions(role: EmployeeRole | EmployeeRole[], enabled?)` from Task 3; `EmployeeOption.role?: EmployeeRole | null` from `src/types/employee.ts`; `useProjectMembers(id)` whose `data.data` is `Employee[]` carrying `user?: { id, email, role } | null`.
- Produces: nothing consumed by later tasks.

- [ ] **Step 1: Import the role type and add the roles constant**

In `src/pages/admin/projects/ProjectForm.tsx`, add this type import directly after the `./projectFormSchema` import block that ends at line 82:

```ts
import type { EmployeeRole } from '@/types/employee';
```

Then add this constant directly below the existing `NONE_VALUE` constant (line 87):

```ts
/**
 * Login roles that may be staffed onto a project's team. Managers are
 * pickable because a manager can be made responsible for a task on the
 * project — task assignment and RACI both draw from this roster.
 * Module-level so the query params object stays referentially stable.
 */
const ROSTER_ROLES: EmployeeRole[] = ['user', 'manager'];
```

- [ ] **Step 2: Point the query at both roles**

Replace lines 130-136 (the comment block plus the `engineersQuery` line):

```ts
  // Roster multiselect — engineers *and* managers: `roles` restricts the
  // list to employees whose linked user account has one of those roles,
  // which also excludes employees with no login at all (the backend
  // filter is a whereHas on the user relation). `/employees/options` is
  // used rather than `/employees` because the latter narrows a manager to
  // their own reports, which left the PM with an empty roster picker.
  const rosterQuery = useEmployeeOptions(ROSTER_ROLES);
```

- [ ] **Step 3: Carry the role through the options memo**

This references `RosterOption`, which Step 5 declares further down the same file — TypeScript hoists type declarations, so the order is fine, but don't run a build until Step 5 is done too.

Replace the `engineerOptions` memo at lines 154-170 with:

```ts
  // Rosters saved before this picker existed can hold people the options
  // call doesn't return (an admin marked as lead, say). Merge those rows
  // into the options so their chips still render and stay removable —
  // without this they'd vanish from the UI but silently survive the next
  // roster sync. `/projects/{id}/members` nests the login under `user`,
  // so the role comes from a different place than for candidates.
  const rosterOptions = useMemo<RosterOption[]>(() => {
    const candidates = (rosterQuery.data?.data ?? []).map(e => ({
      id: e.id,
      display_name: e.display_name,
      employee_code: e.employee_code,
      role: e.role ?? null,
    }));
    const candidateIds = new Set(candidates.map(e => e.id));
    const assignedButNotCandidates = (existingMembers?.data ?? [])
      .filter(m => !candidateIds.has(m.id))
      .map(m => ({
        id: m.id,
        display_name: m.display_name,
        employee_code: m.employee_code,
        role: m.user?.role ?? null,
      }));
    return [...candidates, ...assignedButNotCandidates];
  }, [rosterQuery.data, existingMembers]);
```

- [ ] **Step 4: Relabel the card and swap in the renamed picker**

Replace the whole `Assigned engineers` card at lines 801-827 with:

```tsx
        {/* Assigned team — visible for both admins and the project's
            manager. Saved separately via PUT /members. */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Assigned team</CardTitle>
            <CardDescription>
              Engineers and managers on this project's team. Only assigned
              members can log hours against the project. The list shows active
              employees with an engineer or manager login account — admins and
              accountants are not listed.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Controller
              control={control}
              name="assigned_employee_ids"
              render={({ field }) => (
                <TeamMultiSelect
                  value={field.value}
                  onChange={field.onChange}
                  options={rosterOptions}
                  loading={rosterQuery.isLoading}
                />
              )}
            />
          </CardContent>
        </Card>
```

- [ ] **Step 5: Rewrite the picker component with role badges**

Replace everything from `/** What the roster picker needs to label and submit a choice. */` (line 1194) through the closing `}` of `EngineerMultiSelect` (line 1309) with:

```tsx
/** What the roster picker needs to label and submit a choice. */
type RosterOption = {
  id: string;
  display_name: string;
  employee_code: string;
  /** Linked login role; null when unknown (legacy roster rows). */
  role?: EmployeeRole | null;
};

/**
 * Human label for a roster member's login role. Returns null for an
 * unknown role so the caller renders no badge rather than a guess.
 */
function roleLabel(role?: EmployeeRole | null): string | null {
  switch (role) {
    case 'user':
      return 'Engineer';
    case 'manager':
      return 'Manager';
    case 'admin':
      return 'Admin';
    case 'accountant':
      return 'Accountant';
    default:
      return null;
  }
}

/**
 * Multi-select picker for the project team roster — engineers and
 * managers, each tagged with its role.
 *
 * Bounded list (the parent caps `per_page=200` on the backing query)
 * so this is intentionally NOT paginated — search-as-you-type filtering
 * is enough at the team scale we're targeting. If the candidate list
 * ever grows past that we'd swap this for a paginated server-side
 * search; until then keeping everything client-side avoids a round-trip
 * on every keystroke.
 */
function TeamMultiSelect({
  value,
  onChange,
  options,
  loading,
}: {
  value: string[];
  onChange: (ids: string[]) => void;
  options: RosterOption[];
  loading: boolean;
}) {
  const [open, setOpen] = useState(false);

  const selectedSet = new Set(value);
  const selectedOptions = options.filter(opt => selectedSet.has(opt.id));

  const toggle = (id: string) => {
    if (selectedSet.has(id)) {
      onChange(value.filter(v => v !== id));
    } else {
      onChange([...value, id]);
    }
  };

  const remove = (id: string) => {
    onChange(value.filter(v => v !== id));
  };

  return (
    <div className="space-y-3">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="outline"
            role="combobox"
            aria-expanded={open}
            className="w-full justify-between"
            disabled={loading}
          >
            {value.length === 0
              ? 'Select team members…'
              : `${value.length} member${value.length === 1 ? '' : 's'} selected`}
            <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
          <Command>
            <CommandInput placeholder="Search team members…" />
            <CommandList>
              <CommandEmpty>No team members found.</CommandEmpty>
              <CommandGroup>
                {options.map(option => {
                  const isSelected = selectedSet.has(option.id);
                  const label = roleLabel(option.role);
                  return (
                    <CommandItem
                      key={option.id}
                      value={`${option.display_name} ${option.employee_code}`}
                      onSelect={() => toggle(option.id)}
                    >
                      <Check
                        className={cn(
                          'mr-2 h-4 w-4',
                          isSelected ? 'opacity-100' : 'opacity-0',
                        )}
                      />
                      <span className="flex-1">{option.display_name}</span>
                      {label && (
                        <Badge
                          variant="outline"
                          className="ml-2 shrink-0 px-1.5 py-0 text-[10px] font-normal"
                        >
                          {label}
                        </Badge>
                      )}
                      <span className="ml-2 text-xs text-muted-foreground">
                        {option.employee_code}
                      </span>
                    </CommandItem>
                  );
                })}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>

      {selectedOptions.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {selectedOptions.map(opt => {
            const label = roleLabel(opt.role);
            return (
              <Badge key={opt.id} variant="secondary" className="gap-1 pr-1">
                {opt.display_name}
                {label && (
                  <span className="ml-1 text-[10px] uppercase opacity-70">
                    {label}
                  </span>
                )}
                <button
                  type="button"
                  aria-label={`Remove ${opt.display_name}`}
                  onClick={() => remove(opt.id)}
                  className="ml-1 rounded-sm p-0.5 hover:bg-muted-foreground/20"
                >
                  <X className="h-3 w-3" />
                </button>
              </Badge>
            );
          })}
        </div>
      )}
    </div>
  );
}
```

Note the chip uses a plain `<span>` for the role hint, not a nested `<Badge>` — matching the existing `lead` hint style on the project detail page.

- [ ] **Step 6: Confirm no stale identifiers remain**

```bash
grep -n "engineersQuery\|engineerOptions\|EngineerMultiSelect\|EngineerOption" src/pages/admin/projects/ProjectForm.tsx
```

Expected: no output. Any hit means a rename was missed.

- [ ] **Step 7: Lint and build**

```bash
npx eslint src/pages/admin/projects/ProjectForm.tsx && npx vite build
```

Expected: eslint clean, build succeeds.

- [ ] **Step 8: Manual verification in the running app**

Start the app (`npx vite` for the frontend, `php artisan serve` from `backend/`), then as an **admin**:
1. Open `/admin/projects/new` — the card reads "Assigned team", the trigger reads "Select team members…".
2. Open the dropdown — engineers show an `Engineer` badge, managers show a `Manager` badge, and admins/accountants are absent.
3. In devtools → Network, confirm the options request URL is `…/employees/options?roles[]=user&roles[]=manager&status=active&per_page=200`. This is the one check that the array actually reaches the wire.
4. Pick one manager plus one engineer, save, reopen the edit page — both chips are still there with their badges.
5. Resize to 375 px — the trigger, chips and badges wrap without overflow.

Then as a **manager** on `/manager/projects/new` and `/manager/projects/:id/edit`, repeat steps 1-4.

Finally, open a task on the project you just saved and confirm the assigned manager appears in the assignee / RACI picker.

- [ ] **Step 9: Commit**

```bash
git add src/pages/admin/projects/ProjectForm.tsx
git commit -m "feat(projects): allow managers on a project's assigned team"
```

---

### Task 5: Detail-page label and documentation

**Files:**
- Modify: `src/pages/admin/projects/ProjectDetail.tsx:389,407`
- Modify: `src/docs/content/features/projects.md` (AR lines 33-38 and 71; EN lines 129-135 and 172)
- Modify: `docs-kit/content/features/projects.md`

**Interfaces:**
- Consumes: nothing. Copy-only changes.
- Produces: nothing.

**Context — the docs situation, read this first.** `docs-kit/content/` is the authoring source and `src/docs/content/` is the rendered copy; `node scripts/sync-docs.mjs` (`bun run docs:sync`) regenerates the latter by deleting it and copying the former. The two have drifted: `src/docs/content/features/projects.md` carries 28 lines the kit lacks (the picker paragraph and the "When a manager creates a project" section, in both languages), and `src/docs/content/features/leave.md` exists only in the rendered copy. **Do not run the sync script** — it would delete both. Edit the two `projects.md` files by hand so they end up consistent. `leave.md` is pre-existing drift outside this plan's scope; leave it alone.

- [ ] **Step 1: Relabel the project detail row**

In `src/pages/admin/projects/ProjectDetail.tsx`, change line 389 from:

```tsx
                  <DetailRow label={`Assigned engineers (${project.assigned_employees?.length ?? 0})`}>
```

to:

```tsx
                  <DetailRow label={`Assigned team (${project.assigned_employees?.length ?? 0})`}>
```

and line 407 from:

```tsx
                      <span className="text-muted-foreground">No engineers assigned yet.</span>
```

to:

```tsx
                      <span className="text-muted-foreground">No team members assigned yet.</span>
```

Leave the `pivot_role === 'lead'` badge logic at lines 394-402 untouched.

- [ ] **Step 2: Update the Arabic docs block**

In `src/docs/content/features/projects.md`, replace lines 33-38 (the `> قائمة **Assigned engineers** …` blockquote) with:

```markdown
> قائمة **Assigned team** بتعرض الموظفين النشطين اللي عندهم حساب دخول بدور **مهندس (user)**
> أو **مدير (manager)**، وكل صف بيوضّح دوره. الأدمن والمحاسبين مش بيظهروا فيها، وكمان الموظفين
> اللي لسه من غير حساب دخول — لازم تعمل للموظف حساب من صفحة الموظفين الأول عشان يقدر يتخصص
> للمشروع ويسجّل ساعات.
>
> المديرين بيظهروا في القائمة عشان تقدر تخلّي مدير مسؤول عن مهمة في المشروع — تخصيص المهام
> و RACI بيقروا من فريق المشروع، فالمدير لازم يكون في الفريق الأول.
>
> القائمة دي بتبقى على مستوى الشركة كلها للأدمن وللمدير — المدير بيختار فريق مشروعه من أي
> مهندس أو مدير، مش بس اللي تابعينه إداريًا (بعكس صفحة الموظفين اللي بتفضل متقيّدة بنطاقه).
```

Then change line 71 from:

```markdown
والفريق (مدير المشروع والمهندسين المخصصين).
```

to:

```markdown
والفريق (مدير المشروع وأعضاء الفريق المخصصين).
```

- [ ] **Step 3: Update the English docs block**

In the same file, replace lines 129-135 (the `> The **Assigned engineers** picker …` blockquote) with:

```markdown
> The **Assigned team** picker lists active employees who have a login account with the
> **engineer (user)** or **manager** role, and tags each row with its role. Admins and
> accountants never appear there, and neither do employees without a login — create the
> account from the Employees page first so they can be put on the roster and log hours.
>
> Managers appear in the list so a manager can be made responsible for a task on the
> project: task assignment and RACI both draw from the project team, so a manager has to be
> on the team first.
>
> That list is company-wide for admins and managers alike: a manager staffs their project
> from any engineer or manager in the firm, not only their own direct reports (the Employees
> page stays scoped).
```

Then change line 172 from:

```markdown
(project manager and assigned engineers).
```

to:

```markdown
(project manager and assigned team).
```

- [ ] **Step 4: Bring the authoring kit in line**

Copy the now-current page over the kit source so a future `docs:sync` cannot regress it:

```bash
cp src/docs/content/features/projects.md docs-kit/content/features/projects.md
```

- [ ] **Step 5: Verify the two copies match and nothing else drifted**

```bash
diff docs-kit/content/features/projects.md src/docs/content/features/projects.md && echo "projects.md in sync"
diff -rq docs-kit/content src/docs/content
```

Expected: `projects.md in sync`, and the only remaining `diff -rq` line is `Only in src/docs/content/features: leave.md` (the pre-existing drift left deliberately).

- [ ] **Step 6: Confirm no stale copy remains in the app**

```bash
grep -rn "Assigned engineers" src/ docs-kit/
```

Expected: no output.

- [ ] **Step 7: Lint and build**

```bash
npx eslint src/pages/admin/projects/ProjectDetail.tsx && npx vite build
```

Expected: eslint clean, build succeeds.

- [ ] **Step 8: Manual check of the docs page**

Open `/docs` in the running app, switch to the Projects feature page, and confirm the rewritten paragraph renders in both Arabic and English, with RTL intact for the Arabic block.

- [ ] **Step 9: Commit**

```bash
git add src/pages/admin/projects/ProjectDetail.tsx src/docs/content/features/projects.md docs-kit/content/features/projects.md
git commit -m "docs(projects): describe the assigned team as engineers and managers"
```

---

## Final verification

- [ ] **Backend suite for the touched areas**

```bash
cd backend && DB_DATABASE=rigid_erp_test vendor/bin/phpunit tests/Feature/Employee tests/Feature/Project
```

Expected: OK. `ProjectAssignmentTest` reports 10 tests (was 9, all failing).

- [ ] **Frontend gates**

```bash
npx eslint . && npx vitest run && npx vite build
```

Expected: eslint clean, vitest passes, build succeeds.

- [ ] **End-to-end behaviour**

A manager staffed onto a project from `/manager/projects/:id/edit` appears as a selectable assignee on that project's tasks, and can log hours against the project.

## Known consequences to report, not fix

State these in the hand-off summary — they follow from roster membership and are intended:

- A manager on a roster can log hours against that project (`TimesheetService.php:562` gates timesheet rows on the assigned-project set).
- A manager on a roster enters the visible-employee scope of that project's accountant (`AccountantScopeService.php:52`) and of any manager who manages the project (`ManagerScopeService`).
- If the project's PM is also picked into the roster, their pivot row is written with `role='lead'` — existing `ProjectService::syncMembers` behaviour, now reachable for managers.
- `src/docs/content/features/leave.md` exists only in the rendered docs copy, so `bun run docs:sync` would delete it. Pre-existing; flagged for a separate fix.
- Docs screenshots still show the old "Assigned engineers" label. Re-shooting them is a follow-up.
