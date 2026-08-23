# Manager Scope Revert Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Revoke manager admin-equivalence across the whole application and redefine a manager's reach as "engineers assigned to projects they lead, plus themselves" — dropping the HR reporting tree.

**Architecture:** The equivalence grant is a single branch inside `User::hasRole()`. Rather than flip it first and spend the plan in a red tree, every policy and controller that currently leans on `isAdmin()` for manager access is first rewritten to state its manager rule explicitly (`hasExactRole('admin')` plus an explicit, scoped manager branch). Each such task flips only its own module's tests, so the suite is green after every task. The final task deletes the now-load-bearing-nothing equivalence branch, which flips the route-middleware layer — `role:admin` groups stop admitting managers, which the route comments already say is the intent.

**Tech Stack:** Laravel 12 (PHP 8.2+), PHPUnit, MySQL 8, JWT (`tymon/jwt-auth`), React 18 + TypeScript + Vite, TanStack Query.

## Global Constraints

- A manager's reach is **engineers on projects the manager leads, plus themselves**. HR direct reports (`employees.manager_id`) are NOT part of the reach. `Project::scopeManagedBy()` (the `project_manager` pivot) is the source of truth for "leads".
- **Two fixture gotchas that will silently break tests.** Both are load-bearing for every task below:
  1. `projects.project_manager_id` is a **legacy mirror column**, not the source of truth. `Project::scopeManagedBy()` matches on the `project_manager` *pivot* (`whereHas('managers', …)`). Existing fixtures such as `TimesheetReviewListTest::setUp()` set only `project_manager_id` — those projects are invisible to `scopeManagedBy` and their tests will fail confusingly. Always attach via `$project->managers()->attach($employeeId)`.
  2. `project_employee.assigned_at` is a `date` column that is **NOT NULL with no default**. A bare `$project->employees()->attach($id)` throws a constraint violation. Always pass the pivot payload:
     ```php
     $project->employees()->attach($employeeId, [
         'role'        => 'member',
         'assigned_at' => now()->toDateString(),
     ]);
     ```
- `isManager()` and `hasExactRole('manager')` are already equivalent today (the grant only maps manager→admin, never admin→manager). Either reads correctly; the tasks below use `hasExactRole('manager')` where the point is "the dormant literal-role branch goes live" and `isManager()` inside policies.
- Managers must not regain blanket admin access. Use `User::hasExactRole('admin')` for literal-admin checks and an explicit `isManager()` branch for scoped manager access.
- Never check `$user->role === 'admin'` inline in a controller — enforce via policy or `role:` middleware (CLAUDE.md, API conventions).
- Every list endpoint paginates via `ApiResponse::paginated()`; every list UI uses `DataTablePagination`.
- Money is integer piasters. Pay is literal-admin only inside Time Tracking (`TimesheetPolicy::viewSalary` / `viewAnySalary`) — do not widen these while touching the policy.
- Tests: happy path + role denial + validation failure per endpoint.
- Backend tests run from `backend/`: `php artisan test --filter=<Name>`. The first invocation in a run takes ~90s (migrations); subsequent tests are ~0.1s each.
- `./vendor/bin/pint` and `./vendor/bin/phpstan` **fail to start on their own configs** repo-wide (unknown fixers / duplicated larastan neon). This is pre-existing. Do not treat their failure as a regression and do not "fix" them in this plan.
- Frontend typecheck `npx tsc --noEmit -p tsconfig.app.json` has a **pre-existing baseline of 57 error lines**. Compare the count before and after; do not expect zero.
- Frontend build check: `npx vite build` must succeed (`bun run build` is `vite build`).

---

## File Structure

**Backend — modified:**

- `app/Services/ManagerScopeService.php` — the single definition of a manager's employee reach. Narrowed to managed projects + self. Every module scopes managers through this.
- `app/Models/User.php` — `hasRole()` loses the admin-equivalence branch (final task).
- `app/Policies/TimesheetPolicy.php` — manager branches restored, scoped via `ManagerScopeService`.
- `app/Policies/ProjectPolicy.php`, `TaskPolicy.php`, `EmployeePolicy.php`, `LeaveRequestPolicy.php`, `UserPolicy.php` — explicit manager branches replacing folded `isAdmin()` calls.
- `app/Http/Controllers/Api/V1/TimesheetController.php` — the four dormant `isManager() && ! isAdmin()` guards become live and correct.
- `routes/api.php` — audit only; expected to need few or no edits.

**Backend — new:**

- `tests/Feature/ManagerScope/ManagerScopeServiceTest.php` — unit-level coverage of the reach definition, so every downstream module can trust one contract.

**Frontend — modified:**

- `src/components/admin/AdminRouteGuard.tsx` — manager-allowed route lists.
- `src/components/layout/ManagementShell.tsx` — sidebar entries a manager no longer has.

**Docs — modified:**

- `CLAUDE.md` — the "Managers are admin-equivalent" section is rewritten.
- `src/docs/content/general/roles-and-access.md` + `docs-kit/content/general/roles-and-access.md` — access matrix (AR + EN). **`docs:sync` copies docs-kit OVER the live tree**, so both copies must be updated or a future sync reverts the page.

---

### Task 1: Narrow the manager reach to managed projects

**Files:**
- Modify: `backend/app/Services/ManagerScopeService.php:30-56`
- Test: `backend/tests/Feature/ManagerScope/ManagerScopeServiceTest.php` (create)

**Interfaces:**
- Consumes: `Project::scopeManagedBy(string $employeeId)`, the `project_employee` and `project_manager` pivots.
- Produces: `ManagerScopeService::scopedEmployeeIds(User $user): array<int, string>` — unchanged signature, narrowed semantics. Every later task depends on this returning managed-project members + self and NOT HR direct reports.

- [ ] **Step 1: Write the failing test**

Create `backend/tests/Feature/ManagerScope/ManagerScopeServiceTest.php`:

