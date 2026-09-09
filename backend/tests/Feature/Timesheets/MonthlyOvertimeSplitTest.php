<?php

namespace Tests\Feature\Timesheets;

use App\Enums\TimesheetStatus;
use App\Models\Client;
use App\Models\Employee;
use App\Models\Project;
use App\Models\ProjectKind;
use App\Models\Service;
use App\Models\Timesheet;
use App\Models\TimesheetEntry;
use App\Models\User;
use App\Models\WorkRule;
use App\Services\TimesheetService;
use Carbon\Carbon;
use Database\Seeders\FeatureFlagSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;
use Tymon\JWTAuth\Facades\JWTAuth;

/**
 * Overtime is whatever an engineer logs past the calendar month's
 * commitment (working days x hours-per-day, less approved paid leave).
 *
 * Nothing about a single day or a weekend makes an hour overtime, and a
 * stored row never carries a split — bulk-save keeps the logged total on
 * `hours` and the API classifies at read time.
 *
 * August 2026 has 22 working days (Fri/Sat weekend), so a full-time
 * commitment of 22 x 8 = 176h.
 */
class MonthlyOvertimeSplitTest extends TestCase
{
    use RefreshDatabase;

    private const AUGUST_COMMITMENT = 176.0;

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
            'weekend_days' => [5, 6], // Friday + Saturday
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

    // ---- storage -------------------------------------------------

    public function test_bulk_save_stores_the_logged_total_with_no_split(): void
    {
        $entry = $this->saveEntry('2026-08-17', 10.0); // Monday

        $this->assertSame(10.0, (float) $entry->hours);
        $this->assertSame(0.0, (float) $entry->overtime_hours);
    }

    public function test_weekend_hours_are_stored_like_any_other_day(): void
    {
        $entry = $this->saveEntry('2026-08-22', 6.0); // Saturday

        $this->assertSame(6.0, (float) $entry->hours);
        $this->assertSame(0.0, (float) $entry->overtime_hours);
    }

    public function test_inbound_overtime_hours_is_ignored(): void
    {
        $timesheet = $this->makeDraftTimesheet('2026-08-16');

        $this->postAs("/api/v1/timesheets/{$timesheet->id}/entries/bulk", [
            'rows' => [[
                'project_id' => $this->project->id,
                'work_date' => '2026-08-17',
                'hours' => 4.0,
                'overtime_hours' => 99.0,
            ]],
        ])->assertStatus(200);

        $entry = TimesheetEntry::where('timesheet_id', $timesheet->id)->firstOrFail();

        $this->assertSame(4.0, (float) $entry->hours);
        $this->assertSame(0.0, (float) $entry->overtime_hours);
    }

    public function test_total_hours_over_24_is_rejected(): void
    {
        $timesheet = $this->makeDraftTimesheet('2026-08-16');

        $this->postAs("/api/v1/timesheets/{$timesheet->id}/entries/bulk", [
            'rows' => [[
                'project_id' => $this->project->id,
                'work_date' => '2026-08-17',
                'hours' => 25.0,
            ]],
        ])->assertStatus(422);
    }

    public function test_parent_total_hours_is_the_logged_total(): void
    {
        $timesheet = $this->makeDraftTimesheet('2026-08-16');

        $this->postAs("/api/v1/timesheets/{$timesheet->id}/entries/bulk", [
            'rows' => [
                ['project_id' => $this->project->id, 'work_date' => '2026-08-17', 'hours' => 9.0],
                ['project_id' => $this->project->id, 'work_date' => '2026-08-22', 'hours' => 4.0],
            ],
        ])->assertStatus(200);

        $timesheet->refresh();

        $this->assertSame(13.0, (float) $timesheet->total_hours);
        $this->assertSame(0.0, (float) $timesheet->total_overtime);
    }

    // ---- classification ------------------------------------------

