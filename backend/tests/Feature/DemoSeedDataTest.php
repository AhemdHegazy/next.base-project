<?php

namespace Tests\Feature;

use App\Enums\TaskRaciRole;
use App\Enums\TimesheetStatus;
use App\Models\Country;
use App\Models\Currency;
use App\Models\Project;
use App\Models\ProjectStatus;
use App\Models\Task;
use App\Models\TaskAssignment;
use App\Models\TaskStatus;
use App\Models\Timesheet;
use App\Services\ProjectMetricsService;
use App\Services\ProjectPaymentService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * Guards the demo dataset: every breach scenario, status coverage and
 * RACI/timesheet spread the seeders are supposed to produce. Runs the full
 * DatabaseSeeder, then asserts against the computed metrics.
 */
class DemoSeedDataTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(); // full DatabaseSeeder, including the demo seeders.
    }

    public function test_reference_countries_and_currencies_exist(): void
    {
        foreach (['EG', 'SA', 'AE'] as $code) {
            $this->assertTrue(Country::where('code', $code)->exists(), "country {$code} missing");
        }
        foreach (['SAR', 'EGP', 'USD'] as $code) {
            $this->assertTrue(Currency::where('code', $code)->exists(), "currency {$code} missing");
        }
    }

    public function test_at_least_one_project_per_status(): void
    {
        foreach (['Active', 'On Hold', 'Completed', 'Archived'] as $name) {
            $statusId = ProjectStatus::where('name', $name)->value('id');
            $this->assertNotNull($statusId, "status {$name} missing");
            $this->assertTrue(
                Project::where('project_status_id', $statusId)->exists(),
                "no project on status {$name}",
            );
        }
    }

    public function test_over_hours_project_breaches_estimated_hours(): void
    {
        $metrics = app(ProjectMetricsService::class)
            ->computeForProject(Project::where('code', 'DEMO-OH1')->firstOrFail());

        $this->assertGreaterThan(
            $metrics['estimated_hours_admin'],
            $metrics['actual_hours'],
            'approved hours should exceed the admin estimate',
        );
        $this->assertTrue($metrics['alerts']['hours_breached'], 'hours_breached alert expected');
    }

    public function test_over_contract_project_is_over_collected(): void
    {
        $summary = app(ProjectPaymentService::class)
            ->summarize(Project::where('code', 'DEMO-OC1')->firstOrFail());

        $this->assertGreaterThan(
            $summary['contract_price_piasters'],
            $summary['total_paid_piasters'],
            'collected payments should exceed the contract price',
        );
        $this->assertSame(100.0, (float) $summary['percent_paid'], 'percent_paid should cap at 100');
    }

    public function test_over_estimated_price_project_breaches_without_breaching_hours(): void
    {
        $metrics = app(ProjectMetricsService::class)
            ->computeForProject(Project::where('code', 'DEMO-EP1')->firstOrFail());

        // cost = approved overtime cost; estimated_price = avg_rate × est_hours_admin.
        $this->assertGreaterThan(
            $metrics['estimated_price_piasters'],
            $metrics['actual_cost_piasters'],
            'cost should exceed the computed estimated price',
        );
        $this->assertTrue($metrics['alerts']['estimated_price_breached'], 'estimated_price_breached expected');
        $this->assertFalse($metrics['alerts']['hours_breached'], 'hours should NOT breach (isolated price breach)');
    }

    public function test_near_margin_project_raises_near_alert_only(): void
    {
        $metrics = app(ProjectMetricsService::class)
            ->computeForProject(Project::where('code', 'DEMO-NR1')->firstOrFail());

        $this->assertTrue($metrics['alerts']['near_margin'], 'near_margin alert expected');
        $this->assertFalse($metrics['alerts']['margin_breached'], 'margin should not be breached');
    }

    public function test_tasks_cover_every_status_with_full_raci_and_varied_reporters(): void
    {
        // Every task status has at least one task.
        foreach (['To Do', 'In Progress', 'Submitted', 'Completed'] as $name) {
            $statusId = TaskStatus::where('name', $name)->value('id');
            $this->assertTrue(
                Task::where('task_status_id', $statusId)->exists(),
                "no task on status {$name}",
            );
        }

        // All four RACI roles appear.
        $roles = TaskAssignment::distinct()->pluck('raci_role')
            ->map(fn ($r) => $r instanceof TaskRaciRole ? $r->value : $r)
            ->all();
        foreach (TaskRaciRole::cases() as $role) {
            $this->assertContains($role->value, $roles, "RACI role {$role->value} not assigned");
        }

        // Reporters span admin, manager and engineer (user).
        $reporterRoles = Task::query()
            ->whereNotNull('reporter_user_id')
            ->join('users', 'users.id', '=', 'tasks.reporter_user_id')
            ->distinct()
            ->pluck('users.role')
            ->all();
        foreach (['admin', 'manager', 'user'] as $role) {
            $this->assertContains($role, $reporterRoles, "no task reported by a {$role}");
        }
    }

    public function test_timesheets_span_four_months_with_majority_approved(): void
    {
        $distinctMonths = Timesheet::query()->distinct()->pluck('month')->count();
        $this->assertGreaterThanOrEqual(4, $distinctMonths, 'timesheets should span ~4 months');

        $statuses = Timesheet::query()->distinct()->pluck('status')
            ->map(fn ($s) => $s instanceof TimesheetStatus ? $s->value : $s)
            ->all();
        foreach (['approved', 'draft', 'submitted', 'rejected'] as $st) {
            $this->assertContains($st, $statuses, "no {$st} timesheet");
        }

        $total = Timesheet::query()->count();
        $approved = Timesheet::where('status', TimesheetStatus::Approved->value)->count();
        $this->assertGreaterThan($total / 2, $approved, 'majority of timesheets should be approved');
    }
}