```php
<?php

namespace Tests\Feature\ManagerScope;

use App\Models\Employee;
use App\Models\User;
use App\Services\ManagerScopeService;
use Database\Seeders\FeatureFlagSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

/**
 * The manager reach contract every module scopes through: engineers on
 * projects the manager leads, plus the manager themselves. HR direct
 * reports are deliberately NOT included.
 */
class ManagerScopeServiceTest extends TestCase
{
    use RefreshDatabase;

    private ManagerScopeService $service;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(FeatureFlagSeeder::class);
        $this->service = app(ManagerScopeService::class);
    }

    public function test_reach_includes_engineers_on_managed_projects_and_self(): void
    {
        $managerUser = User::create([
            'name' => 'PM', 'email' => 'pm@regd.test',
            'password' => Hash::make('password'), 'role' => 'manager',
        ]);
        $manager = Employee::factory()->create(['user_id' => $managerUser->id]);

        $onProject = Employee::factory()->create();
        $project = \App\Models\Project::factory()->create();
        $project->managers()->attach($manager->id);
        $project->employees()->attach($onProject->id, [
            'role' => 'member', 'assigned_at' => now()->toDateString(),
        ]);

        $reach = $this->service->scopedEmployeeIds($managerUser);

        $this->assertContains($manager->id, $reach);
        $this->assertContains($onProject->id, $reach);
    }

    public function test_reach_excludes_hr_direct_reports_not_on_a_managed_project(): void
    {
        $managerUser = User::create([
            'name' => 'PM', 'email' => 'pm2@regd.test',
            'password' => Hash::make('password'), 'role' => 'manager',
        ]);
        $manager = Employee::factory()->create(['user_id' => $managerUser->id]);

        // Reports to the manager on the org chart, but on none of their projects.
        $directReport = Employee::factory()->create(['manager_id' => $manager->id]);

        $reach = $this->service->scopedEmployeeIds($managerUser);

        $this->assertNotContains($directReport->id, $reach);
        $this->assertContains($manager->id, $reach);
    }

    public function test_reach_excludes_engineers_on_projects_the_manager_only_belongs_to(): void
    {
        $managerUser = User::create([
            'name' => 'PM', 'email' => 'pm3@regd.test',
            'password' => Hash::make('password'), 'role' => 'manager',
        ]);
        $manager = Employee::factory()->create(['user_id' => $managerUser->id]);

        // Manager is a *member* of this project, not one of its managers.
        $other = Employee::factory()->create();
        $project = \App\Models\Project::factory()->create();
        $pivot = ['role' => 'member', 'assigned_at' => now()->toDateString()];
        $project->employees()->attach($manager->id, $pivot);
        $project->employees()->attach($other->id, $pivot);

        $reach = $this->service->scopedEmployeeIds($managerUser);

        $this->assertNotContains($other->id, $reach);
    }

    public function test_user_without_an_employee_row_has_empty_reach(): void
    {
        $accountant = User::create([
            'name' => 'Acc', 'email' => 'acc@regd.test',
            'password' => Hash::make('password'), 'role' => 'accountant',
        ]);

        $this->assertSame([], $this->service->scopedEmployeeIds($accountant));
    }
}
```

- [ ] **Step 2: Run test to verify it fails**

Run from `backend/`: `php artisan test --filter=ManagerScopeServiceTest`

Expected: `test_reach_excludes_hr_direct_reports_not_on_a_managed_project` FAILS — the direct report is currently included via `$employee->directReports()`. The other three should already pass.

- [ ] **Step 3: Drop direct reports from the reach**

Replace the body of `scopedEmployeeIds()` in `backend/app/Services/ManagerScopeService.php`:

```php
    public function scopedEmployeeIds(User $user): array
    {
        $employee = $user->employee;
        if (! $employee) {
            return [];
        }

        $managedProjectIds = Project::query()
            ->managedBy($employee->id)
            ->pluck('id');

        $memberIds = $managedProjectIds->isEmpty()
            ? collect()
            : DB::table('project_employee')
                ->whereIn('project_id', $managedProjectIds->all())
                ->pluck('employee_id');

        return $memberIds
            ->push($employee->id)
            ->filter()
            ->unique()
            ->values()
            ->all();
    }
```

Update the class docblock — the reach is now two bullets, not three:

```php
/**
 * Resolves the set of employees a manager is allowed to see data for.
 *
 * A manager's reach is the union of:
 *   - their own employee row,
 *   - engineers in the `project_employee` pivot for projects they lead
 *     (the `project_manager` pivot, via Project::scopeManagedBy).
 *
 * HR direct reports (`employees.manager_id`) are deliberately NOT part of
 * the reach: a manager's authority here follows project leadership, not the
 * org chart. Centralised so timesheets, tasks, and reporting scope a
 * manager identically.
 */
```

- [ ] **Step 4: Run test to verify it passes**

Run: `php artisan test --filter=ManagerScopeServiceTest`
Expected: PASS, 4 tests.

- [ ] **Step 5: Check for callers that assumed direct reports**

Run: `grep -rn "scopedEmployeeIds\|directReports" backend/app backend/tests`

Expected callers: `TimesheetController` (4 sites, all currently dormant), `ManagerScopeService` itself. If `directReports()` is now unused outside `Employee`, leave the relation in place — the Employees module still uses it for the org chart.

- [ ] **Step 6: Commit**

```bash
git add backend/app/Services/ManagerScopeService.php backend/tests/Feature/ManagerScope/ManagerScopeServiceTest.php
git commit -m "feat(scope): narrow manager reach to managed projects only

Drops HR direct reports from ManagerScopeService. A manager's authority
now follows project leadership, not the org chart.

Co-Authored-By: Claude Opus 5 (1M context) <noreply@anthropic.com>"
```

---

### Task 2: Restore the manager matrix in TimesheetPolicy

