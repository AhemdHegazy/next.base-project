<?php

namespace Tests\Feature\Timesheets;

use App\Enums\TimesheetStatus;
use App\Models\Client;
use App\Models\Employee;
use App\Models\LeaveRequest;
use App\Models\LeaveType;
use App\Models\Project;
use App\Models\ProjectKind;
use App\Models\Service;
use App\Models\Timesheet;
use App\Models\User;
use App\Models\WorkRule;
use Carbon\Carbon;
use Database\Seeders\FeatureFlagSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Tests\TestCase;
use Tymon\JWTAuth\Facades\JWTAuth;

/**
 * Approved paid leave shrinks the monthly commitment and the week's
 * Hours cap, and is labelled on GET timesheets/{id}. Unpaid leave is
 * labelled but does not change hours. Hours logged on a full paid-leave
 * day are overtime and do not fill the month.
 */
class LeaveOvertimeSplitTest extends TestCase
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
            'email' => 'eng-leave-ot@regd.test',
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

    public function test_leaves_payload_is_scoped_to_the_week(): void
    {
        $this->createLeave('2026-08-19', '2026-08-19', 'Annual Leave', true);
        $this->createLeave('2026-08-14', '2026-08-14', 'Previous Friday', true);
        $this->createLeave('2026-09-07', '2026-09-07', 'September leave', true);

        $timesheet = $this->makeDraftTimesheet('2026-08-16');
        $body = $this->getAs("/api/v1/timesheets/{$timesheet->id}")
            ->assertStatus(200)
            ->json('data');

        $dates = collect($body['leaves'])->pluck('date')->all();
        $this->assertSame(['2026-08-19'], $dates);
        $this->assertSame('Annual Leave', $body['leaves'][0]['name']);
        $this->assertSame('إجازة سنوية', $body['leaves'][0]['name_ar']);
        $this->assertSame(1.0, (float) $body['leaves'][0]['fraction']);
        $this->assertTrue($body['leaves'][0]['is_paid']);
    }

    public function test_paid_leave_reduces_month_commitment_on_show(): void
    {
        $this->createLeave('2026-08-03', '2026-08-05', 'Annual Leave', true);

        $timesheet = $this->makeDraftTimesheet('2026-08-02');
        $body = $this->getAs("/api/v1/timesheets/{$timesheet->id}")
            ->assertStatus(200)
            ->json('data');

        $august = collect($body['month_commitments'])->firstWhere('month', '2026-08');
        $this->assertNotNull($august);
        $this->assertSame(152.0, (float) $august['adjusted_base_hours']);
    }

    public function test_unpaid_leave_is_labelled_but_does_not_reduce_commitment(): void
    {
        $this->createLeave('2026-08-19', '2026-08-19', 'Unpaid Leave', false);

        $timesheet = $this->makeDraftTimesheet('2026-08-16');
        $body = $this->getAs("/api/v1/timesheets/{$timesheet->id}")
            ->assertStatus(200)
            ->json('data');

        $this->assertSame(['2026-08-19'], collect($body['leaves'])->pluck('date')->all());
        $this->assertFalse($body['leaves'][0]['is_paid']);
        $this->assertSame(176.0, (float) collect($body['month_commitments'])->firstWhere('month', '2026-08')['adjusted_base_hours']);
    }

    public function test_leave_hours_in_an_earlier_week_do_not_raise_prior_hours(): void
    {
        $this->createLeave('2026-08-03', '2026-08-03', 'Annual Leave', true);

        $weekOne = $this->makeDraftTimesheet('2026-08-02');
        $this->postAs("/api/v1/timesheets/{$weekOne->id}/entries/bulk", [
            'rows' => [[
                'project_id' => $this->project->id,
                'work_date' => '2026-08-03',
                'hours' => 8.0,
            ]],
        ])->assertStatus(200);

        $weekTwo = $this->makeDraftTimesheet('2026-08-09');
        $body = $this->getAs("/api/v1/timesheets/{$weekTwo->id}")
            ->assertStatus(200)
            ->json('data');

        $august = collect($body['month_commitments'])->firstWhere('month', '2026-08');
        $this->assertSame(0.0, (float) $august['prior_hours']);
        $this->assertSame(168.0, (float) $august['adjusted_base_hours']);
    }

    private function createLeave(string $start, string $end, string $name, bool $paid): LeaveRequest
    {
        $type = LeaveType::factory()->create([
            'is_paid' => $paid,
            'deduct_from_balance' => $paid,
            'name_en' => $name,
            'name_ar' => $paid ? 'إجازة سنوية' : 'إجازة بدون راتب',
        ]);

        $days = $start === $end ? 1.0 : 3.0;

        return LeaveRequest::create([
            'request_number' => 'LR-'.substr(str_replace('-', '', (string) Str::uuid()), 0, 16),
            'employee_id' => $this->engineer->id,
            'leave_type_id' => $type->id,
            'start_date' => $start,
            'end_date' => $end,
            'total_days' => $days,
            'days_by_year' => ['2026' => $days],
            'reason' => 'Test leave.',
            'status' => 'approved',
            'deducts_balance' => $paid,
        ]);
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
