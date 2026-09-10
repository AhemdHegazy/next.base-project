<?php

namespace Tests\Feature\ProjectPayment;

use App\Enums\AccessPermission;
use App\Enums\TimesheetStatus;
use App\Models\Employee;
use App\Models\FeatureFlag;
use App\Models\Project;
use App\Models\Timesheet;
use App\Models\TimesheetEntry;
use App\Models\User;
use Carbon\Carbon;
use Database\Seeders\FeatureFlagSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;
use Tymon\JWTAuth\Facades\JWTAuth;

class PaymentRecordingTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;
    private User $accountant;
    private User $otherAccountant;
    private User $engineerUser;
    private Employee $engineerEmployee;
    private Project $project;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed(FeatureFlagSeeder::class);
        FeatureFlag::where('key', 'accounting')->update(['is_enabled' => true]);

        $this->admin = User::create([
            'name' => 'Admin',
            'email' => 'admin@regd.test',
            'password' => Hash::make('password'),
            'role' => 'admin',
        ]);

        $this->accountant = User::create([
            'name' => 'Accountant',
            'email' => 'accountant@regd.test',
            'password' => Hash::make('password'),
            'role' => 'accountant',
        ]);

        $this->otherAccountant = User::create([
            'name' => 'Other Accountant',
            'email' => 'accountant2@regd.test',
            'password' => Hash::make('password'),
            'role' => 'accountant',
        ]);

        $this->engineerUser = User::create([
            'name' => 'Engineer',
            'email' => 'eng@regd.test',
            'password' => Hash::make('password'),
            'role' => 'user',
        ]);
        $this->engineerEmployee = Employee::factory()->create([
            'user_id' => $this->engineerUser->id,
        ]);

        $this->project = Project::factory()->create([
            'accountant_id' => $this->accountant->id,
            'contract_price_piasters' => 1_000_000_00,
        ]);
    }

    private function tokenFor(User $user): string
    {
        return 'Bearer '.JWTAuth::fromUser($user);
    }

    public function test_admin_can_record_payment(): void
    {
        $response = $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->postJson("/api/v1/projects/{$this->project->id}/payments", [
                'amount_piasters' => 250_000_00,
                'paid_on' => today()->toDateString(),
                'note' => 'First installment',
            ]);

        $response->assertStatus(201)
            ->assertJsonPath('data.amount_piasters', 250_000_00)
            ->assertJsonPath('data.note', 'First installment');

        $this->assertDatabaseHas('project_payments', [
            'project_id' => $this->project->id,
            'amount_piasters' => 250_000_00,
            'created_by_user_id' => $this->admin->id,
        ]);
    }

    public function test_assigned_accountant_can_record_payment(): void
    {
        $response = $this->withHeaders(['Authorization' => $this->tokenFor($this->accountant)])
            ->postJson("/api/v1/projects/{$this->project->id}/payments", [
                'amount_piasters' => 100_000_00,
                'paid_on' => today()->toDateString(),
            ]);

        $response->assertStatus(201);
    }

    public function test_second_assigned_accountant_can_record_payment(): void
    {
        $this->project->accountants()->syncWithoutDetaching([$this->otherAccountant->id]);

        $response = $this->withHeaders(['Authorization' => $this->tokenFor($this->otherAccountant)])
            ->postJson("/api/v1/projects/{$this->project->id}/payments", [
                'amount_piasters' => 100_000_00,
                'paid_on' => today()->toDateString(),
            ]);

        $response->assertStatus(201);
    }

    public function test_non_assigned_accountant_cannot_record_payment(): void
    {
        $response = $this->withHeaders(['Authorization' => $this->tokenFor($this->otherAccountant)])
            ->postJson("/api/v1/projects/{$this->project->id}/payments", [
                'amount_piasters' => 100_000_00,
                'paid_on' => today()->toDateString(),
            ]);

        $response->assertStatus(403);
    }

    public function test_engineer_cannot_record_payment(): void
    {
        $response = $this->withHeaders(['Authorization' => $this->tokenFor($this->engineerUser)])
            ->postJson("/api/v1/projects/{$this->project->id}/payments", [
                'amount_piasters' => 100_000_00,
                'paid_on' => today()->toDateString(),
            ]);

        $response->assertStatus(403);
    }

    public function test_payment_with_receipt_file(): void
    {
        Storage::fake('local');

        $file = UploadedFile::fake()->create('receipt.pdf', 1000, 'application/pdf');

        $response = $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->postJson("/api/v1/projects/{$this->project->id}/payments", [
                'amount_piasters' => 500_000_00,
                'paid_on' => today()->toDateString(),
                'file' => $file,
            ]);

        $response->assertStatus(201);
        $this->assertDatabaseHas('project_payments', [
            'project_id' => $this->project->id,
            'amount_piasters' => 500_000_00,
        ]);

        $this->assertDatabaseHas('project_attachments', [
            'project_id' => $this->project->id,
            'file_type' => 'Receipt',
        ]);
    }

    public function test_admin_can_delete_payment(): void
    {
        $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->postJson("/api/v1/projects/{$this->project->id}/payments", [
                'amount_piasters' => 100_000_00,
                'paid_on' => today()->toDateString(),
            ]);

        $paymentId = $this->project->payments()->first()->id;

        $response = $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->deleteJson("/api/v1/projects/{$this->project->id}/payments/{$paymentId}");

        $response->assertStatus(200);
        $this->assertSoftDeleted('project_payments', ['id' => $paymentId]);
    }

    public function test_accountant_cannot_delete_payment(): void
    {
        $payment = \App\Models\ProjectPayment::create([
            'project_id' => $this->project->id,
            'amount_piasters' => 100_000_00,
            'paid_on' => today()->toDateString(),
            'created_by_user_id' => $this->admin->id,
        ]);

        $response = $this->withHeaders(['Authorization' => $this->tokenFor($this->accountant)])
            ->deleteJson("/api/v1/projects/{$this->project->id}/payments/{$payment->id}");

        $response->assertStatus(403);
    }

    public function test_finance_summary_math(): void
    {
        $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->postJson("/api/v1/projects/{$this->project->id}/payments", [
                'amount_piasters' => 500_000_00,
                'paid_on' => today()->toDateString(),
            ]);

        $response = $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->getJson("/api/v1/projects/{$this->project->id}/finance-summary");

        $response->assertStatus(200)
            ->assertJsonPath('data.contract_price_piasters', 1_000_000_00)
            ->assertJsonPath('data.total_paid_piasters', 500_000_00)
            ->assertJsonPath('data.remaining_piasters', 500_000_00)
            ->assertJsonPath('data.percent_paid', 50)
            ->assertJsonPath('data.payment_count', 1);
    }

    public function test_finance_summary_hours_count_approved_entries_on_this_project_only(): void
    {
        $otherProject = Project::factory()->create([
            'accountant_id' => $this->accountant->id,
        ]);

        $this->seedProjectHours($this->project, TimesheetStatus::Approved, '2026-04-05', 8.0, 2.0);
        $this->seedProjectHours($this->project, TimesheetStatus::Draft, '2026-04-12', 10.0, 0.0);
        $this->seedProjectHours($otherProject, TimesheetStatus::Approved, '2026-04-19', 5.0, 0.0);

        $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->getJson("/api/v1/projects/{$this->project->id}/finance-summary")
            ->assertStatus(200)
            ->assertJsonPath('data.total_hours', 10);
    }

    public function test_accountant_without_actual_cost_grant_does_not_see_actual_price(): void
    {
        $this->project->update(['estimated_hours_admin' => 100]);
        $this->project->employees()->attach($this->engineerEmployee->id, [
            'role' => 'member',
            'assigned_at' => now()->toDateString(),
        ]);

        $this->withHeaders(['Authorization' => $this->tokenFor($this->accountant)])
            ->getJson("/api/v1/projects/{$this->project->id}/finance-summary")
            ->assertStatus(200)
            ->assertJsonPath('data.actual_price_piasters', null)
            ->assertJsonPath('data.contract_price_piasters', 1_000_000_00);
    }

    public function test_accountant_with_actual_cost_grant_sees_actual_price(): void
    {
        $this->grantAccess($this->accountant, AccessPermission::ProjectsViewActualCost);
        $this->engineerEmployee->update(['hourly_rate_piasters' => 4_000]);
        $this->project->update(['estimated_hours_admin' => 100]);
        $this->project->employees()->attach($this->engineerEmployee->id, [
            'role' => 'member',
            'assigned_at' => now()->toDateString(),
        ]);

        $this->withHeaders(['Authorization' => $this->tokenFor($this->accountant)])
            ->getJson("/api/v1/projects/{$this->project->id}/finance-summary")
            ->assertStatus(200)
            ->assertJsonPath('data.actual_price_piasters', 400_000);
    }

    public function test_overpaid_clamps_remaining_to_zero(): void
    {
        $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->postJson("/api/v1/projects/{$this->project->id}/payments", [
                'amount_piasters' => 1_500_000_00,
                'paid_on' => today()->toDateString(),
            ]);

        $response = $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->getJson("/api/v1/projects/{$this->project->id}/finance-summary");

        $response->assertStatus(200)
            ->assertJsonPath('data.remaining_piasters', 0)
            ->assertJsonPath('data.percent_paid', 100);
    }

    public function test_next_payment_update(): void
    {
        $nextDate = now()->addDays(7)->toDateString();

        $response = $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->patchJson("/api/v1/projects/{$this->project->id}/next-payment", [
                'next_payment_date' => $nextDate,
                'next_payment_value_piasters' => 250_000_00,
            ]);

        $response->assertStatus(200);
        $this->assertDatabaseHas('projects', [
            'id' => $this->project->id,
            'next_payment_date' => $nextDate,
            'next_payment_value_piasters' => 250_000_00,
        ]);
    }

    public function test_next_payment_requires_both_fields(): void
    {
        $response = $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->patchJson("/api/v1/projects/{$this->project->id}/next-payment", [
                'next_payment_date' => now()->addDays(7)->toDateString(),
            ]);

        $response->assertStatus(422);
    }

    public function test_next_payment_clears_alert_sent_at(): void
    {
        $this->project->update([
            'next_payment_date' => today(),
            'next_payment_value_piasters' => 100_000_00,
            'next_payment_alert_sent_at' => now(),
        ]);

        $newDate = now()->addDays(7)->toDateString();

        $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->patchJson("/api/v1/projects/{$this->project->id}/next-payment", [
                'next_payment_date' => $newDate,
                'next_payment_value_piasters' => 200_000_00,
            ]);

        $this->assertDatabaseHas('projects', [
            'id' => $this->project->id,
            'next_payment_alert_sent_at' => null,
        ]);
    }

    public function test_accountant_can_update_next_payment(): void
    {
        $nextDate = now()->addDays(7)->toDateString();

        $response = $this->withHeaders(['Authorization' => $this->tokenFor($this->accountant)])
            ->patchJson("/api/v1/projects/{$this->project->id}/next-payment", [
                'next_payment_date' => $nextDate,
                'next_payment_value_piasters' => 250_000_00,
            ]);

        $response->assertStatus(200);
    }

    public function test_list_payments_is_paginated(): void
    {
        for ($i = 0; $i < 30; $i++) {
            $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
                ->postJson("/api/v1/projects/{$this->project->id}/payments", [
                    'amount_piasters' => 10_000_00,
                    'paid_on' => today()->subDays($i)->toDateString(),
                ]);
        }

        $response = $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->getJson("/api/v1/projects/{$this->project->id}/payments");

        $response->assertStatus(200)
            ->assertJsonStructure([
                'success',
                'data',
                'meta' => ['page', 'per_page', 'total', 'last_page'],
            ]);

        $this->assertEquals(25, count($response->json('data')));
        $this->assertEquals(30, $response->json('meta.total'));
    }

    public function test_future_payment_date_is_allowed(): void
    {
        $futureDate = now()->addDay()->toDateString();

        $response = $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->postJson("/api/v1/projects/{$this->project->id}/payments", [
                'amount_piasters' => 100_000_00,
                'paid_on' => $futureDate,
            ]);

        $response->assertStatus(201);
        $this->assertDatabaseHas('project_payments', [
            'project_id' => $this->project->id,
            'amount_piasters' => 100_000_00,
            'paid_on' => $futureDate,
        ]);
    }

    public function test_payment_date_is_required(): void
    {
        $response = $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->postJson("/api/v1/projects/{$this->project->id}/payments", [
                'amount_piasters' => 100_000_00,
            ]);

        $response->assertStatus(422)
            ->assertJsonValidationErrors('paid_on');
    }

    private function seedProjectHours(
        Project $project,
        TimesheetStatus $status,
        string $weekStart,
        float $regular,
        float $overtime,
    ): void {
        $start = Carbon::parse($weekStart);
        $timesheet = Timesheet::create([
            'employee_id' => $this->engineerEmployee->id,
            'week_start_date' => $start->toDateString(),
            'week_end_date' => $start->copy()->addDays(6)->toDateString(),
            'month' => (int) $start->format('n'),
            'year' => (int) $start->format('Y'),
            'status' => $status->value,
            'total_hours' => $regular,
            'total_overtime' => $overtime,
        ]);

        TimesheetEntry::create([
            'timesheet_id' => $timesheet->id,
            'project_id' => $project->id,
            'work_date' => $start->copy()->addDay()->toDateString(),
            'hours' => $regular,
            'overtime_hours' => $overtime,
            'is_billable' => true,
        ]);
    }
}