**Files:**
- Modify: `backend/app/Policies/TimesheetPolicy.php`
- Test: `backend/tests/Feature/Timesheets/SalaryPreviewTest.php:125-160` (existing, flips), `backend/tests/Feature/Timesheets/TimesheetReviewListTest.php` (existing, flips), `backend/tests/Feature/Timesheets/ManagerTimesheetScopeTest.php` (create)

**Interfaces:**
- Consumes: `ManagerScopeService::scopedEmployeeIds()` from Task 1.
- Produces: `TimesheetPolicy` with an injected `ManagerScopeService`, and a private `inManagerReach(User $user, Timesheet $timesheet): bool` helper that later tasks' policies mirror.

The target matrix — the pre-grant shape from commit `595d1b3`, with "reports" re-pointed to managed projects:

| | viewAny | view | update | submit | approve/reject | salary |
|---|---|---|---|---|---|---|
| admin | ✅ | ✅ | ✅ (if editable) | own | ✅ (never own) | ✅ |
| manager | ✅ | self + reach | ❌ | own | ✅ reach only, never own | ❌ |
| user | ✅ own | own | own (if editable) | own | ❌ | ❌ |

- [ ] **Step 1: Write the failing test**

Create `backend/tests/Feature/Timesheets/ManagerTimesheetScopeTest.php`:

```php
<?php

namespace Tests\Feature\Timesheets;

use App\Enums\TimesheetStatus;
use App\Models\Employee;
use App\Models\Project;
use App\Models\Timesheet;
use App\Models\User;
use Database\Seeders\FeatureFlagSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;
use Tymon\JWTAuth\Facades\JWTAuth;

/**
 * A manager reaches timesheets for engineers on projects they lead, and
 * nobody else. Replaces the admin-equivalent behaviour where a manager
 * could open any timesheet in the firm.
 */
class ManagerTimesheetScopeTest extends TestCase
{
    use RefreshDatabase;

    private User $managerUser;
    private Employee $manager;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(FeatureFlagSeeder::class);

        $this->managerUser = User::create([
            'name' => 'PM', 'email' => 'pm@regd.test',
            'password' => Hash::make('password'), 'role' => 'manager',
        ]);
        $this->manager = Employee::factory()->create(['user_id' => $this->managerUser->id]);
    }

    public function test_manager_opens_a_timesheet_for_an_engineer_on_a_led_project(): void
    {
        $engineer = Employee::factory()->create();
        $this->staffLedProject($engineer);

        $timesheet = $this->makeTimesheet($engineer);
        $token = JWTAuth::fromUser($this->managerUser);

        $this->withHeaders(['Authorization' => "Bearer {$token}"])
            ->getJson("/api/v1/timesheets/{$timesheet->id}")
            ->assertStatus(200)
            ->assertJsonPath('data.id', $timesheet->id);
    }

    public function test_manager_cannot_open_a_timesheet_for_an_unrelated_engineer(): void
    {
        $outsider = Employee::factory()->create();
        $timesheet = $this->makeTimesheet($outsider);
        $token = JWTAuth::fromUser($this->managerUser);

        $this->withHeaders(['Authorization' => "Bearer {$token}"])
            ->getJson("/api/v1/timesheets/{$timesheet->id}")
            ->assertStatus(403);
    }

    /**
     * MUST use a Draft sheet. `BulkSaveEntriesRequest::authorize()` gates on
     * `can('update')`, and `TimesheetPolicy::update()` bails on any
     * non-editable sheet BEFORE reaching the role branch — a Submitted
     * fixture would 403 for the wrong reason and pass without the fix,
     * proving nothing about manager scoping.
     */
    public function test_manager_cannot_edit_another_engineers_draft_timesheet(): void
    {
        $engineer = Employee::factory()->create();
        $this->staffLedProject($engineer);

        $timesheet = $this->makeTimesheet($engineer, TimesheetStatus::Draft);
        $token = JWTAuth::fromUser($this->managerUser);

        $this->withHeaders(['Authorization' => "Bearer {$token}"])
            ->postJson("/api/v1/timesheets/{$timesheet->id}/entries/bulk", ['rows' => []])
            ->assertStatus(403);
    }

    /**
     * Guards the test above: the engineer CAN edit their own draft, so a
     * 403 there really is about the manager, not about editability.
     */
    public function test_engineer_can_still_edit_their_own_draft(): void
    {
        $engineerUser = User::create([
            'name' => 'Eng', 'email' => 'eng@regd.test',
            'password' => Hash::make('password'), 'role' => 'user',
        ]);
        $engineer = Employee::factory()->create(['user_id' => $engineerUser->id]);

        $timesheet = $this->makeTimesheet($engineer, TimesheetStatus::Draft);
        $token = JWTAuth::fromUser($engineerUser);

        $this->withHeaders(['Authorization' => "Bearer {$token}"])
            ->postJson("/api/v1/timesheets/{$timesheet->id}/entries/bulk", ['rows' => []])
            ->assertStatus(200);
    }

    public function test_list_shows_only_engineers_on_led_projects(): void
    {
        $engineer = Employee::factory()->create();
        $this->staffLedProject($engineer);
        $this->makeTimesheet($engineer);

        $outsider = Employee::factory()->create();
        $this->makeTimesheet($outsider);

        $token = JWTAuth::fromUser($this->managerUser);
        $response = $this->withHeaders(['Authorization' => "Bearer {$token}"])
            ->getJson('/api/v1/timesheets');

        $response->assertStatus(200);
        $employeeIds = collect($response->json('data'))->pluck('employee_id')->all();

        $this->assertContains($engineer->id, $employeeIds);
        $this->assertNotContains($outsider->id, $employeeIds);
    }

    /**
     * Put the engineer on a project this manager LEADS. Uses the
     * `project_manager` pivot — setting `projects.project_manager_id` is
     * not enough, `scopeManagedBy` does not look at the legacy column.
     */
    private function staffLedProject(Employee $engineer): Project
    {
        $project = Project::factory()->create();
        $project->managers()->attach($this->manager->id);
        $project->employees()->attach($engineer->id, [
            'role' => 'member', 'assigned_at' => now()->toDateString(),
        ]);

        return $project;
    }

    private function makeTimesheet(
        Employee $employee,
        TimesheetStatus $status = TimesheetStatus::Submitted,
    ): Timesheet {
        return Timesheet::create([
            'employee_id' => $employee->id,
            'week_start_date' => '2026-04-05',
            'week_end_date' => '2026-04-11',
            'month' => 4, 'year' => 2026,
            'status' => $status->value,
            'total_hours' => 8, 'total_overtime' => 0,
        ]);
    }
}
```