    public function test_review_list_uses_the_weekly_cap_not_the_month(): void
    {
        // A 10h Monday and a 6h Saturday — weekly cap for 16–22 Aug is
        // 5 working days × 8 = 40h, so 16h is all Hours.
        $timesheet = $this->makeDraftTimesheet('2026-08-16');
        $this->postAs("/api/v1/timesheets/{$timesheet->id}/entries/bulk", [
            'rows' => [
                ['project_id' => $this->project->id, 'work_date' => '2026-08-17', 'hours' => 10.0],
                ['project_id' => $this->project->id, 'work_date' => '2026-08-22', 'hours' => 6.0],
            ],
        ])->assertStatus(200);

        $row = $this->listRow($timesheet->id);

        $this->assertSame(16.0, (float) $row['total_hours']);
        $this->assertSame(0.0, (float) $row['total_overtime']);
    }

    public function test_show_still_classifies_overtime_against_the_month(): void
    {
        // 168h already logged in August, then a 16h week: 8h fills the
        // 176h commitment and the remaining 8h is overtime — on show /
        // payroll, not on the weekly list row.
        $this->seedAugustHours(168.0);

        $timesheet = $this->makeDraftTimesheet('2026-08-30');
        $this->postAs("/api/v1/timesheets/{$timesheet->id}/entries/bulk", [
            'rows' => [
                ['project_id' => $this->project->id, 'work_date' => '2026-08-30', 'hours' => 8.0],
                ['project_id' => $this->project->id, 'work_date' => '2026-08-31', 'hours' => 8.0],
            ],
        ])->assertStatus(200);

        $row = $this->listRow($timesheet->id);
        $this->assertSame(16.0, (float) $row['total_hours']);
        $this->assertSame(0.0, (float) $row['total_overtime']);

        $show = $this->getAs("/api/v1/timesheets/{$timesheet->id}")
            ->assertStatus(200)
            ->json('data');
        $this->assertSame(8.0, (float) $show['total_hours']);
        $this->assertSame(8.0, (float) $show['total_overtime']);
        $this->assertSame(8.0, (float) $show['hours_per_day']);

        $kpis = $this->getAs('/api/v1/timesheets?per_page=100')
            ->assertStatus(200)
            ->json('meta.kpis');
        $this->assertSame(176.0, (float) $kpis['working_hours']);
        $this->assertSame(8.0, (float) $kpis['overtime_hours']);
    }

    public function test_each_month_gets_its_own_commitment_on_show(): void
    {
        $this->seedAugustHours(self::AUGUST_COMMITMENT);

        $timesheet = $this->makeDraftTimesheet('2026-08-30');
        $this->postAs("/api/v1/timesheets/{$timesheet->id}/entries/bulk", [
            'rows' => [
                ['project_id' => $this->project->id, 'work_date' => '2026-08-31', 'hours' => 5.0],
                ['project_id' => $this->project->id, 'work_date' => '2026-09-01', 'hours' => 9.0],
            ],
        ])->assertStatus(200);

        $row = $this->listRow($timesheet->id);
        $this->assertSame(14.0, (float) $row['total_hours']);
        $this->assertSame(0.0, (float) $row['total_overtime']);

        $show = $this->getAs("/api/v1/timesheets/{$timesheet->id}")
            ->assertStatus(200)
            ->json('data');
        $this->assertSame(9.0, (float) $show['total_hours']);
        $this->assertSame(5.0, (float) $show['total_overtime']);
    }

    public function test_month_commitment_context_is_exposed_for_the_grid(): void
    {
        $this->seedAugustHours(40.0);

        $timesheet = $this->makeDraftTimesheet('2026-08-30');
        $this->postAs("/api/v1/timesheets/{$timesheet->id}/entries/bulk", [
            'rows' => [
                ['project_id' => $this->project->id, 'work_date' => '2026-08-31', 'hours' => 8.0],
            ],
        ])->assertStatus(200);

        $body = $this->getAs("/api/v1/timesheets/{$timesheet->id}")->assertStatus(200)->json('data');
        $months = collect($body['month_commitments'])->keyBy('month');

        $this->assertSame(self::AUGUST_COMMITMENT, (float) $months['2026-08']['adjusted_base_hours']);
        $this->assertSame(40.0, (float) $months['2026-08']['prior_hours']);
        $this->assertSame(0.0, (float) $months['2026-09']['prior_hours']);
    }

