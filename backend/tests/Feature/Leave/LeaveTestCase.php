<?php

namespace Tests\Feature\Leave;

use App\Models\Employee;
use App\Models\EmployeeLeaveBalance;
use App\Models\LeaveType;
use App\Models\Project;
use App\Models\User;
use Carbon\Carbon;
use Database\Seeders\FeatureFlagSeeder;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;
use Tymon\JWTAuth\Facades\JWTAuth;

/**
 * Shared fixtures for the leave module tests.
 *
 * Weekend assumption: the WorkRule singleton defaults to Friday +
 * Saturday ([5, 6]) — helpers pick a "next Sunday" anchor so a
 * Sunday→Thursday range is always exactly 5 working days.
 */
abstract class LeaveTestCase extends TestCase
{
    protected User $admin;

    protected User $managerUser;

    protected Employee $managerEmployee;

    protected User $engineerUser;

    protected Employee $engineer;

    protected function setUp(): void
    {
        parent::setUp();

        // Leave routes are feature-gated; RefreshDatabase wiped the flags.
        $this->seed(FeatureFlagSeeder::class);

        // The WorkRule row is cached per-process for 60s — a previous
        // test's cached model would leak into this one otherwise.
        Cache::forget('work_rules:current');

        $this->admin = $this->makeUser('admin');
        $this->managerUser = $this->makeUser('manager');
        $this->managerEmployee = Employee::factory()->create(['user_id' => $this->managerUser->id]);

        $this->engineerUser = $this->makeUser('user');
        $this->engineer = Employee::factory()->create([
            'user_id' => $this->engineerUser->id,
            'manager_id' => $this->managerEmployee->id,
        ]);

        // ManagerScopeService reach is project leadership (the
        // project_manager pivot), not the HR org chart — `manager_id`
        // above is NOT enough on its own (commit 4874bc7 dropped HR direct
        // reports from the reach). Staff the shared manager/engineer onto a
        // project the manager leads so LeaveRequestPolicy's manager branch
        // (view(), reviewer decisions) actually reaches this fixture's
        // engineer.
        $project = Project::factory()->create();
        $project->managers()->attach($this->managerEmployee->id);
        $project->employees()->attach($this->engineer->id, [
            'role' => 'member',
            'assigned_at' => now()->toDateString(),
        ]);
    }

    protected function makeUser(string $role): User
    {
        return User::create([
            'name' => ucfirst($role).'-'.fake()->unique()->userName(),
            'email' => fake()->unique()->safeEmail(),
            'password' => Hash::make('password'),
            'role' => $role,
        ]);
    }

    protected function as(User $user): static
    {
        // The JWT guard AND the tymon JWT singleton cache the resolved
        // user / parsed token for the lifetime of the booted app —
        // without both resets, the SECOND actor in a test would still
        // authenticate as the first one.
        app('auth')->forgetGuards();
        app('tymon.jwt')->unsetToken();

        return $this->withHeaders(['Authorization' => 'Bearer '.JWTAuth::fromUser($user)]);
    }

    protected function annualType(array $overrides = []): LeaveType
    {
        return LeaveType::factory()->create($overrides + [
            'code' => 'annual-'.fake()->unique()->numberBetween(1, 99999),
            'name_en' => 'Annual Leave',
        ]);
    }

    protected function allocate(Employee $employee, LeaveType $type, float $days, ?int $year = null): EmployeeLeaveBalance
    {
        return EmployeeLeaveBalance::create([
            'employee_id' => $employee->id,
            'leave_type_id' => $type->id,
            'year' => $year ?? now()->year,
            'allocated_days' => $days,
        ]);
    }

    /**
     * Next Sunday at least a week out — with the default Fri+Sat
     * weekend, [sunday, sunday+4] is always 5 working days.
     */
    protected function nextSunday(): Carbon
    {
        return now()->addWeek()->next(Carbon::SUNDAY)->startOfDay();
    }

    /** @return array{start_date: string, end_date: string} Sunday→Thursday, 5 working days. */
    protected function workingWeek(): array
    {
        $sunday = $this->nextSunday();

        return [
            'start_date' => $sunday->toDateString(),
            'end_date' => $sunday->copy()->addDays(4)->toDateString(),
        ];
    }

    protected function submitPayload(LeaveType $type, array $overrides = []): array
    {
        return $overrides + $this->workingWeek() + [
            'leave_type_id' => $type->id,
            'reason' => 'Family vacation.',
        ];
    }
}