- [ ] **Step 2: Run test to verify it fails**

Run: `php artisan test --filter=ManagerTimesheetScopeTest`

Expected failures — these three prove the scoping is absent:
- `test_manager_cannot_open_a_timesheet_for_an_unrelated_engineer` — FAILS with 200, not 403
- `test_manager_cannot_edit_another_engineers_draft_timesheet` — FAILS with 200
- `test_list_shows_only_engineers_on_led_projects` — FAILS, outsider present

Expected to pass already: `test_manager_opens_a_timesheet_for_an_engineer_on_a_led_project` and `test_engineer_can_still_edit_their_own_draft`. If either of those two fails, the fixture is wrong — fix it before touching the policy, or you will be debugging the wrong thing.

- [ ] **Step 3: Rewrite the policy with explicit manager branches**

In `backend/app/Policies/TimesheetPolicy.php`, add the constructor and helper, and replace `view`, `update`, `delete`, `approve`. Note `isInReportingTree()` is deleted — the reach is now project-based.

```php
    public function __construct(
        private readonly \App\Services\ManagerScopeService $managerScope,
    ) {
    }

    public function view(User $user, Timesheet $timesheet): bool
    {
        if ($user->hasExactRole('admin')) {
            return true;
        }

        if ($this->ownsTimesheet($user, $timesheet)) {
            return true;
        }

        return $user->isManager() && $this->inManagerReach($user, $timesheet);
    }

    public function update(User $user, Timesheet $timesheet): bool
    {
        if (! $timesheet->isEditable()) {
            return false;
        }

        // Reviewers never edit someone else's hours — only admins and the
        // owning engineer can. A manager reviews, approves, or sends back.
        if ($user->hasExactRole('admin')) {
            return true;
        }

        return $this->ownsTimesheet($user, $timesheet);
    }

    public function delete(User $user, Timesheet $timesheet): bool
    {
        if ($timesheet->status !== TimesheetStatus::Draft) {
            return false;
        }

        return $user->hasExactRole('admin') || $this->ownsTimesheet($user, $timesheet);
    }

    public function approve(User $user, Timesheet $timesheet): bool
    {
        // No self-approval, ever — the customer's process requires a
        // second pair of eyes. Sits outside the role branches so it binds
        // admins and managers alike.
        if ($this->ownsTimesheet($user, $timesheet)) {
            return false;
        }

        if ($user->hasExactRole('admin')) {
            return true;
        }

        return $user->isManager() && $this->inManagerReach($user, $timesheet);
    }

    /** The timesheet's employee is on a project this manager leads. */
    private function inManagerReach(User $user, Timesheet $timesheet): bool
    {
        return in_array(
            $timesheet->employee_id,
            $this->managerScope->scopedEmployeeIds($user),
            true,
        );
    }
```

Delete the now-unused `isInReportingTree()` method and its `Employee` import if nothing else in the file uses them.

Replace the class docblock matrix with the target table above, and state that manager access is project-led reach via `ManagerScopeService`, with `viewSalary`/`viewAnySalary` staying literal-admin-only.

- [ ] **Step 4: Run test to verify it passes**

Run: `php artisan test --filter=ManagerTimesheetScopeTest`
Expected: PASS, 4 tests.

- [ ] **Step 5: Fix the two existing tests this flips**

`tests/Feature/Timesheets/SalaryPreviewTest.php` — `test_manager_reads_detail_but_not_salary_for_an_unrelated_employee` asserts the manager gets **200** on an unrelated employee's detail. That is exactly what this task removes. Rename it and flip the detail assertion:

```php
    /**
     * A manager has no reach over an employee on none of their projects:
     * detail and salary both close. (Before the scope revert the detail
     * opened, because managers were admin-equivalent.)
     */
    public function test_manager_reads_neither_detail_nor_salary_for_an_unrelated_employee(): void
    {
        // ...unchanged setup...

        $this->withHeaders(['Authorization' => "Bearer {$token}"])
            ->getJson("/api/v1/timesheets/{$timesheet->id}")
            ->assertStatus(403);

        $this->withHeaders(['Authorization' => "Bearer {$token}"])
            ->getJson("/api/v1/timesheets/{$timesheet->id}/salary")
            ->assertStatus(403);
    }
```

`tests/Feature/Timesheets/TimesheetReviewListTest.php` — `test_manager_sees_every_employees_timesheets` asserts the opposite of the new rule. Rename it to `test_manager_sees_timesheets_for_engineers_on_led_projects` and assert the outsider is absent.

**Its `setUp()` needs a fixture fix first, or every test in the file fails.** At `:45-47` it builds the managed project with only the legacy mirror column:

```php
$this->managedProject = Project::factory()->create([
    'project_manager_id' => $this->managerEmployee->id,   // legacy mirror — invisible to scopeManagedBy
]);
```

Add the pivot attachment, which is what `scopeManagedBy` actually reads:

```php
$this->managedProject = Project::factory()->create([
    'project_manager_id' => $this->managerEmployee->id,
]);
$this->managedProject->managers()->attach($this->managerEmployee->id);
```

The other three tests in the file (project filter, date range, search) all rely on the manager seeing `$this->teamMember`, so they pass once the pivot is attached — `teamMember` is already attached to `managedProject` at `:54-57` with the correct pivot payload.

- [ ] **Step 6: Run the whole Timesheets suite**