    public function test_rejected_weeks_do_not_burn_the_commitment(): void
    {
        $rejected = $this->seedAugustHours(self::AUGUST_COMMITMENT);
        $rejected->update([
            'status' => TimesheetStatus::Rejected->value,
            'rejection_reason' => 'Wrong project.',
        ]);

        $timesheet = $this->makeDraftTimesheet('2026-08-30');
        $this->postAs("/api/v1/timesheets/{$timesheet->id}/entries/bulk", [
            'rows' => [
                ['project_id' => $this->project->id, 'work_date' => '2026-08-31', 'hours' => 6.0],
            ],
        ])->assertStatus(200);

        $row = $this->listRow($timesheet->id);

        $this->assertSame(6.0, (float) $row['total_hours']);
        $this->assertSame(0.0, (float) $row['total_overtime']);
    }

    // ---- backfill ------------------------------------------------

    public function test_collapse_stored_split_folds_old_overtime_back_into_hours(): void
    {
        $timesheet = $this->makeDraftTimesheet('2026-08-16');
        TimesheetEntry::create([
            'timesheet_id' => $timesheet->id,
            'project_id' => $this->project->id,
            'work_date' => '2026-08-17',
            'hours' => 8.0,
            'overtime_hours' => 2.0,
            'is_billable' => true,
        ]);
        TimesheetEntry::create([
            'timesheet_id' => $timesheet->id,
            'project_id' => $this->project->id,
            'work_date' => '2026-08-22',
            'hours' => 0.0,
            'overtime_hours' => 4.0,
            'is_billable' => true,
        ]);
        $timesheet->update(['total_hours' => 8.0, 'total_overtime' => 6.0]);

        $after = app(TimesheetService::class)->collapseStoredSplit($timesheet);

        $this->assertSame(14.0, (float) $after->total_hours);
        $this->assertSame(0.0, (float) $after->total_overtime);
        $this->assertSame(0.0, (float) $after->entries->sum('overtime_hours'));
        $this->assertSame(14.0, (float) $after->entries->sum('hours'));
    }

    // ---- helpers -------------------------------------------------

    /** Approved hours spread over August, before the 30 Aug week. */
    private function seedAugustHours(float $hours): Timesheet
    {
        $timesheet = $this->makeDraftTimesheet('2026-08-02');
        $timesheet->update(['status' => TimesheetStatus::Approved->value]);

        $remaining = $hours;
        $date = Carbon::parse('2026-08-03');

        while ($remaining > 0) {
            $chunk = min(8.0, $remaining);
            TimesheetEntry::create([
                'timesheet_id' => $timesheet->id,
                'project_id' => $this->project->id,
                'work_date' => $date->toDateString(),
                'hours' => $chunk,
                'overtime_hours' => 0.0,
                'is_billable' => true,
            ]);
            $remaining -= $chunk;
            $date->addDay();
        }

        $timesheet->update(['total_hours' => $hours, 'total_overtime' => 0]);

        return $timesheet;
    }

    /** @return array<string, mixed> */
    private function listRow(string $timesheetId): array
    {
        $row = collect(
            $this->getAs('/api/v1/timesheets?per_page=100')->assertStatus(200)->json('data'),
        )->firstWhere('id', $timesheetId);

        $this->assertNotNull($row, 'Timesheet missing from the review list.');

        return $row;
    }

    private function saveEntry(string $date, float $hours): TimesheetEntry
    {
        $weekStart = Carbon::parse($date)->startOfWeek(Carbon::SUNDAY)->toDateString();
        $timesheet = $this->makeDraftTimesheet($weekStart);

        $this->postAs("/api/v1/timesheets/{$timesheet->id}/entries/bulk", [
            'rows' => [[
                'project_id' => $this->project->id,
                'work_date' => $date,
                'hours' => $hours,
            ]],
        ])->assertStatus(200);

        return TimesheetEntry::where('timesheet_id', $timesheet->id)->firstOrFail();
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
        return ['Authorization' => 'Bearer ' . JWTAuth::fromUser($this->engineerUser)];
    }
}
