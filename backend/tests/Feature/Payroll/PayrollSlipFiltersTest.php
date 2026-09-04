<?php

namespace Tests\Feature\Payroll;

use App\Enums\TimesheetStatus;
use App\Exports\PayrollEmployeesSheet;
use App\Exports\PayrollProjectsSheet;
use App\Models\Client;
use App\Models\Employee;
use App\Models\PayrollPeriod;
use App\Models\Project;
use App\Models\ProjectKind;
use App\Models\Service;
use App\Models\Timesheet;
use App\Models\TimesheetEntry;
use App\Models\User;
use App\Models\WorkRule;
use App\Services\PayrollService;
use Database\Seeders\FeatureFlagSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Maatwebsite\Excel\Facades\Excel;
use Tests\TestCase;
use Tymon\JWTAuth\Facades\JWTAuth;

/**
 * Covers the payroll period-detail filters:
 *   - the salary-slip listing filters / sort / pagination, plus the
 *     filtered `meta.totals` that drives the Grand-Total row
 *   - validation of bad ranges / enums
 *   - the breakdown endpoints' project_id / client_id / sort params
 *   - exports honouring the same filters
 *   - role denial
 *
 * Data (period 2026-04): Jane (unlinked, Client Alpha / Project A, 10h
 * regular @ EGP50 = 50,000 piasters, no overtime) and John (linked,
 * Client Beta / Project B, 4h regular + 2h OT @ EGP100 = 70,000 piasters,
 * has overtime).
 */
class PayrollSlipFiltersTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;
    private User $engineer;
    private Client $clientA;
    private Client $clientB;
    private Project $projectA;
    private Project $projectB;
    private Employee $jane;
    private Employee $john;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(FeatureFlagSeeder::class);

        WorkRule::create([
            'standard_hours_per_day' => 8,
            'standard_working_days_per_month' => 22,
            'overtime_multiplier' => 1.5,
            'payday' => 1,
            'weekend_days' => [5, 6],
        ]);

        $this->admin = User::create([
            'name' => 'Admin', 'email' => 'admin@cyclecraft.test',
            'password' => Hash::make('password'), 'role' => 'admin',
        ]);

        $this->engineer = User::create([
            'name' => 'Eng', 'email' => 'eng@cyclecraft.test',
            'password' => Hash::make('password'), 'role' => 'user',
        ]);

        $this->jane = Employee::factory()->create([
            'user_id' => null,
            'employee_code' => 'EMP-JANE',
            'full_name_en' => 'Jane Unlinked',
            'full_name_ar' => 'جين',
            'hourly_rate_piasters' => 5_000, // EGP 50/hr
        ]);

        $this->john = Employee::factory()->create([
            'user_id' => $this->engineer->id,
            'employee_code' => 'EMP-JOHN',
            'full_name_en' => 'John Linked',
            'hourly_rate_piasters' => 10_000, // EGP 100/hr
        ]);

        $service = Service::factory()->create();
        $kind = ProjectKind::factory()->create();

        $this->clientA = Client::factory()->create(['name_en' => 'Client Alpha']);
        $this->clientB = Client::factory()->create(['name_en' => 'Client Beta']);

        $this->projectA = Project::factory()->create([
            'client_id' => $this->clientA->id, 'service_id' => $service->id, 'project_kind_id' => $kind->id,
        ]);
        $this->projectB = Project::factory()->create([
            'client_id' => $this->clientB->id, 'service_id' => $service->id, 'project_kind_id' => $kind->id,
        ]);
    }

    private function token(?User $user = null): string
    {
        return JWTAuth::fromUser($user ?? $this->admin);
    }

    private function makeTimesheet(
        Employee $employee,
        Project $project,
        string $date,
        float $hours,
        float $overtime,
    ): void {
        $day = \Carbon\Carbon::parse($date);
        $weekStart = $day->copy()->startOfWeek();

        $timesheet = Timesheet::create([
            'employee_id' => $employee->id,
            'week_start_date' => $weekStart->toDateString(),
            'week_end_date' => $weekStart->copy()->addDays(6)->toDateString(),
            'month' => (int) $day->format('n'),
            'year' => (int) $day->format('Y'),
            'status' => TimesheetStatus::Approved->value,
            'total_hours' => $hours,
            'total_overtime' => $overtime,
        ]);

        TimesheetEntry::create([
            'timesheet_id' => $timesheet->id,
            'project_id' => $project->id,
            'work_date' => $day->toDateString(),
            'hours' => $hours,
            'overtime_hours' => $overtime,
            'is_billable' => true,
        ]);
    }

    private function generatePeriod(): PayrollPeriod
    {
        $this->makeTimesheet($this->jane, $this->projectA, '2026-04-06', 10, 0);
        $this->makeTimesheet($this->john, $this->projectB, '2026-04-07', 4, 2);

        return app(PayrollService::class)->generatePeriod(
            \Carbon\Carbon::parse('2026-04-01'),
            \Carbon\Carbon::parse('2026-04-30'),
            $this->admin,
        );
    }

    /**
     * @param  array<string, mixed>  $query
     */
    private function getSlips(PayrollPeriod $period, array $query = []): \Illuminate\Testing\TestResponse
    {
        $qs = http_build_query($query);

        return $this->withHeaders(['Authorization' => "Bearer {$this->token()}"])
            ->getJson("/api/v1/admin/payroll/periods/{$period->id}/slips".($qs ? "?{$qs}" : ''));
    }

    public function test_unfiltered_listing_returns_all_slips_with_totals(): void
    {
        $period = $this->generatePeriod();

        $response = $this->getSlips($period);

        $response->assertStatus(200);
        $this->assertCount(2, $response->json('data'));
        $this->assertSame(2, $response->json('meta.total'));
        $this->assertSame(120_000, $response->json('meta.totals.total_pay_piasters'));
        $this->assertSame(2, $response->json('meta.totals.count'));
    }

    public function test_search_matches_name_and_code(): void
    {
        $period = $this->generatePeriod();

        $byName = $this->getSlips($period, ['search' => 'John']);
        $byName->assertStatus(200);
        $this->assertCount(1, $byName->json('data'));
        $this->assertSame($this->john->id, $byName->json('data.0.employee_id'));

        $byCode = $this->getSlips($period, ['search' => 'EMP-JANE']);
        $this->assertCount(1, $byCode->json('data'));
        $this->assertSame($this->jane->id, $byCode->json('data.0.employee_id'));
    }

    public function test_status_filter(): void
    {
        $period = $this->generatePeriod();
        $johnSlip = $period->slips()->where('employee_id', $this->john->id)->firstOrFail();
        app(PayrollService::class)->markSlipPaid($johnSlip, $this->admin);

        $paid = $this->getSlips($period, ['status' => 'paid']);
        $this->assertCount(1, $paid->json('data'));
        $this->assertSame($this->john->id, $paid->json('data.0.employee_id'));

        $pending = $this->getSlips($period, ['status' => 'pending']);
        $this->assertCount(1, $pending->json('data'));
        $this->assertSame($this->jane->id, $pending->json('data.0.employee_id'));
    }

    public function test_project_and_client_filters(): void
    {
        $period = $this->generatePeriod();

        $byProject = $this->getSlips($period, ['project_id' => $this->projectB->id]);
        $this->assertCount(1, $byProject->json('data'));
        $this->assertSame($this->john->id, $byProject->json('data.0.employee_id'));

        $byClient = $this->getSlips($period, ['client_id' => $this->clientA->id]);
        $this->assertCount(1, $byClient->json('data'));
        $this->assertSame($this->jane->id, $byClient->json('data.0.employee_id'));
        // Totals follow the filter.
        $this->assertSame(50_000, $byClient->json('meta.totals.total_pay_piasters'));
    }

    public function test_has_overtime_filter(): void
    {
        $period = $this->generatePeriod();

        $response = $this->getSlips($period, ['has_overtime' => 1]);
        $this->assertCount(1, $response->json('data'));
        $this->assertSame($this->john->id, $response->json('data.0.employee_id'));
    }

    public function test_hours_and_pay_ranges(): void
    {
        $period = $this->generatePeriod();

        // Jane has 10 total hours, John has 6.
        $minHours = $this->getSlips($period, ['min_hours' => 7]);
        $this->assertCount(1, $minHours->json('data'));
        $this->assertSame($this->jane->id, $minHours->json('data.0.employee_id'));

        $maxHours = $this->getSlips($period, ['max_hours' => 6]);
        $this->assertCount(1, $maxHours->json('data'));
        $this->assertSame($this->john->id, $maxHours->json('data.0.employee_id'));

        // Jane 50,000 piasters, John 70,000.
        $minPay = $this->getSlips($period, ['min_pay_piasters' => 60_000]);
        $this->assertCount(1, $minPay->json('data'));
        $this->assertSame($this->john->id, $minPay->json('data.0.employee_id'));

        $maxPay = $this->getSlips($period, ['max_pay_piasters' => 60_000]);
        $this->assertCount(1, $maxPay->json('data'));
        $this->assertSame($this->jane->id, $maxPay->json('data.0.employee_id'));
    }

    public function test_sorting(): void
    {
        $period = $this->generatePeriod();

        $byPayDesc = $this->getSlips($period, ['sort' => 'total_pay', 'direction' => 'desc']);
        $this->assertSame(70_000, $byPayDesc->json('data.0.total_pay_piasters'));

        $byName = $this->getSlips($period, ['sort' => 'name', 'direction' => 'asc']);
        $this->assertSame($this->jane->id, $byName->json('data.0.employee_id'));
    }

    public function test_pagination(): void
    {
        $period = $this->generatePeriod();

        $response = $this->getSlips($period, ['per_page' => 1]);
        $response->assertStatus(200);
        $this->assertCount(1, $response->json('data'));
        $this->assertSame(1, $response->json('meta.per_page'));
        $this->assertSame(2, $response->json('meta.total'));
        $this->assertSame(2, $response->json('meta.last_page'));
        // Totals span the whole filtered set, not just the page.
        $this->assertSame(120_000, $response->json('meta.totals.total_pay_piasters'));
    }

    public function test_invalid_range_is_rejected(): void
    {
        $period = $this->generatePeriod();

        $this->getSlips($period, ['min_hours' => 5, 'max_hours' => 3])
            ->assertStatus(422);

        $this->getSlips($period, ['min_pay_piasters' => 100, 'max_pay_piasters' => 50])
            ->assertStatus(422);
    }

    public function test_invalid_status_enum_is_rejected(): void
    {
        $period = $this->generatePeriod();

        $this->getSlips($period, ['status' => 'archived'])->assertStatus(422);
    }

    public function test_breakdown_accepts_filters_and_sort(): void
    {
        $period = $this->generatePeriod();

        $byProject = $this->withHeaders(['Authorization' => "Bearer {$this->token()}"])
            ->getJson("/api/v1/admin/payroll/periods/{$period->id}/breakdown?project_id={$this->projectB->id}");
        $byProject->assertStatus(200);
        $this->assertCount(1, $byProject->json('data'));
        $this->assertSame($this->projectB->id, $byProject->json('data.0.project_id'));

        $sorted = $this->withHeaders(['Authorization' => "Bearer {$this->token()}"])
            ->getJson("/api/v1/admin/payroll/periods/{$period->id}/breakdown?sort=total_pay&direction=desc");
        $this->assertSame($this->projectB->id, $sorted->json('data.0.project_id'));

        $byClient = $this->withHeaders(['Authorization' => "Bearer {$this->token()}"])
            ->getJson("/api/v1/admin/payroll/periods/{$period->id}/breakdown/clients?client_id={$this->clientA->id}");
        $byClient->assertStatus(200);
        $this->assertCount(1, $byClient->json('data'));
        $this->assertSame('Client Alpha', $byClient->json('data.0.client_name'));
    }

    public function test_invalid_breakdown_sort_is_rejected(): void
    {
        $period = $this->generatePeriod();

        $this->withHeaders(['Authorization' => "Bearer {$this->token()}"])
            ->getJson("/api/v1/admin/payroll/periods/{$period->id}/breakdown?sort=banana")
            ->assertStatus(422);
    }

    public function test_employees_export_honours_filters(): void
    {
        Excel::fake();
        $period = $this->generatePeriod();

        $this->withHeaders(['Authorization' => "Bearer {$this->token()}"])
            ->get("/api/v1/admin/payroll/periods/{$period->id}/export/employees?client_id={$this->clientA->id}")
            ->assertStatus(200);

        Excel::assertDownloaded('payroll-employees-2026-04-01.xlsx', function (PayrollEmployeesSheet $export): bool {
            $names = array_column($export->array(), 1);

            return in_array('Jane Unlinked', $names, true) && ! in_array('John Linked', $names, true);
        });
    }

    public function test_projects_export_honours_filters(): void
    {
        Excel::fake();
        $period = $this->generatePeriod();
        $projectAName = $this->projectA->name;
        $projectBName = $this->projectB->name;

        $this->withHeaders(['Authorization' => "Bearer {$this->token()}"])
            ->get("/api/v1/admin/payroll/periods/{$period->id}/export/projects?client_id={$this->clientA->id}")
            ->assertStatus(200);

        Excel::assertDownloaded('payroll-projects-2026-04-01.xlsx', function (PayrollProjectsSheet $export) use ($projectAName, $projectBName): bool {
            $names = array_column($export->array(), 0);

            return in_array($projectAName, $names, true) && ! in_array($projectBName, $names, true);
        });
    }

    public function test_slips_listing_denies_non_admin(): void
    {
        $period = $this->generatePeriod();

        $this->withHeaders(['Authorization' => "Bearer {$this->token($this->engineer)}"])
            ->getJson("/api/v1/admin/payroll/periods/{$period->id}/slips")
            ->assertStatus(403);
    }
}