Run: `php artisan test tests/Feature/Timesheets`
Expected: all green. If `AutoOvertimeSplitTest` or `TaskAllocationTest` fail, they authenticate a manager against an unrelated engineer — attach the fixture engineer to a led project in their `setUp()`.

- [ ] **Step 7: Commit**

```bash
git add backend/app/Policies/TimesheetPolicy.php backend/tests/Feature/Timesheets
git commit -m "feat(timesheets): scope manager access to led projects

Restores the pre-grant manager matrix with reach re-pointed from the HR
reporting tree to project leadership. Managers no longer edit others'
timesheets.

Co-Authored-By: Claude Opus 5 (1M context) <noreply@anthropic.com>"
```

---

### Task 3: Activate the manager scoping in TimesheetController

> **Scope reduced during execution.** Task 2 already fixed the `index()` guard at `:75` — the brief's own mandated list test was unsatisfiable without it, so the change landed in commit `1cc1bd1` rather than here. **Three guards remain.** Do not re-do `index()`; read it and match its style.

**Files:**
- Modify: `backend/app/Http/Controllers/Api/V1/TimesheetController.php` — the guards in `summary()`, `exportExcel()`, `exportPdf()` (was `:293`, `:402`, `:428`; line numbers have shifted, find them by the `isManager() && ! $user->isAdmin()` pattern), plus the stale docblocks noted in Step 4
- Test: `backend/tests/Feature/Timesheets/ManagerTimesheetScopeTest.php` (extend)

**Interfaces:**
- Consumes: `ManagerScopeService::scopedEmployeeIds()` (Task 1), `TimesheetPolicy` (Task 2).
- Produces: no new signatures. The three remaining guards change from `$user->isManager() && ! $user->isAdmin()` to match whatever `index()` now uses.

Rationale: `isAdmin()` is `true` for managers today, so `isManager() && ! isAdmin()` is permanently `false` — the scoping is dead code. Making it live now is not cosmetic: the Task 2 review found that while `GET /timesheets/{id}` correctly 403s a manager for an out-of-reach engineer, that same manager can still pull the engineer's hours wholesale through the monthly summary or the Excel/PDF export. **These three are a live authorization bypass around the restriction Task 2 just enforced**, not merely dormant code. That is why this task follows Task 2 immediately.

- [ ] **Step 1: Write the failing test**

Append to `ManagerTimesheetScopeTest`:

```php
    public function test_monthly_summary_is_scoped_to_led_projects(): void
    {
        $engineer = Employee::factory()->create();
        $this->staffLedProject($engineer);

        $outsider = Employee::factory()->create();

        $token = JWTAuth::fromUser($this->managerUser);
        $response = $this->withHeaders(['Authorization' => "Bearer {$token}"])
            ->getJson('/api/v1/timesheets/summary/2026/4');

        $response->assertStatus(200);
        $names = collect($response->json('data'))->pluck('employee_name')->all();

        $this->assertNotContains($outsider->display_name, $names);
    }

    /**
     * Smoke coverage for the two export surfaces. Asserting scoping inside a
     * generated .xlsx / .pdf is not worth the machinery, so this only proves
     * a scoped manager is not locked OUT of their own exports. The scoping
     * itself is proven by the summary test above plus the Step 3 requirement
     * that all three call sites be character-identical.
     */
    public function test_manager_can_still_reach_the_export_surfaces(): void
    {
        $engineer = Employee::factory()->create();
        $this->staffLedProject($engineer);

        $token = JWTAuth::fromUser($this->managerUser);

        $this->withHeaders(['Authorization' => "Bearer {$token}"])
            ->get('/api/v1/timesheets/export/excel/2026/4')
            ->assertStatus(200);

        $this->withHeaders(['Authorization' => "Bearer {$token}"])
            ->get('/api/v1/timesheets/export/pdf/2026/4')
            ->assertStatus(200);
    }
```

- [ ] **Step 2: Run test to verify it fails**

Run: `php artisan test --filter=test_monthly_summary_is_scoped_to_led_projects`
Expected: FAIL — the outsider appears, because the scoping branch never fires.

`test_manager_can_still_reach_the_export_surfaces` is expected to PASS already; it is a regression guard, not a red test.

- [ ] **Step 3: Make the three remaining guards live**

`index()` was already fixed in Task 2 (commit `1cc1bd1`) — leave it alone. In `backend/app/Http/Controllers/Api/V1/TimesheetController.php`, find the three surviving `$user->isManager() && ! $user->isAdmin()` occurrences in `summary()`, `exportExcel()`, and `exportPdf()`. Each becomes:

```php
        $employeeIds = $user->hasExactRole('manager')
            ? $this->managerScopedEmployeeIds($user)
            : null;
```

**All three must be character-identical to each other**, and the role predicate must match whatever `index()` already uses — read `index()` first and copy its predicate exactly. Three call sites drifting apart is how the bypass this task closes got introduced in the first place.

Then fix the stale prose in the same file, which the Task 2 review flagged:
- the `managerScopedEmployeeIds()` docblock still says "their HR direct reports", which Task 1 removed
- the docblock above `summary()` still describes reach as applying across "list + summary + exports" in a way that was untrue until this task lands

- [ ] **Step 4: Run tests to verify they pass**

Run: `php artisan test tests/Feature/Timesheets`
Expected: all green.

Then confirm no guard was missed:

Run: `grep -n "isManager() && ! \$user->isAdmin()" backend/app/Http/Controllers/Api/V1/TimesheetController.php`
Expected: no output. Any remaining hit is a call site you skipped.

- [ ] **Step 5: Commit**

```bash
git add backend/app/Http/Controllers/Api/V1/TimesheetController.php backend/tests/Feature/Timesheets
git commit -m "feat(timesheets): activate dormant manager scoping on list, summary, exports

Co-Authored-By: Claude Opus 5 (1M context) <noreply@anthropic.com>"
```

---

### Task 4: Sweep the remaining policies

