<?php

namespace Tests\Feature\Timesheets;

use App\Enums\TimesheetStatus;
use App\Models\Employee;
use App\Models\Project;
use App\Models\Timesheet;
use App\Models\TimesheetEntry;
use App\Models\User;
use Carbon\Carbon;
use Database\Seeders\FeatureFlagSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Notification;
use Tests\TestCase;
use Tymon\JWTAuth\Facades\JWTAuth;

/**
 * A timesheet row is a week clipped to a calendar month.
 *
 * The worked example throughout is the week of 30 Aug 2026, which straddles a
 * month end and therefore yields two sheets — 30–31 Aug and 1–5 Sep — each
 * submitted and approved on its own.
 */
class MonthBoundarySegmentTest extends TestCase
{
    use RefreshDatabase;

    private const HEAD_START = '2026-08-30'; // Sunday
    private const HEAD_END = '2026-08-31';   // Monday, month end
    private const TAIL_START = '2026-09-01'; // Tuesday
    private const TAIL_END = '2026-09-05';   // Saturday

    private User $admin;
    private User $engineerUser;
    private Employee $engineerEmployee;
    private Project $project;

    protected function setUp(): void
    {
        parent::setUp();

        Notification::fake();
        $this->seed(FeatureFlagSeeder::class);

        $this->admin = $this->makeUser('admin');
        $this->engineerUser = $this->makeUser('user');
        $this->engineerEmployee = Employee::factory()->create(['user_id' => $this->engineerUser->id]);

        $this->project = Project::factory()->create();
        $this->project->employees()->attach($this->engineerEmployee->id, [
            'role' => 'member', 'assigned_at' => '2026-01-01',
        ]);
    }

    private function makeUser(string $role): User
    {
        return User::create([
            'name' => ucfirst($role).'-'.fake()->unique()->userName(),
            'email' => fake()->unique()->safeEmail(),
            'password' => Hash::make('password'),
            'role' => $role,
        ]);
    }

    private function as(User $user): self
    {
        app('auth')->forgetGuards();
        app('tymon.jwt')->unsetToken();

        return $this->withHeaders(['Authorization' => 'Bearer '.JWTAuth::fromUser($user)]);
    }

    /** POST /timesheets with any day of a segment. */
    private function open(string $day): array
    {
        return $this->as($this->engineerUser)
            ->postJson('/api/v1/timesheets', ['week_start_date' => $day])
            ->assertOk()
            ->json('data');
    }

    // -------------------------------------------------------------- resolving

    public function test_a_day_in_the_head_month_opens_the_head_segment(): void
    {
        foreach ([self::HEAD_START, self::HEAD_END] as $day) {
            $sheet = $this->open($day);

            $this->assertSame(self::HEAD_START, $sheet['week_start_date'], "opening {$day}");
            $this->assertSame(self::HEAD_END, $sheet['week_end_date'], "opening {$day}");
        }
    }

    /**
     * The sharpest bug this fixes: asking for 3 Sep used to snap back to the
     * 30 Aug Sunday and hand the engineer a sheet belonging to August.
     */
    public function test_a_day_in_the_tail_month_opens_the_tail_segment(): void
    {
        foreach ([self::TAIL_START, '2026-09-03', self::TAIL_END] as $day) {
            $sheet = $this->open($day);

            $this->assertSame(self::TAIL_START, $sheet['week_start_date'], "opening {$day}");
            $this->assertSame(self::TAIL_END, $sheet['week_end_date'], "opening {$day}");
        }
    }

    public function test_the_two_segments_are_different_sheets(): void
    {
        $head = $this->open(self::HEAD_START);
        $tail = $this->open(self::TAIL_START);

        $this->assertNotSame($head['id'], $tail['id']);
        $this->assertSame(8, $head['month']);
        $this->assertSame(9, $tail['month']);
    }

    public function test_opening_the_same_segment_twice_is_idempotent(): void
    {
        $first = $this->open('2026-09-02');
        $second = $this->open('2026-09-04');

        $this->assertSame($first['id'], $second['id']);
        $this->assertSame(1, Timesheet::where('week_start_date', self::TAIL_START)->count());
    }

    public function test_a_week_inside_one_month_is_still_a_full_week(): void
    {
        $sheet = $this->open('2026-08-05'); // Wednesday

        $this->assertSame('2026-08-02', $sheet['week_start_date']);
        $this->assertSame('2026-08-08', $sheet['week_end_date']);
    }

    /** The invariant, asserted against every week of a straddling year. */
    public function test_no_segment_ever_crosses_a_month(): void
    {
        $day = Carbon::parse('2026-01-01');

        while ($day->year === 2026) {
            $sheet = $this->open($day->toDateString());

            $this->assertSame(
                Carbon::parse($sheet['week_start_date'])->format('Y-m'),
                Carbon::parse($sheet['week_end_date'])->format('Y-m'),
                "segment opened from {$day->toDateString()} crosses a month",
            );

            $day->addDays(5);
        }
    }

