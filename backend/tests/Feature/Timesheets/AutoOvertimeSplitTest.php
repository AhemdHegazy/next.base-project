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
 * Asserts that bulk-saving timesheet entries auto-splits each day's
 * total hours into regular + overtime based on the work_rules row:
 *   - weekend day → all hours overtime
 *   - weekday → up to standard_hours_per_day regular, rest overtime
 *
 * Inbound `overtime_hours` from the client is silently ignored — the
 * server is the sole source of truth for the split.
 */
class AutoOvertimeSplitTest extends TestCase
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
            'weekend_days' => [5, 6], // Friday + Saturday
        ]);

        $this->engineerUser = User::create([
            'name' => 'Eng', 'email' => 'eng@cyclecraft.test',
            'password' => Hash::make('password'), 'role' => 'user',
        ]);
        $this->engineer = Employee::factory()->create([
            'user_id' => $this->engineerUser->id,
            'hourly_rate_piasters' => 5_000, // 50.00 EGP/h
        ]);

        $client = Client::factory()->create();
        $service = Service::factory()->create();
        $kind = ProjectKind::factory()->create();

        $this->project = Project::factory()->create([
            'client_id' => $client->id,
            'service_id' => $service->id,
            'project_kind_id' => $kind->id,
        ]);
        $this->engineer->projects()->attach($this->project->id, [
            'assigned_at' => now(),
        ]);
    }

    public function test_weekday_under_standard_is_all_regular(): void
    {
        $entry = $this->saveEntry('2026-04-13', 8.0); // Monday

        $this->assertSame(8.0, (float) $entry->hours);
        $this->assertSame(0.0, (float) $entry->overtime_hours);
    }

    public function test_weekday_over_standard_spills_into_overtime(): void
    {
        $entry = $this->saveEntry('2026-04-13', 10.0); // Monday, 8h standard

        $this->assertSame(8.0, (float) $entry->hours);
        $this->assertSame(2.0, (float) $entry->overtime_hours);
    }

    public function test_weekend_day_all_hours_overtime(): void
    {
        // Saturday 2026-04-18 is in the weekend list.
        $entry = $this->saveEntry('2026-04-18', 6.0);

        $this->assertSame(0.0, (float) $entry->hours);
        $this->assertSame(6.0, (float) $entry->overtime_hours);
    }

    public function test_friday_is_also_weekend(): void
    {
        // Friday 2026-04-17.
        $entry = $this->saveEntry('2026-04-17', 5.5);

        $this->assertSame(0.0, (float) $entry->hours);
        $this->assertSame(5.5, (float) $entry->overtime_hours);
    }

    public function test_inbound_overtime_hours_is_ignored(): void
    {
        // Engineer maliciously sends overtime_hours=99; server must ignore it.
        $timesheet = $this->makeDraftTimesheet('2026-04-12');
        $token = JWTAuth::fromUser($this->engineerUser);

        $this->withHeaders(['Authorization' => "Bearer {$token}"])
            ->postJson("/api/v1/timesheets/{$timesheet->id}/entries/bulk", [
                'rows' => [
                    [
                        'project_id' => $this->project->id,
                        'work_date' => '2026-04-13', // Monday
                        'hours' => 4.0,
                        'overtime_hours' => 99.0, // server ignores this
                    ],
                ],
            ])->assertStatus(200);

        $entry = TimesheetEntry::where('timesheet_id', $timesheet->id)->first();

        $this->assertSame(4.0, (float) $entry->hours);
        $this->assertSame(0.0, (float) $entry->overtime_hours);
    }

    public function test_changing_weekend_days_changes_split(): void
    {
        // Switch weekend to Sunday only.
        WorkRule::query()->update(['weekend_days' => [0]]);
        // Bust the WorkRuleService cache so the next save picks it up.
        cache()->forget('work_rules:current');

        // 2026-04-12 is a Sunday; with [0] it's now weekend → all OT.
        $entry = $this->saveEntry('2026-04-12', 6.0);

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

    /**
     * Convenience: post a single-row bulk save and return the resulting entry.
     */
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