**Files:**
- Modify: `backend/app/Policies/ProjectPolicy.php` (10 `isAdmin()` sites), `TaskPolicy.php` (7), `EmployeePolicy.php` (9), `UserPolicy.php` (8), `LeaveRequestPolicy.php` (3), `ProjectPaymentPolicy.php` (4), `InvoicePolicy.php` (3), `ProjectAttachmentPolicy.php` (2), `ProjectAttachmentDeletionRequestPolicy.php` (4), `EmployeeLeaveBalancePolicy.php` (4), `ClientPolicy.php` (4), `BankAccountPolicy.php` (5), and the reference-data policies (`DepartmentPolicy`, `CurrencyPolicy`, `CountryPolicy`, `PositionPolicy`, `NonBillableCategoryPolicy`, `LeaveTypePolicy`, `EmployeeTypePolicy`, `PublicHolidayPolicy`, `ProjectStatusPolicy`, `ProjectKindPolicy`, `ServicePolicy`, `TaskStatusPolicy` — 3 each)
- Test: the existing suites listed in Step 1

**Interfaces:**
- Consumes: `ManagerScopeService::scopedEmployeeIds()` (Task 1); the `inManagerReach` shape established in Task 2.
- Produces: no new public signatures.

> **SCOPE NARROWED during execution — read this before starting.**
>
> The original task converted all ~24 policies. That is unnecessary churn. For any policy where a manager should have **no** access, `isAdmin()` already reaches the correct end state once Task 6 makes `hasRole()` literal — rewriting it to `hasExactRole('admin')` first changes nothing about where the code lands, it only adds ~18 files of diff. The plan even notes that after Task 6 the two methods are identical.
>
> **This task now covers only the five policies that need an explicit, scoped manager branch** — the ones where a manager keeps narrowed access and `isAdmin()` alone cannot express it:
>
> | Policy | `isAdmin()` sites | Manager keeps |
> |---|---|---|
> | `ProjectPolicy` | 10 | projects they lead |
> | `EmployeePolicy` | 9 | employees in their reach |
> | `TaskPolicy` | 7 | tasks on projects they lead |
> | `LeaveRequestPolicy` | 3 | reviewer set (already via `ManagerScopeService`) |
> | `EmployeeLeaveBalancePolicy` | 4 | balances in their reach |
>
> Everything in categories 1 and 3 below (reference data, finance, `UserPolicy`) is **deliberately left for Task 6** to flip via the `hasRole()` change, where their tests are updated together. That is a larger Task 6 fallout, but it is mechanical "manager loses admin settings" test flips rather than 18 files of no-op renaming.
>
> Still one commit per policy — a reviewer must be able to reject the `EmployeePolicy` change without rejecting the `TaskPolicy` one.

For each policy, the decision per `isAdmin()` call is one of three:

1. **Reference data / settings** (currencies, countries, departments, positions, statuses, kinds, services, leave types, employee types, public holidays, non-billable categories) — managers lose write access; these are admin settings. Change `isAdmin()` → `hasExactRole('admin')`. Read abilities (`viewAny`/`view`) usually stay open to all authenticated roles; check each.
2. **Module data with a manager stake** (Project, Task, Employee, LeaveRequest) — managers keep scoped access. Change `isAdmin()` → `hasExactRole('admin')` and add an explicit manager branch narrowed by `ManagerScopeService` or `Project::scopeManagedBy`.
3. **Finance** (ProjectPayment, Invoice, BankAccount) — managers were excluded pre-grant (see FEAT-007 note in `routes/api.php:415-418`). Change `isAdmin()` → `hasExactRole('admin')`.

- [ ] **Step 1: Establish the current baseline**

Run: `php artisan test 2>&1 | tail -20`

Record the pass/fail counts. This is the reference point — every subsequent step should shrink failures, never grow them.

- [ ] **Step 2: Enumerate the decisions**

Run: `grep -rn "isAdmin()" backend/app/Policies`

For each hit write the category (1/2/3 above) next to it in a scratch list. Where the intent is unclear, check `routes/api.php` for the matching route group — the middleware there already encodes the pre-grant intent (`role:admin` vs `role:admin,manager`) and is authoritative.

- [ ] **Step 3: Convert the reference-data policies (category 1)**

These are mechanical. For each of the 12 reference-data policies, replace `$user->isAdmin()` with `$user->hasExactRole('admin')` in every write ability (`create`, `update`, `delete`, `reorder`). Example, `backend/app/Policies/CurrencyPolicy.php`:

```php
    public function create(User $user): bool
    {
        return $user->hasExactRole('admin');
    }
```

- [ ] **Step 4: Run the affected suites**

Run: `php artisan test tests/Feature/Admin tests/Feature/WorkRules`
Expected: green, or failures only in tests that authenticate a manager against an admin-settings endpoint — those flip to `assertStatus(403)`.

- [ ] **Step 5: Commit the reference-data conversion**

```bash
git add backend/app/Policies backend/tests
git commit -m "feat(policies): reference-data writes become literal-admin only

Co-Authored-By: Claude Opus 5 (1M context) <noreply@anthropic.com>"
```

- [ ] **Step 6: Convert ProjectPolicy (category 2)**

`ProjectPolicy` already has a manager concept — check for an existing `managedBy` branch before adding one. The rule: a manager sees and updates projects they lead, and creates new ones (they auto-become PM). Replace each `isAdmin()`:

```php
    public function view(User $user, Project $project): bool
    {
        if ($user->hasExactRole('admin')) {
            return true;
        }

        if ($user->isManager()) {
            return $project->managers()
                ->where('employees.id', $user->employee?->id)
                ->exists();
        }

        // Engineers see projects they're assigned to.
        return $project->employees()
            ->where('employees.id', $user->employee?->id)
            ->exists();
    }
```

Apply the same shape to `update` and `delete`. Leave `create` open to admin + manager (`StoreProjectRequest` already requires `manager_ids` for literal admins only — do not change that).

- [ ] **Step 7: Run the project suite**