    // ------------------------------------------------------- separate submits

    public function test_submitting_one_segment_leaves_the_other_untouched(): void
    {
        $head = $this->open(self::HEAD_START);
        $tail = $this->open(self::TAIL_START);

        $this->saveHours($head['id'], [self::HEAD_START, self::HEAD_END]);
        $this->saveHours($tail['id'], [self::TAIL_START, '2026-09-02']);

        $this->as($this->engineerUser)
            ->postJson("/api/v1/timesheets/{$head['id']}/submit")
            ->assertOk()
            ->assertJsonPath('data.status', 'submitted')
            ->assertJsonPath('data.submitted_through', self::HEAD_END);

        // August can now be approved without September being involved at all.
        $this->as($this->admin)
            ->postJson("/api/v1/timesheets/{$head['id']}/approve")
            ->assertOk()
            ->assertJsonPath('data.approved_through', self::HEAD_END)
            ->assertJsonPath('data.is_fully_approved', true);

        $this->assertSame(TimesheetStatus::Draft, Timesheet::find($tail['id'])->status);

        // ...and September is still fully editable.
        $this->as($this->engineerUser)
            ->postJson("/api/v1/timesheets/{$tail['id']}/entries/bulk", [
                'rows' => [[
                    'project_id' => $this->project->id,
                    'work_date' => self::TAIL_END,
                    'hours' => 4.0,
                ]],
            ])
            ->assertOk();
    }

    /**
     * Partial submit still works INSIDE a segment — the two features compose.
     */
    public function test_a_segment_can_still_be_partially_submitted(): void
    {
        $tail = $this->open(self::TAIL_START);
        $this->saveHours($tail['id'], [self::TAIL_START, '2026-09-02', '2026-09-03', self::TAIL_END]);

        $this->as($this->engineerUser)
            ->postJson("/api/v1/timesheets/{$tail['id']}/submit", ['through_date' => '2026-09-02'])
            ->assertOk()
            ->assertJsonPath('data.submitted_through', '2026-09-02')
            ->assertJsonPath('data.open_from', '2026-09-03')
            ->assertJsonPath('data.has_open_days', true);
    }

