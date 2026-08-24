<?php

namespace Tests\Feature\Payroll;

use App\Enums\TimesheetStatus;
use App\Exports\PayrollBulkExport;
use App\Exports\PayrollEmployeesSheet;
use App\Models\Client;
use App\Models\Employee;
use App\Models\EmployeeType;
use App\Models\PayrollPeriod;
use App\Models\Project;
use App\Models\ProjectKind;
use App\Models\Service;
use App\Models\Timesheet;
use App\Models\TimesheetEntry;
use App\Models\User;
use App\Models\WorkRule;
use App\Services\PayrollService;
use Database\Seeders\EmployeeTypeSeeder;
use Database\Seeders\FeatureFlagSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Maatwebsite\Excel\Concerns\WithMultipleSheets;
use Maatwebsite\Excel\Facades\Excel;
use Tests\TestCase;
use Tymon\JWTAuth\Facades\JWTAuth;

/**
 * Covers the payroll generation enhancements:
 *   - employee name resolves from the employees table (works for
 *     employees with no linked user)
 *   - generation respects employee_ids / project_ids / client_ids scope
 *     and is unchanged when omitted
 *   - per-project and per-client aggregations sum correctly
 *   - bulk export is a multi-sheet workbook (Employees / Projects / Clients)
 *   - per-employee individual export works
 *   - only approved timesheets are counted
 */
class PayrollGenerationTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;
    private Client $clientA;
    private Client $clientB;
    private Project $projectA;
    private Project $projectB;
    private Employee $unlinked;   // no user account
    private Employee $linked;     // has a user account

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(FeatureFlagSeeder::class);
        $this->seed(EmployeeTypeSeeder::class);

        WorkRule::create([
            'standard_hours_per_day' => 8,
            'standard_working_days_per_month' => 22,
            'overtime_multiplier' => 1.5,
            'payday' => 1,
            'weekend_days' => [5, 6],
        ]);

        $this->admin = User::create([
            'name' => 'Admin', 'email' => 'admin@regd.test',
            'password' => Hash::make('password'), 'role' => 'admin',
        ]);

        $partTime = EmployeeType::where('code', 'part_time')->firstOrFail();

        // Employee with NO linked user — the name must still resolve.
        $this->unlinked = Employee::factory()->create([
            'user_id' => null,
            'full_name_en' => 'Jane Unlinked',
            'full_name_ar' => 'جين',
            'employee_type_id' => $partTime->id,
            'employment_type' => 'part_time',
            'basic_salary' => 0,
            'hourly_rate_piasters' => 5_000, // EGP 50/hr
        ]);

        $linkedUser = User::create([
            'name' => 'Linked User', 'email' => 'linked@regd.test',
            'password' => Hash::make('password'), 'role' => 'user',
        ]);
        $this->linked = Employee::factory()->create([
            'user_id' => $linkedUser->id,
            'full_name_en' => 'John Linked',
            'employee_type_id' => $partTime->id,
            'employment_type' => 'part_time',
            'basic_salary' => 0,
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

    private function token(): string
    {
        return JWTAuth::fromUser($this->admin);
    }

    private function makeTimesheet(
        Employee $employee,
        Project $project,
        string $date,
        float $hours,
        float $overtime,
        TimesheetStatus $status = TimesheetStatus::Approved,
    ): void {
        $day = \Carbon\Carbon::parse($date);
        $weekStart = $day->copy()->startOfWeek();

        $timesheet = Timesheet::create([
            'employee_id' => $employee->id,
            'week_start_date' => $weekStart->toDateString(),
            'week_end_date' => $weekStart->copy()->addDays(6)->toDateString(),
            'month' => (int) $day->format('n'),
            'year' => (int) $day->format('Y'),
            'status' => $status->value,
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

    public function test_preview_shows_employee_name_for_unlinked_employee(): void
    {
        $this->makeTimesheet($this->unlinked, $this->projectA, '2026-04-06', 8, 0);

        $response = $this->withHeaders(['Authorization' => "Bearer {$this->token()}"])
            ->getJson('/api/v1/admin/payroll/preview?period_start=2026-04-01&period_end=2026-04-30');

        $response->assertStatus(200);
        $rows = $response->json('data');

        $this->assertCount(1, $rows);
        $this->assertSame('Jane Unlinked', $rows[0]['employee_name']);
        $this->assertNotEmpty($rows[0]['employee_name']);
    }

    public function test_generation_includes_all_employees_when_no_filters(): void
    {
        $this->makeTimesheet($this->unlinked, $this->projectA, '2026-04-06', 8, 0);
        $this->makeTimesheet($this->linked, $this->projectB, '2026-04-07', 8, 0);

        $response = $this->withHeaders(['Authorization' => "Bearer {$this->token()}"])
            ->postJson('/api/v1/admin/payroll/periods', [
                'period_start' => '2026-04-01',
                'period_end' => '2026-04-30',
            ]);

        $response->assertStatus(201);
        $period = PayrollPeriod::firstOrFail();
        $this->assertSame(2, $period->slips()->count());
    }

    public function test_generation_respects_employee_ids_scope(): void
    {
        $this->makeTimesheet($this->unlinked, $this->projectA, '2026-04-06', 8, 0);
        $this->makeTimesheet($this->linked, $this->projectB, '2026-04-07', 8, 0);

        $this->withHeaders(['Authorization' => "Bearer {$this->token()}"])
            ->postJson('/api/v1/admin/payroll/periods', [
                'period_start' => '2026-04-01',
                'period_end' => '2026-04-30',
                'employee_ids' => [$this->unlinked->id],
            ])->assertStatus(201);

        $period = PayrollPeriod::firstOrFail();
        $this->assertSame(1, $period->slips()->count());
        $this->assertSame($this->unlinked->id, $period->slips()->first()->employee_id);
    }

    public function test_generation_respects_project_ids_scope(): void
    {
        $this->makeTimesheet($this->unlinked, $this->projectA, '2026-04-06', 8, 0);
        $this->makeTimesheet($this->linked, $this->projectB, '2026-04-07', 8, 0);

        $this->withHeaders(['Authorization' => "Bearer {$this->token()}"])
            ->postJson('/api/v1/admin/payroll/periods', [
                'period_start' => '2026-04-01',
                'period_end' => '2026-04-30',
                'project_ids' => [$this->projectB->id],
            ])->assertStatus(201);

        $period = PayrollPeriod::firstOrFail();
        $this->assertSame(1, $period->slips()->count());
        $this->assertSame($this->linked->id, $period->slips()->first()->employee_id);
    }

    public function test_generation_respects_client_ids_scope(): void
    {
        $this->makeTimesheet($this->unlinked, $this->projectA, '2026-04-06', 8, 0);
        $this->makeTimesheet($this->linked, $this->projectB, '2026-04-07', 8, 0);

        $this->withHeaders(['Authorization' => "Bearer {$this->token()}"])
            ->postJson('/api/v1/admin/payroll/periods', [
                'period_start' => '2026-04-01',
                'period_end' => '2026-04-30',
                'client_ids' => [$this->clientA->id],
            ])->assertStatus(201);

        $period = PayrollPeriod::firstOrFail();
        $this->assertSame(1, $period->slips()->count());
        $this->assertSame($this->unlinked->id, $period->slips()->first()->employee_id);
    }

    public function test_generation_counts_only_approved_timesheets(): void
    {
        // Approved — counted.
        $this->makeTimesheet($this->unlinked, $this->projectA, '2026-04-06', 8, 2);
        // Submitted — NOT counted.
        $this->makeTimesheet($this->unlinked, $this->projectA, '2026-04-13', 8, 0, TimesheetStatus::Submitted);

        $this->withHeaders(['Authorization' => "Bearer {$this->token()}"])
            ->postJson('/api/v1/admin/payroll/periods', [
                'period_start' => '2026-04-01',
                'period_end' => '2026-04-30',
            ])->assertStatus(201);

        $slip = PayrollPeriod::firstOrFail()->slips()->firstOrFail();
        $this->assertEquals(10.0, $slip->regular_hours);
        $this->assertEquals(0.0, $slip->overtime_hours);
    }

    public function test_client_breakdown_sums_correctly(): void
    {
        // unlinked: 10h regular on clientA's projectA @ 50/hr
        $this->makeTimesheet($this->unlinked, $this->projectA, '2026-04-06', 10, 0);
        // linked: 4h regular on clientB's projectB @ 100/hr
        $this->makeTimesheet($this->linked, $this->projectB, '2026-04-07', 4, 0);

        $period = app(PayrollService::class)->generatePeriod(
            \Carbon\Carbon::parse('2026-04-01'),
            \Carbon\Carbon::parse('2026-04-30'),
            $this->admin,
        );

        $response = $this->withHeaders(['Authorization' => "Bearer {$this->token()}"])
            ->getJson("/api/v1/admin/payroll/periods/{$period->id}/breakdown/clients");

        $response->assertStatus(200);
        $rows = collect($response->json('data'))->keyBy('client_name');

        $this->assertSame(50_000, $rows['Client Alpha']['total_pay_piasters']); // 10 * 5000
        $this->assertSame(40_000, $rows['Client Beta']['total_pay_piasters']);  // 4 * 10000
    }

    public function test_project_breakdown_sums_correctly(): void
    {
        $this->makeTimesheet($this->unlinked, $this->projectA, '2026-04-06', 10, 2);

        $period = app(PayrollService::class)->generatePeriod(
            \Carbon\Carbon::parse('2026-04-01'),
            \Carbon\Carbon::parse('2026-04-30'),
            $this->admin,
        );

        $response = $this->withHeaders(['Authorization' => "Bearer {$this->token()}"])
            ->getJson("/api/v1/admin/payroll/periods/{$period->id}/breakdown");

        $response->assertStatus(200);
        $row = $response->json('data.0');

        // 12 total hours @ 50/hr — monthly model stores combined total as regular until threshold
        $this->assertSame(60_000, $row['regular_pay_piasters']);
        $this->assertSame(0, $row['overtime_pay_piasters']);
        $this->assertSame(60_000, $row['total_pay_piasters']);
    }

    public function test_bulk_export_is_multisheet_workbook(): void
    {
        $this->makeTimesheet($this->unlinked, $this->projectA, '2026-04-06', 8, 0);
        $this->makeTimesheet($this->linked, $this->projectB, '2026-04-07', 8, 0);

        $service = app(PayrollService::class);
        $period = $service->generatePeriod(
            \Carbon\Carbon::parse('2026-04-01'),
            \Carbon\Carbon::parse('2026-04-30'),
            $this->admin,
        );

        $slips = $period->slips()->with(['employee', 'lines'])->get();
        $export = new PayrollBulkExport(
            $period,
            $slips,
            $service->clientProjectBreakdown($period),
            $service->clientBreakdown($period),
        );

        $this->assertInstanceOf(WithMultipleSheets::class, $export);

        $titles = array_map(fn ($sheet) => $sheet->title(), $export->sheets());
        $this->assertContains('Employees', $titles);
        $this->assertContains('Projects', $titles);
        $this->assertContains('Clients', $titles);
    }

    public function test_employees_sheet_uses_real_name_not_code(): void
    {
        $this->makeTimesheet($this->unlinked, $this->projectA, '2026-04-06', 8, 0);

        $period = app(PayrollService::class)->generatePeriod(
            \Carbon\Carbon::parse('2026-04-01'),
            \Carbon\Carbon::parse('2026-04-30'),
            $this->admin,
        );

        $slips = $period->slips()->with('employee')->get();
        $rows = (new PayrollEmployeesSheet($period, $slips))->array();

        // Row 0 is the employee, last row is Grand Total. Name column = index 1.
        $names = array_column($rows, 1);
        $this->assertContains('Jane Unlinked', $names);
        $this->assertNotContains($this->unlinked->employee_code, $names);
    }

    public function test_individual_export_works(): void
    {
        Excel::fake();

        $this->makeTimesheet($this->unlinked, $this->projectA, '2026-04-06', 8, 0);
        $period = app(PayrollService::class)->generatePeriod(
            \Carbon\Carbon::parse('2026-04-01'),
            \Carbon\Carbon::parse('2026-04-30'),
            $this->admin,
        );
        $slip = $period->slips()->firstOrFail();

        $response = $this->withHeaders(['Authorization' => "Bearer {$this->token()}"])
            ->get("/api/v1/admin/payroll/periods/{$period->id}/export/individual/{$slip->id}");

        $response->assertStatus(200);
        Excel::assertDownloaded("payroll-slip-{$slip->employee_id}-2026-04-01.xlsx");
    }
}
