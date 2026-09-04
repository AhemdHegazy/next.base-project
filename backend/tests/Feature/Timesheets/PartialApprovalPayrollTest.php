<?php

namespace Tests\Feature\Timesheets;

use App\Enums\TimesheetStatus;
use App\Models\Employee;
use App\Models\Project;
use App\Models\Timesheet;
use App\Models\TimesheetEntry;
use App\Models\User;
use App\Services\TimesheetService;
use Carbon\Carbon;
use Database\Seeders\FeatureFlagSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Notification;
use Tests\TestCase;

/**
 * Partial approval and the month close — the money path.
 *
 * Kept apart from PartialSubmitTest so a payroll regression is unmistakable.
 *
 * The week under test is Sun 30 Aug 2026 – Sat 5 Sep 2026: it straddles a
 * month boundary, which is the case the customer actually hit. Approving it
 * only through 31 Aug must put those two days in August and leave September
 * with nothing until the tail is approved as well.
 *
 * This also covers the month-attribution fix. `timesheets.month` is derived
 * from the week's SUNDAY, so before this change the whole week counted as
 * August — including the September days.
 */
class PartialApprovalPayrollTest extends TestCase
{
    use RefreshDatabase;

    private const WEEK_START = '2026-08-30'; // Sunday
    private const WEEK_END = '2026-09-05';   // Saturday
    private const AUG_END = '2026-08-31';

    private User $admin;
    private User $engineerUser;
    private Employee $engineerEmployee;
    private Project $project;
    private Timesheet $timesheet;

    protected function setUp(): void
    {
        parent::setUp();

        Notification::fake();
        $this->seed(FeatureFlagSeeder::class);

        $this->admin = User::create([
            'name' => 'Admin-'.fake()->unique()->userName(),
            'email' => fake()->unique()->safeEmail(),
            'password' => Hash::make('password'),
            'role' => 'admin',
        ]);

        $this->engineerUser = User::create([
            'name' => 'Eng-'.fake()->unique()->userName(),
            'email' => fake()->unique()->safeEmail(),
            'password' => Hash::make('password'),
            'role' => 'user',
        ]);
        $this->engineerEmployee = Employee::factory()->create([
            'user_id' => $this->engineerUser->id,
        ]);

        $this->project = Project::factory()->create();
        $this->project->employees()->attach($this->engineerEmployee->id, [
            'role' => 'member', 'assigned_at' => '2026-01-01',
        ]);

        $weekStart = Carbon::parse(self::WEEK_START);

        $this->timesheet = Timesheet::create([
            'employee_id' => $this->engineerEmployee->id,
            'week_start_date' => self::WEEK_START,
            'week_end_date' => self::WEEK_END,
            // Denormalised from the SUNDAY — deliberately "August" even
            // though five of the seven days are September.
            'month' => (int) $weekStart->format('n'),
            'year' => (int) $weekStart->format('Y'),
            'status' => TimesheetStatus::Draft->value,
            'total_hours' => 14.0,
            'total_overtime' => 0.0,
        ]);

        // 2h every day: 4h in August (30th, 31st), 10h in September (1st–5th).
        for ($day = 0; $day < 7; $day++) {
            TimesheetEntry::create([
                'timesheet_id' => $this->timesheet->id,
                'project_id' => $this->project->id,
                'work_date' => $weekStart->copy()->addDays($day)->toDateString(),
                'hours' => 2.0,
                'overtime_hours' => 0.0,
                'is_billable' => true,
            ]);
        }
    }

    private function service(): TimesheetService
    {
        return app(TimesheetService::class);
    }

    private function summaryHours(int $year, int $month): float
    {
        return (float) $this->service()
            ->monthlySummary($year, $month)
            ->sum(fn (array $row) => (float) $row['total_hours']);
    }

    public function test_month_boundary_week_can_be_approved_through_month_end(): void
    {
        // Submit and approve only the August half.
        $this->service()->submit($this->timesheet, Carbon::parse(self::AUG_END));
        $this->service()->approve($this->timesheet->fresh(), $this->admin);

        $sheet = $this->timesheet->fresh();
        $this->assertSame(self::AUG_END, $sheet->approved_through?->toDateString());
        $this->assertTrue($sheet->hasOpenDays());
        $this->assertSame('2026-09-01', $sheet->openFrom()->toDateString());

        // August sees its two days; September sees nothing yet.
        $this->assertEqualsWithDelta(4.0, $this->summaryHours(2026, 8), 0.01);
        $this->assertEqualsWithDelta(0.0, $this->summaryHours(2026, 9), 0.01);
    }

    public function test_approving_the_tail_releases_the_september_hours(): void
    {
        $this->service()->submit($this->timesheet, Carbon::parse(self::AUG_END));
        $this->service()->approve($this->timesheet->fresh(), $this->admin);

        $this->service()->submit($this->timesheet->fresh(), Carbon::parse(self::WEEK_END));
        $this->service()->approve($this->timesheet->fresh(), $this->admin);

        $this->assertTrue($this->timesheet->fresh()->isFullyApproved());

        // August is unchanged — approving September must not move August's
        // closed numbers.
        $this->assertEqualsWithDelta(4.0, $this->summaryHours(2026, 8), 0.01);
        $this->assertEqualsWithDelta(10.0, $this->summaryHours(2026, 9), 0.01);
    }

    /**
     * Hours land in the month they were WORKED, not the month of their week's
     * Sunday. Payroll has always filtered on `work_date`; this is the summary
     * catching up, and it is what makes a month close correct.
     */
    public function test_fully_approved_straddling_week_splits_across_both_months(): void
    {
        $this->service()->submit($this->timesheet, null);
        $this->service()->approve($this->timesheet->fresh(), $this->admin);

        $this->assertEqualsWithDelta(4.0, $this->summaryHours(2026, 8), 0.01);
        $this->assertEqualsWithDelta(10.0, $this->summaryHours(2026, 9), 0.01);
    }

    public function test_unapproved_hours_never_reach_the_summary(): void
    {
        // Submitted but not approved: pending is not payable.
        $this->service()->submit($this->timesheet, Carbon::parse(self::AUG_END));

        $this->assertEqualsWithDelta(0.0, $this->summaryHours(2026, 8), 0.01);
        $this->assertEqualsWithDelta(0.0, $this->summaryHours(2026, 9), 0.01);
    }

    /**
     * A rejected week keeps its approved prefix.
     *
     * Those days were approved and may already have been paid; sending the
     * tail back must not retract them.
     */
    public function test_rejecting_the_tail_keeps_the_approved_prefix_payable(): void
    {
        $this->service()->submit($this->timesheet, Carbon::parse(self::AUG_END));
        $this->service()->approve($this->timesheet->fresh(), $this->admin);

        $this->service()->submit($this->timesheet->fresh(), Carbon::parse(self::WEEK_END));
        $this->service()->reject($this->timesheet->fresh(), $this->admin, 'September needs a recheck.');

        $sheet = $this->timesheet->fresh();
        $this->assertSame(TimesheetStatus::Rejected, $sheet->status);
        $this->assertSame(self::AUG_END, $sheet->approved_through?->toDateString());

        $this->assertEqualsWithDelta(4.0, $this->summaryHours(2026, 8), 0.01);
        $this->assertEqualsWithDelta(0.0, $this->summaryHours(2026, 9), 0.01);
    }
}