    /** A cut-off past the segment's own end is out of range, as it always was. */
    public function test_a_cutoff_beyond_the_segment_is_refused(): void
    {
        $head = $this->open(self::HEAD_START);
        $this->saveHours($head['id'], [self::HEAD_START]);

        $this->as($this->engineerUser)
            ->postJson("/api/v1/timesheets/{$head['id']}/submit", ['through_date' => '2026-09-02'])
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'CANNOT_SUBMIT');
    }

    /** @param list<string> $dates */
    private function saveHours(string $timesheetId, array $dates): void
    {
        $this->as($this->engineerUser)
            ->postJson("/api/v1/timesheets/{$timesheetId}/entries/bulk", [
                'rows' => array_map(fn (string $date) => [
                    'project_id' => $this->project->id,
                    'work_date' => $date,
                    'hours' => 2.0,
                ], $dates),
            ])
            ->assertOk();
    }

    // ------------------------------------------------------------- migrating

    /** The straddling shape that existed before this change. */
    private function legacyWeek(array $overrides = []): Timesheet
    {
        $sheet = Timesheet::create(array_merge([
            'employee_id' => $this->engineerEmployee->id,
            'week_start_date' => self::HEAD_START,
            'week_end_date' => self::TAIL_END,
            'month' => 8,
            'year' => 2026,
            'status' => TimesheetStatus::Draft->value,
            'total_hours' => 0,
            'total_overtime' => 0,
        ], $overrides));

        $total = 0.0;
        for ($i = 0; $i < 7; $i++) {
            TimesheetEntry::create([
                'timesheet_id' => $sheet->id,
                'project_id' => $this->project->id,
                'work_date' => Carbon::parse(self::HEAD_START)->addDays($i)->toDateString(),
                'hours' => 2.0,
                'overtime_hours' => 0.0,
                'is_billable' => true,
            ]);
            $total += 2.0;
        }

        $sheet->update(['total_hours' => $total]);

        return $sheet->fresh();
    }

    private function runSplitMigration(string $direction = 'up'): void
    {
        $migration = require database_path(
            'migrations/2026_09_02_150000_split_timesheets_at_month_boundary.php',
        );

        $migration->{$direction}();
    }

    /** @return array<string, float> hours keyed by 'YYYY-MM' */
    private function hoursByMonth(): array
    {
        return DB::table('timesheet_entries')
            ->selectRaw("DATE_FORMAT(work_date, '%Y-%m') AS ym, SUM(hours) AS hours")
            ->groupBy('ym')
            ->pluck('hours', 'ym')
            ->map(fn ($h) => (float) $h)
            ->all();
    }

    public function test_the_migration_splits_a_straddling_week_in_two(): void
    {
        $sheet = $this->legacyWeek();
        $before = $this->hoursByMonth();

        $this->runSplitMigration();

        $head = Timesheet::find($sheet->id);
        $tail = Timesheet::where('employee_id', $this->engineerEmployee->id)
            ->where('week_start_date', self::TAIL_START)
            ->firstOrFail();

        $this->assertSame(self::HEAD_END, $head->week_end_date->toDateString());
        $this->assertSame(self::TAIL_END, $tail->week_end_date->toDateString());
        $this->assertSame(8, $head->month);
        $this->assertSame(9, $tail->month);

        $this->assertSame(2, $head->entries()->count());
        $this->assertSame(5, $tail->entries()->count());
        $this->assertEqualsWithDelta(4.0, (float) $head->total_hours, 0.01);
        $this->assertEqualsWithDelta(10.0, (float) $tail->total_hours, 0.01);

        // The point of the whole exercise: no hour moved between months.
        $this->assertSame($before, $this->hoursByMonth());
    }

    public function test_the_migration_clamps_watermarks_into_each_segment(): void
    {
        // Submitted and approved through 1 Sep — a prefix reaching into the tail.
        $sheet = $this->legacyWeek([
            'status' => TimesheetStatus::Approved->value,
            'submitted_through' => self::TAIL_START,
            'approved_through' => self::TAIL_START,
        ]);

        $this->runSplitMigration();

        $head = Timesheet::find($sheet->id);
        $tail = Timesheet::where('week_start_date', self::TAIL_START)->firstOrFail();

        // The head is wholly inside the approved prefix.
        $this->assertSame(self::HEAD_END, $head->approved_through->toDateString());
        $this->assertSame(TimesheetStatus::Approved, $head->status);

        // The tail is approved only through its first day; the rest reopens.
        $this->assertSame(self::TAIL_START, $tail->approved_through->toDateString());
        $this->assertSame('2026-09-02', $tail->openFrom()->toDateString());
    }

    public function test_a_prefix_that_stops_in_the_head_leaves_the_tail_open(): void
    {
        $sheet = $this->legacyWeek([
            'status' => TimesheetStatus::Submitted->value,
            'submitted_through' => self::HEAD_END,
        ]);

        $this->runSplitMigration();

        $head = Timesheet::find($sheet->id);
        $tail = Timesheet::where('week_start_date', self::TAIL_START)->firstOrFail();

        $this->assertSame(TimesheetStatus::Submitted, $head->status);
        $this->assertSame(self::HEAD_END, $head->submitted_through->toDateString());

        $this->assertSame(TimesheetStatus::Draft, $tail->status);
        $this->assertNull($tail->submitted_through);
        $this->assertNull($tail->approved_through);
    }

    public function test_the_migration_leaves_a_non_straddling_week_alone(): void
    {
        $sheet = Timesheet::create([
            'employee_id' => $this->engineerEmployee->id,
            'week_start_date' => '2026-08-02',
            'week_end_date' => '2026-08-08',
            'month' => 8,
            'year' => 2026,
            'status' => TimesheetStatus::Draft->value,
            'total_hours' => 0,
            'total_overtime' => 0,
        ]);

        $this->runSplitMigration();

        $this->assertSame('2026-08-08', $sheet->fresh()->week_end_date->toDateString());
        $this->assertSame(1, Timesheet::count());
    }

    public function test_the_migration_rolls_back_into_whole_weeks(): void
    {
        $sheet = $this->legacyWeek();
        $before = $this->hoursByMonth();

        $this->runSplitMigration();
        $this->assertSame(2, Timesheet::count());

        $this->runSplitMigration('down');

        $this->assertSame(1, Timesheet::count());
        $merged = Timesheet::find($sheet->id);
        $this->assertSame(self::HEAD_START, $merged->week_start_date->toDateString());
        $this->assertSame(self::TAIL_END, $merged->week_end_date->toDateString());
        $this->assertSame(7, $merged->entries()->count());
        $this->assertEqualsWithDelta(14.0, (float) $merged->total_hours, 0.01);
        $this->assertSame($before, $this->hoursByMonth());
    }

    /** Running up() twice must not create a third row or double the hours. */
    public function test_the_migration_is_idempotent(): void
    {
        $this->legacyWeek();

        $this->runSplitMigration();
        $this->runSplitMigration();

        $this->assertSame(2, Timesheet::count());
        $this->assertEqualsWithDelta(
            14.0,
            (float) Timesheet::sum('total_hours'),
            0.01,
        );
    }
}
