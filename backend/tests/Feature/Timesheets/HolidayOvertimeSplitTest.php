<?php

namespace Tests\Feature\Timesheets;

use App\Enums\TimesheetStatus;
use App\Models\Client;
use App\Models\Employee;
use App\Models\Project;
use App\Models\ProjectKind;
use App\Models\PublicHoliday;
use App\Models\Service;
use App\Models\Timesheet;
use App\Models\User;
use App\Models\WorkRule;
use Carbon\Carbon;
use Database\Seeders\FeatureFlagSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;
use Tymon\JWTAuth\Facades\JWTAuth;

/**
 * Holiday hours classify as overtime on payroll / the monthly list KPIs.
 * The review-table Hours / OT columns use the weekly working-days cap,
 * so an 8h holiday in an unfilled week is Hours 8 / OT 0.
 * The `holidays` payload is scoped to the week so a September feast does
 * not appear on an August sheet.
 */
class HolidayOvertimeSplitTest extends TestCase
{
    use RefreshDatabase;

    private User $engineerUser;

    private Employee $engineer;

    private Project $project;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed(FeatureFlagSeeder::class);

        WorkRule::create([
            'standard_hours_per_day' => 8,
            'standard_working_days_per_month' => 22,
            'overtime_multiplier' => 1.5,
            'weekend_days' => [5, 6],
        ]);

        $this->engineerUser = User::create([
            'name' => 'Eng',
            'email' => 'eng@regd.test',
            'password' => Hash::make('password'),
            'role' => 'user',
        ]);
        $this->engineer = Employee::factory()->create([
            'user_id' => $this->engineerUser->id,
            'hourly_rate_piasters' => 5_000,
        ]);

        $this->project = Project::factory()->create([
            'client_id' => Client::factory()->create()->id,
            'service_id' => Service::factory()->create()->id,
            'project_kind_id' => ProjectKind::factory()->create()->id,
        ]);
        $this->engineer->projects()->attach($this->project->id, ['assigned_at' => now()]);
    }

    public function test_holiday_entry_is_not_automatic_overtime_on_the_weekly_list(): void
    {
        PublicHoliday::factory()->on('2026-08-19')->create(['name' => 'Test holiday']);

        $timesheet = $this->makeDraftTimesheet('2026-08-16');
        $this->postAs("/api/v1/timesheets/{$timesheet->id}/entries/bulk", [
            'rows' => [[
                'project_id' => $this->project->id,
                'work_date' => '2026-08-19',
                'hours' => 8.0,
            ]],
        ])->assertStatus(200);

        $row = $this->listRow($timesheet->id);

        $this->assertSame(8.0, (float) $row['total_hours']);
        $this->assertSame(0.0, (float) $row['total_overtime']);
    }

    public function test_holidays_payload_is_scoped_to_the_week(): void
    {
        PublicHoliday::factory()->on('2026-08-19')->create([
            'name' => 'In-week holiday',
            'name_ar' => 'عطلة الأسبوع',
        ]);
        PublicHoliday::factory()->on('2026-08-14')->create(['name' => 'Previous Friday']);
        PublicHoliday::factory()->on('2026-09-07')->create(['name' => 'September feast']);

        $timesheet = $this->makeDraftTimesheet('2026-08-16');
        $body = $this->getAs("/api/v1/timesheets/{$timesheet->id}")
            ->assertStatus(200)
            ->json('data');

        $dates = collect($body['holidays'])->pluck('date')->all();
        $this->assertSame(['2026-08-19'], $dates);
        $this->assertSame('In-week holiday', $body['holidays'][0]['name']);
        $this->assertFalse($body['holidays'][0]['on_weekend']);
    }

    public function test_a_september_holiday_does_not_burn_august(): void
    {
        PublicHoliday::factory()->on('2026-09-01')->create(['name' => 'September feast']);

        $timesheet = $this->makeDraftTimesheet('2026-08-16');
        $this->postAs("/api/v1/timesheets/{$timesheet->id}/entries/bulk", [
            'rows' => [[
                'project_id' => $this->project->id,
                'work_date' => '2026-08-17',
                'hours' => 8.0,
            ]],
        ])->assertStatus(200);

        $row = $this->listRow($timesheet->id);

        $this->assertSame(8.0, (float) $row['total_hours']);
        $this->assertSame(0.0, (float) $row['total_overtime']);

        $body = $this->getAs("/api/v1/timesheets/{$timesheet->id}")->assertStatus(200)->json('data');
        $this->assertSame([], $body['holidays']);
        $this->assertSame(176.0, (float) collect($body['month_commitments'])->firstWhere('month', '2026-08')['adjusted_base_hours']);
    }

    /** @return array<string, mixed> */
    private function listRow(string $timesheetId): array
    {
        $row = collect(
            $this->getAs('/api/v1/timesheets?per_page=100')->assertStatus(200)->json('data'),
        )->firstWhere('id', $timesheetId);

        $this->assertNotNull($row, 'Timesheet missing from the list.');

        return $row;
    }

    private function makeDraftTimesheet(string $weekStart): Timesheet
    {
        $weekStartCarbon = Carbon::parse($weekStart);

        return Timesheet::create([
            'employee_id' => $this->engineer->id,
            'week_start_date' => $weekStartCarbon->toDateString(),
            'week_end_date' => $weekStartCarbon->copy()->addDays(6)->toDateString(),
            'month' => (int) $weekStartCarbon->format('n'),
            'year' => (int) $weekStartCarbon->format('Y'),
            'status' => TimesheetStatus::Draft->value,
            'total_hours' => 0,
            'total_overtime' => 0,
        ]);
    }

    /**
     * @param  array<string, mixed>  $payload
     */
    private function postAs(string $uri, array $payload): \Illuminate\Testing\TestResponse
    {
        return $this->withHeaders($this->authHeader())->postJson($uri, $payload);
    }

    private function getAs(string $uri): \Illuminate\Testing\TestResponse
    {
        return $this->withHeaders($this->authHeader())->getJson($uri);
    }

    /** @return array<string, string> */
    private function authHeader(): array
    {
        return ['Authorization' => 'Bearer '.JWTAuth::fromUser($this->engineerUser)];
    }
}
