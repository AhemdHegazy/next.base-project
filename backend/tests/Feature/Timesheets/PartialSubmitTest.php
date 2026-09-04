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
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Notification;
use Tests\TestCase;
use Tymon\JWTAuth\Facades\JWTAuth;

/**
 * Partial submit — "submit through a date".
 *
 * A timesheet row IS one week, so before this feature submitting on Wednesday
 * locked Thursday through Saturday too, and a week straddling a month end
 * could never have just its first month's days approved.
 *
 * The week under test is Sun 2 Aug 2026 – Sat 8 Aug 2026, with 2 hours logged
 * every day, so any cut-off has hours on both sides of it.
 */
class PartialSubmitTest extends TestCase
{
    use RefreshDatabase;

    private const WEEK_START = '2026-08-02'; // Sunday
    private const WEEK_END = '2026-08-08';   // Saturday
    private const WED = '2026-08-05';
    private const THU = '2026-08-06';

    private User $admin;
    private User $managerUser;
    private Employee $managerEmployee;
    private User $engineerUser;
    private Employee $engineerEmployee;
    private User $otherEngineerUser;
    private Project $project;

    protected function setUp(): void
    {
        parent::setUp();

        Notification::fake();
        $this->seed(FeatureFlagSeeder::class);

        $this->admin = $this->makeUser('admin');

        $this->managerUser = $this->makeUser('manager');
        $this->managerEmployee = Employee::factory()->create(['user_id' => $this->managerUser->id]);

        $this->engineerUser = $this->makeUser('user');
        $this->engineerEmployee = Employee::factory()->create(['user_id' => $this->engineerUser->id]);

        $this->otherEngineerUser = $this->makeUser('user');
        Employee::factory()->create(['user_id' => $this->otherEngineerUser->id]);

        $this->project = Project::factory()->create([
            'project_manager_id' => $this->managerEmployee->id,
        ]);
        $this->project->managers()->attach($this->managerEmployee->id);
        $this->project->employees()->attach($this->engineerEmployee->id, [
            'role' => 'member', 'assigned_at' => now()->toDateString(),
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

    /** A draft week with `$hoursPerDay` on every day. */
    private function week(
        string $start = self::WEEK_START,
        string $end = self::WEEK_END,
        float $hoursPerDay = 2.0,
    ): Timesheet {
        $weekStart = Carbon::parse($start);

        $ts = Timesheet::create([
            'employee_id' => $this->engineerEmployee->id,
            'week_start_date' => $weekStart->toDateString(),
            'week_end_date' => Carbon::parse($end)->toDateString(),
            'month' => (int) $weekStart->format('n'),
            'year' => (int) $weekStart->format('Y'),
            'status' => TimesheetStatus::Draft->value,
            'total_hours' => 0,
            'total_overtime' => 0,
        ]);

        $total = 0.0;
        for ($day = 0; $day < 7; $day++) {
            TimesheetEntry::create([
                'timesheet_id' => $ts->id,
                'project_id' => $this->project->id,
                'work_date' => $weekStart->copy()->addDays($day)->toDateString(),
                'hours' => $hoursPerDay,
                'overtime_hours' => 0.0,
                'is_billable' => true,
            ]);
            $total += $hoursPerDay;
        }

        $ts->update(['total_hours' => $total]);

        return $ts->fresh();
    }

    /** Bulk-save payload for a single day. */
    private function rowsFor(string ...$dates): array
    {
        return array_map(fn (string $date) => [
            'project_id' => $this->project->id,
            'work_date' => $date,
            'hours' => 3.0,
        ], $dates);
    }

    // ------------------------------------------------------------ submitting

    public function test_submitting_through_a_mid_week_date_locks_only_that_range(): void
    {
        $ts = $this->week();

        $response = $this->as($this->engineerUser)
            ->postJson("/api/v1/timesheets/{$ts->id}/submit", ['through_date' => self::WED]);

        $response->assertOk()
            ->assertJsonPath('data.status', 'submitted')
            ->assertJsonPath('data.submitted_through', self::WED)
            ->assertJsonPath('data.approved_through', null)
            ->assertJsonPath('data.open_from', self::THU)
            ->assertJsonPath('data.has_open_days', true);
    }

    public function test_omitting_through_date_submits_the_whole_week(): void
    {
        $ts = $this->week();

        $this->as($this->engineerUser)
            ->postJson("/api/v1/timesheets/{$ts->id}/submit")
            ->assertOk()
            ->assertJsonPath('data.submitted_through', self::WEEK_END)
            ->assertJsonPath('data.has_open_days', false);
    }

    public function test_hours_can_still_be_saved_after_the_cutoff_while_pending(): void
    {
        $ts = $this->week();
        $this->as($this->engineerUser)
            ->postJson("/api/v1/timesheets/{$ts->id}/submit", ['through_date' => self::WED])
            ->assertOk();

        // The whole point of the feature: Thursday onward is still editable.
        $this->as($this->engineerUser)
            ->postJson("/api/v1/timesheets/{$ts->id}/entries/bulk", [
                'rows' => $this->rowsFor(self::THU, '2026-08-07', self::WEEK_END),
            ])
            ->assertOk();
    }

    public function test_saving_a_locked_date_is_rejected(): void
    {
        $ts = $this->week();
        $this->as($this->engineerUser)
            ->postJson("/api/v1/timesheets/{$ts->id}/submit", ['through_date' => self::WED])
            ->assertOk();

        $this->as($this->engineerUser)
            ->postJson("/api/v1/timesheets/{$ts->id}/entries/bulk", [
                'rows' => $this->rowsFor('2026-08-03', self::THU),
            ])
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'TIMESHEET_DATE_LOCKED');
    }

    /**
     * The regression guard for the partial wipe-and-replace.
     *
     * `bulkSaveEntries` deletes and reinserts only the open range now, so the
     * locked entries have to survive AND still count toward the week total —
     * which is why the total is summed from the DB rather than accumulated
     * from the incoming rows.
     */
    public function test_partial_save_preserves_locked_entries_and_week_total(): void
    {
        $ts = $this->week(hoursPerDay: 2.0); // 14h across the week

        $this->as($this->engineerUser)
            ->postJson("/api/v1/timesheets/{$ts->id}/submit", ['through_date' => self::WED])
            ->assertOk();

        // Replace the open tail (Thu–Sat) with 3h/day = 9h.
        $this->as($this->engineerUser)
            ->postJson("/api/v1/timesheets/{$ts->id}/entries/bulk", [
                'rows' => $this->rowsFor(self::THU, '2026-08-07', self::WEEK_END),
            ])
            ->assertOk();

        // Sun–Wed (4 days x 2h) untouched.
        $this->assertSame(4, TimesheetEntry::where('timesheet_id', $ts->id)
            ->where('work_date', '<=', self::WED)->count());
        $this->assertEqualsWithDelta(8.0, (float) TimesheetEntry::where('timesheet_id', $ts->id)
            ->where('work_date', '<=', self::WED)->sum('hours'), 0.01);

        // 8 locked + 9 open — not just the 9 that were sent.
        $this->assertEqualsWithDelta(17.0, (float) $ts->fresh()->total_hours, 0.01);
    }

    // ------------------------------------------------------------- approving

    public function test_partial_approve_leaves_the_tail_editable(): void
    {
        $ts = $this->week();
        $this->as($this->engineerUser)
            ->postJson("/api/v1/timesheets/{$ts->id}/submit", ['through_date' => self::WED])
            ->assertOk();

        $this->as($this->admin)
            ->postJson("/api/v1/timesheets/{$ts->id}/approve")
            ->assertOk()
            ->assertJsonPath('data.status', 'approved')
            ->assertJsonPath('data.approved_through', self::WED)
            ->assertJsonPath('data.is_partially_approved', true)
            ->assertJsonPath('data.is_fully_approved', false)
            ->assertJsonPath('data.has_open_days', true);

        // An approved sheet used to be entirely frozen; the tail must not be.
        $this->as($this->engineerUser)
            ->postJson("/api/v1/timesheets/{$ts->id}/entries/bulk", [
                'rows' => $this->rowsFor(self::THU),
            ])
            ->assertOk();
    }

    public function test_resubmitting_the_tail_advances_the_watermarks(): void
    {
        $ts = $this->week();
        $this->as($this->engineerUser)
            ->postJson("/api/v1/timesheets/{$ts->id}/submit", ['through_date' => self::WED])
            ->assertOk();
        $this->as($this->admin)->postJson("/api/v1/timesheets/{$ts->id}/approve")->assertOk();

        $this->as($this->engineerUser)
            ->postJson("/api/v1/timesheets/{$ts->id}/submit", ['through_date' => self::WEEK_END])
            ->assertOk()
            ->assertJsonPath('data.status', 'submitted')
            ->assertJsonPath('data.submitted_through', self::WEEK_END)
            // The already-approved prefix is untouched by a new submission.
            ->assertJsonPath('data.approved_through', self::WED);

        $this->as($this->admin)
            ->postJson("/api/v1/timesheets/{$ts->id}/approve")
            ->assertOk()
            ->assertJsonPath('data.approved_through', self::WEEK_END)
            ->assertJsonPath('data.is_fully_approved', true)
            ->assertJsonPath('data.has_open_days', false);
    }

    public function test_reject_reopens_only_the_pending_range(): void
    {
        $ts = $this->week();
        $this->as($this->engineerUser)
            ->postJson("/api/v1/timesheets/{$ts->id}/submit", ['through_date' => self::WED])
            ->assertOk();
        $this->as($this->admin)->postJson("/api/v1/timesheets/{$ts->id}/approve")->assertOk();

        $this->as($this->engineerUser)
            ->postJson("/api/v1/timesheets/{$ts->id}/submit", ['through_date' => self::WEEK_END])
            ->assertOk();

        $this->as($this->admin)
            ->postJson("/api/v1/timesheets/{$ts->id}/reject", ['reason' => 'Friday looks wrong.'])
            ->assertOk()
            ->assertJsonPath('data.status', 'rejected')
            // Falls back to the approved watermark, not to nothing.
            ->assertJsonPath('data.submitted_through', self::WED)
            ->assertJsonPath('data.approved_through', self::WED)
            ->assertJsonPath('data.open_from', self::THU);

        // The rejected tail is editable again...
        $this->as($this->engineerUser)
            ->postJson("/api/v1/timesheets/{$ts->id}/entries/bulk", [
                'rows' => $this->rowsFor(self::THU),
            ])
            ->assertOk();

        // ...but the approved prefix is still frozen.
        $this->as($this->engineerUser)
            ->postJson("/api/v1/timesheets/{$ts->id}/entries/bulk", [
                'rows' => $this->rowsFor('2026-08-03'),
            ])
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'TIMESHEET_DATE_LOCKED');
    }

    // ------------------------------------------------------- cut-off validity

    public function test_cutoff_before_the_open_range_is_refused(): void
    {
        $ts = $this->week();
        $this->as($this->engineerUser)
            ->postJson("/api/v1/timesheets/{$ts->id}/submit", ['through_date' => self::WED])
            ->assertOk();
        $this->as($this->admin)->postJson("/api/v1/timesheets/{$ts->id}/approve")->assertOk();

        $this->as($this->engineerUser)
            ->postJson("/api/v1/timesheets/{$ts->id}/submit", ['through_date' => '2026-08-03'])
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'CANNOT_SUBMIT');
    }

