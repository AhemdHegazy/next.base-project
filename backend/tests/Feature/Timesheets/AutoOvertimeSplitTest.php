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
use Database\Seeders\FeatureFlagSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;
use Tymon\JWTAuth\Facades\JWTAuth;

/**
 * Bulk-saving timesheet entries splits cell totals into regular + OT:
 *  - weekend → all overtime
 *  - other days → first standard_hours_per_day across that day's rows
 *    are regular (FIFO); the rest are overtime
 */
class AutoOvertimeSplitTest extends TestCase
{
    use RefreshDatabase;

    private User $engineerUser;
    private Employee $engineer;
    private Project $project;
    private Project $secondProject;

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
            'name' => 'Eng', 'email' => 'eng@regd.test',
            'password' => Hash::make('password'), 'role' => 'user',
        ]);
        $this->engineer = Employee::factory()->create([
            'user_id' => $this->engineerUser->id,
            'hourly_rate_piasters' => 5_000,
        ]);

        $client = Client::factory()->create();
        $service = Service::factory()->create();
        $kind = ProjectKind::factory()->create();

        $this->project = Project::factory()->create([
            'client_id' => $client->id,
            'service_id' => $service->id,
            'project_kind_id' => $kind->id,
        ]);
        $this->secondProject = Project::factory()->create([
            'client_id' => $client->id,
            'service_id' => $service->id,
            'project_kind_id' => $kind->id,
        ]);
        $this->engineer->projects()->attach($this->project->id, [
            'assigned_at' => now(),
        ]);
        $this->engineer->projects()->attach($this->secondProject->id, [
            'assigned_at' => now(),
        ]);
    }

    public function test_weekday_under_standard_is_all_regular(): void
    {
        $entry = $this->saveEntry('2026-04-13', 8.0); // Monday

        $this->assertSame(8.0, (float) $entry->hours);
        $this->assertSame(0.0, (float) $entry->overtime_hours);
    }

    public function test_weekday_over_standard_spills_to_overtime(): void
    {
        $entry = $this->saveEntry('2026-04-13', 10.0);

        $this->assertSame(8.0, (float) $entry->hours);
        $this->assertSame(2.0, (float) $entry->overtime_hours);
    }

    public function test_two_rows_on_the_same_weekday_share_the_daily_cap(): void
    {
        $timesheet = $this->makeDraftTimesheet('2026-04-12');
        $token = JWTAuth::fromUser($this->engineerUser);

        $this->withHeaders(['Authorization' => "Bearer {$token}"])
            ->postJson("/api/v1/timesheets/{$timesheet->id}/entries/bulk", [
                'rows' => [
                    [
                        'project_id' => $this->project->id,
                        'work_date' => '2026-04-13',
                        'hours' => 5.0,
                    ],
                    [
                        'project_id' => $this->secondProject->id,
                        'work_date' => '2026-04-13',
                        'hours' => 5.0,
                    ],
                ],
            ])->assertStatus(200);

        $first = TimesheetEntry::query()
            ->where('timesheet_id', $timesheet->id)
            ->where('project_id', $this->project->id)
            ->firstOrFail();
        $second = TimesheetEntry::query()
            ->where('timesheet_id', $timesheet->id)
            ->where('project_id', $this->secondProject->id)
            ->firstOrFail();

        $this->assertSame(5.0, (float) $first->hours);
        $this->assertSame(0.0, (float) $first->overtime_hours);
        $this->assertSame(3.0, (float) $second->hours);
        $this->assertSame(2.0, (float) $second->overtime_hours);
    }

    public function test_weekend_day_is_all_overtime(): void
    {
        $entry = $this->saveEntry('2026-04-18', 6.0);

        $this->assertSame(0.0, (float) $entry->hours);
        $this->assertSame(6.0, (float) $entry->overtime_hours);
    }

    public function test_friday_is_all_overtime(): void
    {
        $entry = $this->saveEntry('2026-04-17', 5.5);

        $this->assertSame(0.0, (float) $entry->hours);
        $this->assertSame(5.5, (float) $entry->overtime_hours);
    }

    public function test_inbound_overtime_hours_is_ignored(): void
    {
        $timesheet = $this->makeDraftTimesheet('2026-04-12');
        $token = JWTAuth::fromUser($this->engineerUser);

        $this->withHeaders(['Authorization' => "Bearer {$token}"])
            ->postJson("/api/v1/timesheets/{$timesheet->id}/entries/bulk", [
                'rows' => [
                    [
                        'project_id' => $this->project->id,
                        'work_date' => '2026-04-13',
                        'hours' => 4.0,
                        'overtime_hours' => 99.0,
                    ],
                ],
            ])->assertStatus(200);

        $entry = TimesheetEntry::where('timesheet_id', $timesheet->id)->first();

        $this->assertSame(4.0, (float) $entry->hours);
        $this->assertSame(0.0, (float) $entry->overtime_hours);
    }

    public function test_changing_weekend_days_reclassifies_sunday_as_overtime(): void
    {
        WorkRule::query()->update(['weekend_days' => [0]]);
        cache()->forget('work_rules:current');

        $entry = $this->saveEntry('2026-04-12', 6.0); // Sunday

        $this->assertSame(0.0, (float) $entry->hours);
        $this->assertSame(6.0, (float) $entry->overtime_hours);
    }

    public function test_total_hours_over_24_is_rejected(): void
    {
        $timesheet = $this->makeDraftTimesheet('2026-04-12');
        $token = JWTAuth::fromUser($this->engineerUser);

        $response = $this->withHeaders(['Authorization' => "Bearer {$token}"])
            ->postJson("/api/v1/timesheets/{$timesheet->id}/entries/bulk", [
                'rows' => [
                    [
                        'project_id' => $this->project->id,
                        'work_date' => '2026-04-13',
                        'hours' => 25.0,
                    ],
                ],
            ]);

        $response->assertStatus(422);
    }

    public function test_recompute_stored_split_backfills_unsplit_entries(): void
    {
        $timesheet = $this->makeDraftTimesheet('2026-04-12');
        TimesheetEntry::create([
            'timesheet_id' => $timesheet->id,
            'project_id' => $this->project->id,
            'work_date' => '2026-04-13',
            'hours' => 10.0,
            'overtime_hours' => 0.0,
            'is_billable' => true,
        ]);
        TimesheetEntry::create([
            'timesheet_id' => $timesheet->id,
            'project_id' => $this->project->id,
            'work_date' => '2026-04-18',
            'hours' => 4.0,
            'overtime_hours' => 0.0,
            'is_billable' => true,
        ]);
        $timesheet->update(['total_hours' => 14.0, 'total_overtime' => 0.0]);

        $after = app(\App\Services\TimesheetService::class)->recomputeStoredSplit($timesheet);

        $this->assertSame(8.0, (float) $after->total_hours);
        $this->assertSame(6.0, (float) $after->total_overtime);

        $monday = $after->entries->first(
            fn ($entry) => $entry->work_date->toDateString() === '2026-04-13',
        );
        $saturday = $after->entries->first(
            fn ($entry) => $entry->work_date->toDateString() === '2026-04-18',
        );
        $this->assertNotNull($monday);
        $this->assertNotNull($saturday);
        $this->assertSame(8.0, (float) $monday->hours);
        $this->assertSame(2.0, (float) $monday->overtime_hours);
        $this->assertSame(0.0, (float) $saturday->hours);
        $this->assertSame(4.0, (float) $saturday->overtime_hours);
    }

    public function test_parent_totals_recomputed_after_save(): void
    {
        $timesheet = $this->makeDraftTimesheet('2026-04-12');
        $token = JWTAuth::fromUser($this->engineerUser);

        $this->withHeaders(['Authorization' => "Bearer {$token}"])
            ->postJson("/api/v1/timesheets/{$timesheet->id}/entries/bulk", [
                'rows' => [
                    ['project_id' => $this->project->id, 'work_date' => '2026-04-13', 'hours' => 9.0], // Mon: 8 + 1
                    ['project_id' => $this->project->id, 'work_date' => '2026-04-18', 'hours' => 4.0], // Sat: 0 + 4
                ],
            ])->assertStatus(200);

        $timesheet->refresh();

        $this->assertSame(8.0, (float) $timesheet->total_hours);
        $this->assertSame(5.0, (float) $timesheet->total_overtime);
    }

    private function saveEntry(string $date, float $hours): TimesheetEntry
    {
        $weekStart = \Carbon\Carbon::parse($date)->startOfWeek(\Carbon\Carbon::SUNDAY)->toDateString();
        $timesheet = $this->makeDraftTimesheet($weekStart);

        $token = JWTAuth::fromUser($this->engineerUser);
        $this->withHeaders(['Authorization' => "Bearer {$token}"])
            ->postJson("/api/v1/timesheets/{$timesheet->id}/entries/bulk", [
                'rows' => [
                    [
                        'project_id' => $this->project->id,
                        'work_date' => $date,
                        'hours' => $hours,
                    ],
                ],
            ])->assertStatus(200);

        return TimesheetEntry::where('timesheet_id', $timesheet->id)->firstOrFail();
    }

    private function makeDraftTimesheet(string $weekStart): Timesheet
    {
        $weekStartCarbon = \Carbon\Carbon::parse($weekStart);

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
}