Run: `php artisan test tests/Feature/Project`
Expected: green. `ProjectManagerScopingTest` is the one to read closely — it may already assert the target behaviour.

- [ ] **Step 8: Commit ProjectPolicy**

```bash
git add backend/app/Policies/ProjectPolicy.php backend/tests/Feature/Project
git commit -m "feat(projects): scope manager project access to led projects

Co-Authored-By: Claude Opus 5 (1M context) <noreply@anthropic.com>"
```

- [ ] **Step 9: Convert EmployeePolicy**

Manager branch — reuse the reach service rather than re-deriving it:

```php
    public function view(User $user, Employee $employee): bool
    {
        if ($user->hasExactRole('admin')) {
            return true;
        }

        if ($user->employee?->id === $employee->id) {
            return true;
        }

        return $user->isManager() && in_array(
            $employee->id,
            $this->managerScope->scopedEmployeeIds($user),
            true,
        );
    }
```

Inject `ManagerScopeService` via the constructor, as in Task 2. Run `php artisan test tests/Feature/Employee` — `EmployeeScopeTest` already attaches a project member and is the closest existing coverage. Commit.

- [ ] **Step 10: Convert TaskPolicy**

Scope by the task's project rather than the employee set — a manager's authority over a task follows the project it belongs to:

```php
    public function view(User $user, Task $task): bool
    {
        if ($user->hasExactRole('admin')) {
            return true;
        }

        if ($user->isManager()) {
            return Project::query()
                ->whereKey($task->project_id)
                ->managedBy($user->employee?->id)
                ->exists();
        }

        return $task->assignments()
            ->where('employee_id', $user->employee?->id)
            ->exists();
    }
```

Run `php artisan test tests/Feature/Task`. `TaskControllerTest::setUp()` already builds a `managedProject` / `otherProject` pair — confirm it attaches managers via the pivot, not `project_manager_id`, and fix it if not. Commit.

- [ ] **Step 11: Convert LeaveRequestPolicy — read before writing**

The leave module wired its reviewer set deliberately against `ManagerScopeService` (see the "live ManagerScopeService reviewers" design in the Phase 4 leave work). Read `backend/app/Policies/LeaveRequestPolicy.php` and `tests/Feature/Leave/` in full first. If the policy already routes through `ManagerScopeService`, Task 1 has *already* narrowed leave reviewers as a side effect — in that case the only change here is `isAdmin()` → `hasExactRole('admin')`, and the work is confirming the leave suite still passes with the narrowed reach.

Run `php artisan test tests/Feature/Leave`. Commit.

- [ ] **Step 12: Convert UserPolicy and the finance policies (category 3)**

`UserPolicy`, `ProjectPaymentPolicy`, `InvoicePolicy`, `BankAccountPolicy` — managers were excluded from all of these pre-grant (`routes/api.php:415-418` records the FEAT-007 decision for invoicing). Every `isAdmin()` becomes `hasExactRole('admin')` with no manager branch added.

Run `php artisan test tests/Feature/ProjectPayment tests/Feature/Accountant tests/Feature/Admin`. Commit.

---

### Task 5: Frontend route guards and sidebar

**Files:**
- Modify: `src/components/admin/AdminRouteGuard.tsx`, `src/components/layout/ManagementShell.tsx`
- Test: manual, plus `npx vite build`

**Interfaces:**
- Consumes: the backend role matrix from Tasks 2-4. The frontend `user.role` is already the literal stored role — there is no admin-equivalence aliasing on the client, so most guards are already correct.

- [ ] **Step 1: Find manager-allowed routes that must close**

Run: `grep -n "allowedRoles" src/App.tsx | grep manager`

Cross-check each against the backend: any route whose endpoint is now literal-admin-only must drop `'manager'` from `allowedRoles`, otherwise the page renders and then errors on a 403 — which violates the "no infinite spinners, explicit error states" rule in CLAUDE.md.

- [ ] **Step 2: Remove the sidebar entries a manager no longer has**

In `src/components/layout/ManagementShell.tsx`, gate the settings/admin entries a manager lost behind `user?.role === 'admin'`. Follow the existing pattern in that file rather than inventing a new one.

- [ ] **Step 3: Verify the build**

Run: `npx tsc --noEmit -p tsconfig.app.json 2>&1 | wc -l`
Expected: **57** (the pre-existing baseline — not zero).

Run: `npx vite build`
Expected: `✓ built in ~30s`.

- [ ] **Step 4: Commit**

```bash
git add src
git commit -m "feat(ui): close manager routes and sidebar entries that are now admin-only

Co-Authored-By: Claude Opus 5 (1M context) <noreply@anthropic.com>"
```

---

### Task 6: Revoke the grant

**Files:**
- Modify: `backend/app/Models/User.php:150-157`
- Test: `backend/tests/Feature/ManagerScope/AdminEquivalenceRevokedTest.php` (create)

**Interfaces:**
- Consumes: everything above. By this point no policy or controller depends on `hasRole('admin')` returning `true` for a manager.
- Produces: `User::hasRole()` with literal semantics. `isAdmin()` is `false` for managers from here on.

This is the task that flips the **route middleware** layer: `role:admin` groups stop admitting managers. Per the comments already in `routes/api.php`, that is the intent for project-status admin, project admin, leave admin balances, leave report export, the `/admin` prefix, task-statuses admin, and payroll admin.

- [ ] **Step 1: Write the failing test**

Create `backend/tests/Feature/ManagerScope/AdminEquivalenceRevokedTest.php`:

```php
<?php

namespace Tests\Feature\ManagerScope;

use App\Models\Employee;
use App\Models\User;
use Database\Seeders\FeatureFlagSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;
use Tymon\JWTAuth\Facades\JWTAuth;

/**
 * Managers are no longer admin-equivalent. `hasRole('admin')` is literal,
 * so `role:admin` route groups exclude them.
 */
class AdminEquivalenceRevokedTest extends TestCase
{
    use RefreshDatabase;

    public function test_manager_does_not_satisfy_the_admin_role_check(): void
    {
        $manager = User::create([
            'name' => 'PM', 'email' => 'pm@regd.test',
            'password' => Hash::make('password'), 'role' => 'manager',
        ]);

        $this->assertFalse($manager->hasRole('admin'));
        $this->assertFalse($manager->isAdmin());
        $this->assertTrue($manager->isManager());
    }

    public function test_manager_is_blocked_from_an_admin_only_route_group(): void
    {
        $managerUser = User::create([
            'name' => 'PM', 'email' => 'pm2@regd.test',
            'password' => Hash::make('password'), 'role' => 'manager',
        ]);
        Employee::factory()->create(['user_id' => $managerUser->id]);
        $this->seed(FeatureFlagSeeder::class);

        $token = JWTAuth::fromUser($managerUser);

        $this->withHeaders(['Authorization' => "Bearer {$token}"])
            ->getJson('/api/v1/admin/payroll/preview?month=2026-04')
            ->assertStatus(403);
    }
}
```

- [ ] **Step 2: Run test to verify it fails**

Run: `php artisan test --filter=AdminEquivalenceRevokedTest`
Expected: both FAIL — `hasRole('admin')` is still `true` for a manager.

- [ ] **Step 3: Delete the equivalence branch**

In `backend/app/Models/User.php`, `hasRole()` becomes:

```php
    /**
     * Check if user has a specific role.
     *
     * Literal: a manager does NOT satisfy an `admin` check. Manager access
     * is granted explicitly and scoped through ManagerScopeService — see
     * the role table in CLAUDE.md.
     */
    public function hasRole(string $role): bool
    {
        return $this->role === $role;
    }
```

`hasExactRole()` is now identical to `hasRole()`. Keep both: `hasExactRole()` documents intent at ~30 call sites and removing it is churn. Add a one-line note to its docblock saying the two coincide again now that the grant is gone.

- [ ] **Step 4: Run the test to verify it passes**

Run: `php artisan test --filter=AdminEquivalenceRevokedTest`
Expected: PASS, 2 tests.

- [ ] **Step 5: Run the entire backend suite**

Run: `php artisan test 2>&1 | tail -30`

Compare against the Task 4 Step 1 baseline. Every remaining failure is a test that asserted manager admin-equivalence at the route layer. For each, decide from the route comment in `routes/api.php` whether the manager should keep access:
- If yes → the route group needs `role:admin,manager`; fix the route.
- If no → flip the test to `assertStatus(403)`.

Expect hits in `tests/Feature/Admin/`, `tests/Feature/Payroll/`, `tests/Feature/Leave/`.

- [ ] **Step 6: Commit**

```bash
git add backend
git commit -m "feat(auth)!: revoke manager admin-equivalence

hasRole() is literal again. Manager access is now granted explicitly and
scoped to led projects via ManagerScopeService.

BREAKING: managers lose access to admin settings, payroll, and the admin
route prefix.

Co-Authored-By: Claude Opus 5 (1M context) <noreply@anthropic.com>"
```

---

### Task 7: Documentation

**Files:**
- Modify: `CLAUDE.md:88-117`, `src/docs/content/general/roles-and-access.md`, `docs-kit/content/general/roles-and-access.md`, `src/docs/content/roles/manager.md`, `docs-kit/content/roles/manager.md`

**Interfaces:**
- Consumes: the final role matrix from Tasks 2-6.

- [ ] **Step 1: Rewrite the CLAUDE.md roles section**

Replace the "Managers are admin-equivalent" block. The new text must state: a manager's reach is engineers on projects they lead plus themselves; `ManagerScopeService` is the single definition; managers do not edit others' timesheets; pay stays literal-admin-only in Time Tracking. Delete the "Do not re-introduce manager scoping" instruction and the note about dormant branches — both are now false.

Update the role table's `manager` row: "Project lead. Sees own data + engineers on projects they lead."

- [ ] **Step 2: Update the access matrix in the docs (AR + EN)**

In `src/docs/content/general/roles-and-access.md`, update both language blocks' matrices so the Manager column reads "led projects" rather than "team". Keep Arabic primary and mirror it in English.

- [ ] **Step 3: Sync docs-kit**

```bash
cp src/docs/content/general/roles-and-access.md docs-kit/content/general/roles-and-access.md
cp src/docs/content/roles/manager.md docs-kit/content/roles/manager.md
```

`docs:sync` copies docs-kit **over** the live tree, so skipping this lets a future sync silently revert the pages. Do not run `npm run docs:sync` itself — it deletes `src/docs/content/features/leave.md`, which exists only in the live tree (filed as BUG-006).

- [ ] **Step 4: Verify the docs links resolve**

Internal doc links must match `^\.\./(general|features|roles)/([a-z0-9-]+)\.md$` — that is the only form `resolveInternalDocLink` accepts (`src/docs/lib/parse.ts:278`). Any other form renders as a dead external link.

- [ ] **Step 5: Commit**

```bash
git add CLAUDE.md src/docs docs-kit
git commit -m "docs: record the manager scope revert

Co-Authored-By: Claude Opus 5 (1M context) <noreply@anthropic.com>"
```

---

## Follow-on plans

This plan deliberately stops at the permission model. Two follow-ups depend on it:

- **Plan 2 — Scoped timesheet record view.** Filter entries inside a single timesheet to the manager's led projects plus all non-billable rows; show the recomputed visible-rows total, and beneath it the full timesheet total only when the two differ.
- **Plan 3 — Per-project partial approval.** New `partially_approved` state and a per-project approval ledger; each manager approves their own projects' portion and the last one flips the sheet to `approved`. Non-billable hours need no approval and never gate completion. Any portion whose only approver is the submitter falls to admins (this also covers projects with no manager). A rejection by any manager returns the whole sheet to the engineer as `rejected`, clearing prior approvals. Payroll continues to consume only fully `approved` sheets.
