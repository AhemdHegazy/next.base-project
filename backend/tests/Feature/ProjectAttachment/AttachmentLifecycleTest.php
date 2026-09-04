<?php

namespace Tests\Feature\ProjectAttachment;

use App\Enums\AttachmentDeletionRequestStatus;
use App\Enums\ProjectAttachmentType;
use App\Models\Employee;
use App\Models\FeatureFlag;
use App\Models\Project;
use App\Models\ProjectAttachment;
use App\Models\ProjectAttachmentDeletionRequest;
use App\Models\User;
use Database\Seeders\FeatureFlagSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;
use Tymon\JWTAuth\Facades\JWTAuth;

class AttachmentLifecycleTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;
    private User $accountant;
    private User $otherAccountant;
    private User $engineerUser;
    private Employee $engineerEmployee;
    private User $managerUser;
    private Employee $managerEmployee;
    private Project $project;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed(FeatureFlagSeeder::class);
        FeatureFlag::where('key', 'accounting')->update(['is_enabled' => true]);

        $this->admin = User::create([
            'name' => 'Admin',
            'email' => 'admin@cyclecraft.test',
            'password' => Hash::make('password'),
            'role' => 'admin',
        ]);

        $this->accountant = User::create([
            'name' => 'Accountant',
            'email' => 'accountant@cyclecraft.test',
            'password' => Hash::make('password'),
            'role' => 'accountant',
        ]);

        $this->otherAccountant = User::create([
            'name' => 'Other Accountant',
            'email' => 'accountant2@cyclecraft.test',
            'password' => Hash::make('password'),
            'role' => 'accountant',
        ]);

        $this->engineerUser = User::create([
            'name' => 'Engineer',
            'email' => 'eng@cyclecraft.test',
            'password' => Hash::make('password'),
            'role' => 'user',
        ]);
        $this->engineerEmployee = Employee::factory()->create([
            'user_id' => $this->engineerUser->id,
        ]);

        $this->managerUser = User::create([
            'name' => 'Manager',
            'email' => 'manager@cyclecraft.test',
            'password' => Hash::make('password'),
            'role' => 'manager',
        ]);
        $this->managerEmployee = Employee::factory()->create([
            'user_id' => $this->managerUser->id,
        ]);

        $this->project = Project::factory()->create([
            'accountant_id' => $this->accountant->id,
        ]);
    }

    private function tokenFor(User $user): string
    {
        return 'Bearer '.JWTAuth::fromUser($user);
    }

    public function test_admin_can_upload_attachment(): void
    {
        Storage::fake('local');

        $file = UploadedFile::fake()->create('contract.pdf', 1000, 'application/pdf');

        $response = $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->postJson("/api/v1/projects/{$this->project->id}/attachments", [
                'file' => $file,
                'file_type' => 'Contract',
            ]);

        $response->assertStatus(201)
            ->assertJsonPath('data.file_name', 'contract.pdf')
            ->assertJsonPath('data.file_type', 'Contract');

        $this->assertDatabaseHas('project_attachments', [
            'project_id' => $this->project->id,
            'file_name' => 'contract.pdf',
            'file_type' => 'Contract',
        ]);
    }

    public function test_assigned_accountant_can_upload_attachment(): void
    {
        Storage::fake('local');

        $file = UploadedFile::fake()->create('receipt.pdf', 5000, 'application/pdf');

        $response = $this->withHeaders(['Authorization' => $this->tokenFor($this->accountant)])
            ->postJson("/api/v1/projects/{$this->project->id}/attachments", [
                'file' => $file,
                'file_type' => 'Receipt',
            ]);

        $response->assertStatus(201);
        $this->assertDatabaseHas('project_attachments', [
            'project_id' => $this->project->id,
            'uploaded_by_user_id' => $this->accountant->id,
        ]);
    }

    public function test_non_assigned_accountant_cannot_upload(): void
    {
        Storage::fake('local');

        $file = UploadedFile::fake()->create('invoice.pdf', 1000, 'application/pdf');

        $response = $this->withHeaders(['Authorization' => $this->tokenFor($this->otherAccountant)])
            ->postJson("/api/v1/projects/{$this->project->id}/attachments", [
                'file' => $file,
                'file_type' => 'Invoice',
            ]);

        $response->assertStatus(403);
    }

    public function test_engineer_cannot_upload_attachment(): void
    {
        Storage::fake('local');

        $file = UploadedFile::fake()->create('report.pdf', 1000, 'application/pdf');

        $response = $this->withHeaders(['Authorization' => $this->tokenFor($this->engineerUser)])
            ->postJson("/api/v1/projects/{$this->project->id}/attachments", [
                'file' => $file,
                'file_type' => 'Report',
            ]);

        $response->assertStatus(403);
    }

    /**
     * `ProjectAttachmentPolicy::create()`/`delete()` shipped literal-admin
     * (+accountant) only, with no manager branch at all — "projects they
     * lead" was never in the LOST list for the admin-equivalence
     * revocation, so a PM should be able to manage attachments on their
     * own project. The manager leads `$this->project` via the
     * `project_manager` pivot (`Project::managers()`).
     */
    public function test_manager_who_leads_the_project_can_upload_attachment(): void
    {
        Storage::fake('local');
        $this->project->managers()->attach($this->managerEmployee->id);

        $file = UploadedFile::fake()->create('contract.pdf', 1000, 'application/pdf');

        $response = $this->withHeaders(['Authorization' => $this->tokenFor($this->managerUser)])
            ->postJson("/api/v1/projects/{$this->project->id}/attachments", [
                'file' => $file,
                'file_type' => 'Contract',
            ]);

        $response->assertStatus(201);
        $this->assertDatabaseHas('project_attachments', [
            'project_id' => $this->project->id,
            'uploaded_by_user_id' => $this->managerUser->id,
        ]);
    }

    /**
     * Negative counterpart — the manager has no `project_manager` pivot
     * row for this project at all, so `create()` denies just like it did
     * before this fix (no manager branch existed).
     */
    public function test_manager_who_does_not_lead_the_project_cannot_upload_attachment(): void
    {
        Storage::fake('local');

        $file = UploadedFile::fake()->create('contract.pdf', 1000, 'application/pdf');

        $response = $this->withHeaders(['Authorization' => $this->tokenFor($this->managerUser)])
            ->postJson("/api/v1/projects/{$this->project->id}/attachments", [
                'file' => $file,
                'file_type' => 'Contract',
            ]);

        $response->assertStatus(403);
    }

    public function test_admin_can_delete_attachment_directly(): void
    {
        Storage::fake('local');

        $file = UploadedFile::fake()->create('contract.pdf', 1000, 'application/pdf');
        $path = $file->store('project-attachments/'.$this->project->id, 'local');

        $attachment = ProjectAttachment::create([
            'project_id' => $this->project->id,
            'file_path' => $path,
            'file_name' => 'contract.pdf',
            'file_type' => ProjectAttachmentType::Contract->value,
            'mime_type' => 'application/pdf',
            'file_size_bytes' => 1000,
            'uploaded_by_user_id' => $this->admin->id,
        ]);

        Storage::disk('local')->assertExists($path);

        $response = $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->deleteJson("/api/v1/projects/{$this->project->id}/attachments/{$attachment->id}");

        $response->assertStatus(200);
        $this->assertDatabaseMissing('project_attachments', ['id' => $attachment->id]);
        Storage::disk('local')->assertMissing($path);
    }

    public function test_manager_who_leads_the_project_can_delete_attachment(): void
    {
        Storage::fake('local');
        $this->project->managers()->attach($this->managerEmployee->id);

        $file = UploadedFile::fake()->create('contract.pdf', 1000, 'application/pdf');
        $path = $file->store('project-attachments/'.$this->project->id, 'local');

        $attachment = ProjectAttachment::create([
            'project_id' => $this->project->id,
            'file_path' => $path,
            'file_name' => 'contract.pdf',
            'file_type' => ProjectAttachmentType::Contract->value,
            'mime_type' => 'application/pdf',
            'file_size_bytes' => 1000,
            'uploaded_by_user_id' => $this->admin->id,
        ]);

        $response = $this->withHeaders(['Authorization' => $this->tokenFor($this->managerUser)])
            ->deleteJson("/api/v1/projects/{$this->project->id}/attachments/{$attachment->id}");

        $response->assertStatus(200);
        $this->assertDatabaseMissing('project_attachments', ['id' => $attachment->id]);
    }

    /**
     * Negative counterpart — no `project_manager` pivot row for this
     * project, so `delete()` denies, matching `create()`'s negative case.
     */
    public function test_manager_who_does_not_lead_the_project_cannot_delete_attachment(): void
    {
        Storage::fake('local');

        $attachment = ProjectAttachment::create([
            'project_id' => $this->project->id,
            'file_path' => 'project-attachments/'.$this->project->id.'/test.pdf',
            'file_name' => 'test.pdf',
            'file_type' => ProjectAttachmentType::Contract->value,
            'mime_type' => 'application/pdf',
            'file_size_bytes' => 1000,
            'uploaded_by_user_id' => $this->admin->id,
        ]);

        $response = $this->withHeaders(['Authorization' => $this->tokenFor($this->managerUser)])
            ->deleteJson("/api/v1/projects/{$this->project->id}/attachments/{$attachment->id}");

        $response->assertStatus(403);
        $this->assertDatabaseHas('project_attachments', ['id' => $attachment->id]);
    }

    public function test_accountant_can_request_deletion(): void
    {
        Storage::fake('local');

        $attachment = ProjectAttachment::create([
            'project_id' => $this->project->id,
            'file_path' => 'project-attachments/'.$this->project->id.'/test.pdf',
            'file_name' => 'test.pdf',
            'file_type' => ProjectAttachmentType::Contract->value,
            'mime_type' => 'application/pdf',
            'file_size_bytes' => 1000,
            'uploaded_by_user_id' => $this->admin->id,
        ]);

        $response = $this->withHeaders(['Authorization' => $this->tokenFor($this->accountant)])
            ->postJson("/api/v1/projects/{$this->project->id}/attachments/{$attachment->id}/deletion-request", [
                'reason' => 'Outdated contract version',
            ]);

        $response->assertStatus(200);
        $this->assertDatabaseHas('project_attachment_deletion_requests', [
            'attachment_id' => $attachment->id,
            'requested_by_user_id' => $this->accountant->id,
            'reason' => 'Outdated contract version',
            'status' => AttachmentDeletionRequestStatus::Pending->value,
        ]);
    }

    public function test_admin_can_approve_deletion_request(): void
    {
        Storage::fake('local');

        $file = UploadedFile::fake()->create('contract.pdf', 1000, 'application/pdf');
        $path = $file->store('project-attachments/'.$this->project->id, 'local');

        $attachment = ProjectAttachment::create([
            'project_id' => $this->project->id,
            'file_path' => $path,
            'file_name' => 'contract.pdf',
            'file_type' => ProjectAttachmentType::Contract->value,
            'mime_type' => 'application/pdf',
            'file_size_bytes' => 1000,
            'uploaded_by_user_id' => $this->admin->id,
        ]);

        $deletionRequest = ProjectAttachmentDeletionRequest::create([
            'attachment_id' => $attachment->id,
            'project_id' => $this->project->id,
            'requested_by_user_id' => $this->accountant->id,
            'reason' => 'Please delete',
            'status' => AttachmentDeletionRequestStatus::Pending->value,
        ]);

        Storage::disk('local')->assertExists($path);

        $response = $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->postJson("/api/v1/admin/attachment-deletion-requests/{$deletionRequest->id}/approve");

        $response->assertStatus(200);
        $this->assertDatabaseMissing('project_attachments', ['id' => $attachment->id]);
        $this->assertDatabaseHas('project_attachment_deletion_requests', [
            'id' => $deletionRequest->id,
            'status' => AttachmentDeletionRequestStatus::Approved->value,
            'reviewed_by_user_id' => $this->admin->id,
        ]);
        Storage::disk('local')->assertMissing($path);
    }

    public function test_admin_can_reject_deletion_request(): void
    {
        $attachment = ProjectAttachment::create([
            'project_id' => $this->project->id,
            'file_path' => 'project-attachments/'.$this->project->id.'/test.pdf',
            'file_name' => 'test.pdf',
            'file_type' => ProjectAttachmentType::Contract->value,
            'mime_type' => 'application/pdf',
            'file_size_bytes' => 1000,
            'uploaded_by_user_id' => $this->admin->id,
        ]);

        $deletionRequest = ProjectAttachmentDeletionRequest::create([
            'attachment_id' => $attachment->id,
            'project_id' => $this->project->id,
            'requested_by_user_id' => $this->accountant->id,
            'reason' => 'Please delete',
            'status' => AttachmentDeletionRequestStatus::Pending->value,
        ]);

        $response = $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->postJson("/api/v1/admin/attachment-deletion-requests/{$deletionRequest->id}/reject", [
                'review_note' => 'Document still required',
            ]);

        $response->assertStatus(200);
        $this->assertDatabaseHas('project_attachments', ['id' => $attachment->id]);
        $this->assertDatabaseHas('project_attachment_deletion_requests', [
            'id' => $deletionRequest->id,
            'status' => AttachmentDeletionRequestStatus::Rejected->value,
            'review_note' => 'Document still required',
        ]);
    }

    public function test_accountant_cannot_approve_deletion_request(): void
    {
        $attachment = ProjectAttachment::create([
            'project_id' => $this->project->id,
            'file_path' => 'project-attachments/'.$this->project->id.'/test.pdf',
            'file_name' => 'test.pdf',
            'file_type' => ProjectAttachmentType::Contract->value,
            'mime_type' => 'application/pdf',
            'file_size_bytes' => 1000,
            'uploaded_by_user_id' => $this->admin->id,
        ]);

        $deletionRequest = ProjectAttachmentDeletionRequest::create([
            'attachment_id' => $attachment->id,
            'project_id' => $this->project->id,
            'requested_by_user_id' => $this->accountant->id,
            'reason' => 'Please delete',
            'status' => AttachmentDeletionRequestStatus::Pending->value,
        ]);

        $response = $this->withHeaders(['Authorization' => $this->tokenFor($this->accountant)])
            ->postJson("/api/v1/admin/attachment-deletion-requests/{$deletionRequest->id}/approve");

        $response->assertStatus(403);
    }

    public function test_list_attachments_is_paginated(): void
    {
        ProjectAttachment::factory()->count(30)->create([
            'project_id' => $this->project->id,
            'uploaded_by_user_id' => $this->admin->id,
        ]);

        $response = $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->getJson("/api/v1/projects/{$this->project->id}/attachments");

        $response->assertStatus(200)
            ->assertJsonStructure([
                'success',
                'data',
                'meta' => ['page', 'per_page', 'total', 'last_page'],
            ]);

        $this->assertEquals(25, count($response->json('data')));
        $this->assertEquals(30, $response->json('meta.total'));
    }

    public function test_signed_download_url_works(): void
    {
        Storage::fake('local');

        $file = UploadedFile::fake()->create('contract.pdf', 1000, 'application/pdf');
        $path = $file->store('project-attachments/'.$this->project->id, 'local');

        $attachment = ProjectAttachment::create([
            'project_id' => $this->project->id,
            'file_path' => $path,
            'file_name' => 'contract.pdf',
            'file_type' => ProjectAttachmentType::Contract->value,
            'mime_type' => 'application/pdf',
            'file_size_bytes' => 1000,
            'uploaded_by_user_id' => $this->admin->id,
        ]);

        $showResponse = $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->getJson("/api/v1/projects/{$this->project->id}/attachments/{$attachment->id}");

        $showResponse->assertStatus(200);

        $downloadUrl = $showResponse->json('data.download_url');

        $this->assertStringContainsString('/api/v1/projects/', $downloadUrl);
        $this->assertStringContainsString('/download', $downloadUrl);
        $this->assertStringContainsString('signature=', $downloadUrl);

        $downloadResponse = $this->get($downloadUrl);
        $downloadResponse->assertStatus(200);
    }

    public function test_feature_flag_disables_endpoints(): void
    {
        FeatureFlag::where('key', 'accounting')->update(['is_enabled' => false]);

        $response = $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->getJson("/api/v1/projects/{$this->project->id}/attachments");

        $response->assertStatus(503);
    }

    public function test_admin_can_see_pending_deletion_requests_count(): void
    {
        ProjectAttachmentDeletionRequest::create([
            'attachment_id' => ProjectAttachment::factory()->create(['project_id' => $this->project->id])->id,
            'project_id' => $this->project->id,
            'requested_by_user_id' => $this->accountant->id,
            'reason' => 'Please delete 1',
            'status' => AttachmentDeletionRequestStatus::Pending->value,
        ]);

        ProjectAttachmentDeletionRequest::create([
            'attachment_id' => ProjectAttachment::factory()->create(['project_id' => $this->project->id])->id,
            'project_id' => $this->project->id,
            'requested_by_user_id' => $this->accountant->id,
            'reason' => 'Please delete 2',
            'status' => AttachmentDeletionRequestStatus::Pending->value,
        ]);

        ProjectAttachmentDeletionRequest::create([
            'attachment_id' => ProjectAttachment::factory()->create(['project_id' => $this->project->id])->id,
            'project_id' => $this->project->id,
            'requested_by_user_id' => $this->accountant->id,
            'reason' => 'Approved already',
            'status' => AttachmentDeletionRequestStatus::Approved->value,
        ]);

        $response = $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->getJson('/api/v1/admin/attachment-deletion-requests/count');

        $response->assertStatus(200)
            ->assertJsonPath('data.pending', 2);
    }

    public function test_non_admin_cannot_see_deletion_requests_count(): void
    {
        $response = $this->withHeaders(['Authorization' => $this->tokenFor($this->accountant)])
            ->getJson('/api/v1/admin/attachment-deletion-requests/count');

        $response->assertStatus(403);
    }
}