    public function test_cutoff_outside_the_week_is_refused(): void
    {
        $ts = $this->week();

        $this->as($this->engineerUser)
            ->postJson("/api/v1/timesheets/{$ts->id}/submit", ['through_date' => '2026-08-12'])
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'CANNOT_SUBMIT');
    }

    public function test_a_range_with_no_hours_is_refused(): void
    {
        // Hours only on the Sunday, so Mon–Wed is an empty range. Clear the
        // week first — (timesheet_id, project_id, work_date) is unique.
        $ts = $this->week(hoursPerDay: 0.0);
        TimesheetEntry::where('timesheet_id', $ts->id)->delete();
        TimesheetEntry::create([
            'timesheet_id' => $ts->id,
            'project_id' => $this->project->id,
            'work_date' => self::WEEK_START,
            'hours' => 4.0,
            'overtime_hours' => 0.0,
            'is_billable' => true,
        ]);

        $this->as($this->engineerUser)
            ->postJson("/api/v1/timesheets/{$ts->id}/submit", ['through_date' => self::WEEK_START])
            ->assertOk();
        $this->as($this->admin)->postJson("/api/v1/timesheets/{$ts->id}/approve")->assertOk();

        $this->as($this->engineerUser)
            ->postJson("/api/v1/timesheets/{$ts->id}/submit", ['through_date' => self::WED])
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'CANNOT_SUBMIT');
    }

    /**
     * ...but closing an empty TAIL at the end of the week is allowed.
     *
     * Without this exemption a week whose last days are genuinely empty could
     * never reach `approved_through = week_end_date`, so nothing downstream
     * could ever call the week closed.
     */
    public function test_closing_an_empty_tail_at_week_end_is_allowed(): void
    {
        $ts = $this->week(hoursPerDay: 0.0);
        TimesheetEntry::where('timesheet_id', $ts->id)->delete();
        TimesheetEntry::create([
            'timesheet_id' => $ts->id,
            'project_id' => $this->project->id,
            'work_date' => self::WEEK_START,
            'hours' => 4.0,
            'overtime_hours' => 0.0,
            'is_billable' => true,
        ]);

        $this->as($this->engineerUser)
            ->postJson("/api/v1/timesheets/{$ts->id}/submit", ['through_date' => self::WEEK_START])
            ->assertOk();
        $this->as($this->admin)->postJson("/api/v1/timesheets/{$ts->id}/approve")->assertOk();

        $this->as($this->engineerUser)
            ->postJson("/api/v1/timesheets/{$ts->id}/submit", ['through_date' => self::WEEK_END])
            ->assertOk()
            ->assertJsonPath('data.submitted_through', self::WEEK_END);
    }

    public function test_cannot_extend_a_submission_that_is_still_pending(): void
    {
        $ts = $this->week();
        $this->as($this->engineerUser)
            ->postJson("/api/v1/timesheets/{$ts->id}/submit", ['through_date' => self::WED])
            ->assertOk();

        $this->as($this->engineerUser)
            ->postJson("/api/v1/timesheets/{$ts->id}/submit", ['through_date' => self::WEEK_END])
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'CANNOT_SUBMIT');
    }

    // ----------------------------------------------------------------- reopen

    public function test_reviewer_can_reopen_an_approved_range(): void
    {
        $ts = $this->week();
        $this->as($this->engineerUser)
            ->postJson("/api/v1/timesheets/{$ts->id}/submit", ['through_date' => self::WEEK_END])
            ->assertOk();
        $this->as($this->admin)->postJson("/api/v1/timesheets/{$ts->id}/approve")->assertOk();

        $this->as($this->admin)
            ->postJson("/api/v1/timesheets/{$ts->id}/reopen", [
                'from_date' => self::THU,
                'reason' => 'Wrong cut-off, Thursday needs fixing.',
            ])
            ->assertOk()
            ->assertJsonPath('data.approved_through', self::WED)
            ->assertJsonPath('data.submitted_through', self::WED)
            ->assertJsonPath('data.open_from', self::THU)
            ->assertJsonPath('data.has_open_days', true);

        $this->as($this->engineerUser)
            ->postJson("/api/v1/timesheets/{$ts->id}/entries/bulk", [
                'rows' => $this->rowsFor(self::THU),
            ])
            ->assertOk();
    }

    public function test_reopening_the_whole_week_returns_it_to_draft(): void
    {
        $ts = $this->week();
        $this->as($this->engineerUser)
            ->postJson("/api/v1/timesheets/{$ts->id}/submit")->assertOk();
        $this->as($this->admin)->postJson("/api/v1/timesheets/{$ts->id}/approve")->assertOk();

        $this->as($this->admin)
            ->postJson("/api/v1/timesheets/{$ts->id}/reopen", [
                'from_date' => self::WEEK_START,
                'reason' => 'Approved by mistake.',
            ])
            ->assertOk()
            ->assertJsonPath('data.status', 'draft')
            ->assertJsonPath('data.approved_through', null)
            ->assertJsonPath('data.submitted_through', null)
            ->assertJsonPath('data.open_from', self::WEEK_START);
    }

    public function test_engineer_cannot_reopen_their_own_week(): void
    {
        $ts = $this->week();
        $this->as($this->engineerUser)
            ->postJson("/api/v1/timesheets/{$ts->id}/submit")->assertOk();
        $this->as($this->admin)->postJson("/api/v1/timesheets/{$ts->id}/approve")->assertOk();

        // Reopening your own approved week would let you rewrite hours that
        // payroll has already paid.
        $this->as($this->engineerUser)
            ->postJson("/api/v1/timesheets/{$ts->id}/reopen", [
                'from_date' => self::WEEK_START,
                'reason' => 'Let me back in please.',
            ])
            ->assertStatus(403);
    }

    public function test_reopening_an_already_open_day_is_refused(): void
    {
        $ts = $this->week();
        $this->as($this->engineerUser)
            ->postJson("/api/v1/timesheets/{$ts->id}/submit", ['through_date' => self::WED])
            ->assertOk();
        $this->as($this->admin)->postJson("/api/v1/timesheets/{$ts->id}/approve")->assertOk();

        $this->as($this->admin)
            ->postJson("/api/v1/timesheets/{$ts->id}/reopen", [
                'from_date' => self::WEEK_END,
                'reason' => 'Nothing to do here.',
            ])
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'CANNOT_REOPEN');
    }

    // ------------------------------------------------------------ permissions

    public function test_another_engineer_cannot_submit_someone_elses_week(): void
    {
        $ts = $this->week();

        $this->as($this->otherEngineerUser)
            ->postJson("/api/v1/timesheets/{$ts->id}/submit", ['through_date' => self::WED])
            ->assertStatus(403);
    }

    public function test_engineer_cannot_approve_their_own_week(): void
    {
        $ts = $this->week();
        $this->as($this->engineerUser)
            ->postJson("/api/v1/timesheets/{$ts->id}/submit", ['through_date' => self::WED])
            ->assertOk();

        $this->as($this->engineerUser)
            ->postJson("/api/v1/timesheets/{$ts->id}/approve")
            ->assertStatus(403);
    }

    public function test_through_date_must_be_a_date(): void
    {
        $ts = $this->week();

        $this->as($this->engineerUser)
            ->postJson("/api/v1/timesheets/{$ts->id}/submit", ['through_date' => 'next tuesday'])
            ->assertStatus(422);
    }

    // ----------------------------------------------------- the model invariant

    /**
     * The `saving` guard on the model.
     *
     * Seeders, the dedupe command and a number of existing tests write
     * `status => approved` straight onto the row. Since "approved hours" is
     * now `work_date <= approved_through`, a sheet flipped to approved without
     * a watermark would hold hours payroll can never see. Asserted here so the
     * invariant is documented in one place rather than at every call site.
     */
    public function test_flipping_status_to_approved_backfills_the_watermark(): void
    {
        $ts = $this->week();
        $ts->update(['status' => TimesheetStatus::Approved->value]);

        $this->assertSame(self::WEEK_END, $ts->fresh()->approved_through?->toDateString());
    }
}
