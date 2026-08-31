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

        $this->managerUser = User::create([
            'name' => 'Manager',
            'email' => 'manager@regd.test',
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
        $attachment->viewers()->sync([$this->managerUser->id]);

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
        $attachment->viewers()->sync([$this->accountant->id]);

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

    public function test_assigned_accountant_without_can_add_files_cannot_upload(): void
    {
        Storage::fake('local');
        $this->project->accountants()->updateExistingPivot($this->accountant->id, [
            'can_add_files' => false,
        ]);

        $file = UploadedFile::fake()->create('receipt.pdf', 1000, 'application/pdf');

        $this->withHeaders(['Authorization' => $this->tokenFor($this->accountant)])
            ->postJson("/api/v1/projects/{$this->project->id}/attachments", [
                'file' => $file,
                'file_type' => 'Receipt',
            ])
            ->assertStatus(403);
    }

    public function test_leading_manager_without_can_add_files_cannot_upload(): void
    {
        Storage::fake('local');
        $this->project->managers()->attach($this->managerEmployee->id, ['can_add_files' => false]);

        $file = UploadedFile::fake()->create('contract.pdf', 1000, 'application/pdf');

        $this->withHeaders(['Authorization' => $this->tokenFor($this->managerUser)])
            ->postJson("/api/v1/projects/{$this->project->id}/attachments", [
                'file' => $file,
                'file_type' => 'Contract',
            ])
            ->assertStatus(403);
    }

    public function test_list_hides_file_from_people_not_named_as_viewers(): void
    {
        $this->project->managers()->attach($this->managerEmployee->id);

        $hidden = ProjectAttachment::factory()->create([
            'project_id' => $this->project->id,
            'uploaded_by_user_id' => $this->admin->id,
        ]);
        $hidden->viewers()->sync([$this->managerUser->id]);

        $shared = ProjectAttachment::factory()->create([
            'project_id' => $this->project->id,
            'uploaded_by_user_id' => $this->admin->id,
        ]);
        $shared->viewers()->sync([$this->managerUser->id, $this->accountant->id]);

        $accountantList = $this->withHeaders(['Authorization' => $this->tokenFor($this->accountant)])
            ->getJson("/api/v1/projects/{$this->project->id}/attachments");
        $accountantList->assertStatus(200);
        $accountantIds = collect($accountantList->json('data'))->pluck('id')->all();
        $this->assertContains($shared->id, $accountantIds);
        $this->assertNotContains($hidden->id, $accountantIds);

        $managerList = $this->withHeaders(['Authorization' => $this->tokenFor($this->managerUser)])
            ->getJson("/api/v1/projects/{$this->project->id}/attachments");
        $managerList->assertStatus(200);
        $managerIds = collect($managerList->json('data'))->pluck('id')->all();
        $this->assertContains($hidden->id, $managerIds);
        $this->assertContains($shared->id, $managerIds);

        $adminList = $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->getJson("/api/v1/projects/{$this->project->id}/attachments");
        $adminList->assertStatus(200);
        $adminIds = collect($adminList->json('data'))->pluck('id')->all();
        $this->assertContains($hidden->id, $adminIds);
        $this->assertContains($shared->id, $adminIds);
    }

    public function test_uploader_still_sees_own_file_when_no_viewers_are_named(): void
    {
        Storage::fake('local');
        $this->project->managers()->attach($this->managerEmployee->id);

        $file = UploadedFile::fake()->create('private.pdf', 1000, 'application/pdf');

        $upload = $this->withHeaders(['Authorization' => $this->tokenFor($this->managerUser)])
            ->post("/api/v1/projects/{$this->project->id}/attachments", [
                'file' => $file,
                'file_type' => 'Other',
                'visible_to_user_ids' => '',
            ]);
        $upload->assertStatus(201);
        $viewerIds = collect($upload->json('data.visible_to_users'))->pluck('id')->all();
        $this->assertContains($this->managerUser->id, $viewerIds);
        $this->assertNotContains($this->accountant->id, $viewerIds);

        $attachmentId = $upload->json('data.id');

        $this->withHeaders(['Authorization' => $this->tokenFor($this->managerUser)])
            ->getJson("/api/v1/projects/{$this->project->id}/attachments")
            ->assertStatus(200)
            ->assertJsonFragment(['id' => $attachmentId]);

        $accountantIds = collect(
            $this->withHeaders(['Authorization' => $this->tokenFor($this->accountant)])
                ->getJson("/api/v1/projects/{$this->project->id}/attachments")
                ->assertStatus(200)
                ->json('data')
        )->pluck('id')->all();
        $this->assertNotContains($attachmentId, $accountantIds);
    }

    public function test_engineer_list_does_not_include_restricted_files(): void
    {
        $this->project->employees()->attach($this->engineerEmployee->id, [
            'role' => 'member',
            'assigned_at' => now()->toDateString(),
        ]);
        $this->project->managers()->attach($this->managerEmployee->id);

        $attachment = ProjectAttachment::factory()->create([
            'project_id' => $this->project->id,
            'uploaded_by_user_id' => $this->admin->id,
        ]);
        $attachment->viewers()->sync([$this->managerUser->id, $this->accountant->id]);

        $response = $this->withHeaders(['Authorization' => $this->tokenFor($this->engineerUser)])
            ->getJson("/api/v1/projects/{$this->project->id}/attachments");

        $response->assertStatus(200);
        $this->assertSame([], $response->json('data'));
    }

    public function test_omitting_viewers_defaults_to_assigned_managers_and_accountants(): void
    {
        Storage::fake('local');
        $this->project->managers()->attach($this->managerEmployee->id);

        $file = UploadedFile::fake()->create('shared.pdf', 1000, 'application/pdf');

        $response = $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->postJson("/api/v1/projects/{$this->project->id}/attachments", [
                'file' => $file,
                'file_type' => 'Other',
            ]);

        $response->assertStatus(201);

        $viewerIds = collect($response->json('data.visible_to_users'))->pluck('id')->all();
        $this->assertContains($this->managerUser->id, $viewerIds);
        $this->assertContains($this->accountant->id, $viewerIds);
        $this->assertNotContains($this->otherAccountant->id, $viewerIds);
    }

    public function test_upload_rejects_viewer_who_is_not_assigned_to_the_project(): void
    {
        Storage::fake('local');

        $file = UploadedFile::fake()->create('secret.pdf', 1000, 'application/pdf');

        $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->postJson("/api/v1/projects/{$this->project->id}/attachments", [
                'file' => $file,
                'file_type' => 'Other',
                'visible_to_user_ids' => [$this->otherAccountant->id],
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['visible_to_user_ids']);
    }

    public function test_named_manager_sees_file_other_project_manager_does_not(): void
    {
        $otherManagerUser = User::create([
            'name' => 'Other Manager',
            'email' => 'manager2@regd.test',
            'password' => Hash::make('password'),
            'role' => 'manager',
        ]);
        $otherManagerEmployee = Employee::factory()->create([
            'user_id' => $otherManagerUser->id,
        ]);

        $this->project->managers()->attach([
            $this->managerEmployee->id,
            $otherManagerEmployee->id,
        ]);

        $attachment = ProjectAttachment::factory()->create([
            'project_id' => $this->project->id,
            'uploaded_by_user_id' => $this->admin->id,
        ]);
        $attachment->viewers()->sync([$this->managerUser->id]);

        $named = $this->withHeaders(['Authorization' => $this->tokenFor($this->managerUser)])
            ->getJson("/api/v1/projects/{$this->project->id}/attachments");
        $named->assertStatus(200);
        $this->assertContains($attachment->id, collect($named->json('data'))->pluck('id')->all());

        $other = $this->withHeaders(['Authorization' => $this->tokenFor($otherManagerUser)])
            ->getJson("/api/v1/projects/{$this->project->id}/attachments");
        $other->assertStatus(200);
        $this->assertNotContains($attachment->id, collect($other->json('data'))->pluck('id')->all());
    }

    public function test_signed_download_with_jwt_is_forbidden_when_viewer_cannot_see_file(): void
    {
        Storage::fake('local');
        $this->project->managers()->attach($this->managerEmployee->id);

        $file = UploadedFile::fake()->create('secret.pdf', 1000, 'application/pdf');
        $path = $file->store('project-attachments/'.$this->project->id, 'local');

        $attachment = ProjectAttachment::create([
            'project_id' => $this->project->id,
            'file_path' => $path,
            'file_name' => 'secret.pdf',
            'file_type' => ProjectAttachmentType::Contract->value,
            'mime_type' => 'application/pdf',
            'file_size_bytes' => 1000,
            'uploaded_by_user_id' => $this->admin->id,
        ]);
        $attachment->viewers()->sync([$this->accountant->id]);

        $showResponse = $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->getJson("/api/v1/projects/{$this->project->id}/attachments/{$attachment->id}");
        $showResponse->assertStatus(200);
        $downloadUrl = $showResponse->json('data.download_url');
        $parts = parse_url($downloadUrl);
        $downloadPath = ($parts['path'] ?? '').(isset($parts['query']) ? '?'.$parts['query'] : '');

        $this->withHeaders(['Authorization' => $this->tokenFor($this->managerUser)])
            ->get($downloadPath)
            ->assertStatus(403);
    }

    public function test_manager_cannot_delete_a_file_they_cannot_see(): void
    {
        $this->project->managers()->attach($this->managerEmployee->id);

        $attachment = ProjectAttachment::factory()->create([
            'project_id' => $this->project->id,
            'uploaded_by_user_id' => $this->admin->id,
        ]);
        $attachment->viewers()->sync([$this->accountant->id]);

        $this->withHeaders(['Authorization' => $this->tokenFor($this->managerUser)])
            ->deleteJson("/api/v1/projects/{$this->project->id}/attachments/{$attachment->id}")
            ->assertStatus(403);

        $this->assertDatabaseHas('project_attachments', ['id' => $attachment->id]);
    }

    public function test_admin_can_update_attachment_viewers(): void
    {
        $this->project->managers()->attach($this->managerEmployee->id);

        $attachment = ProjectAttachment::factory()->create([
            'project_id' => $this->project->id,
            'uploaded_by_user_id' => $this->admin->id,
        ]);
        $attachment->viewers()->sync([$this->managerUser->id, $this->accountant->id]);

        $response = $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->patchJson("/api/v1/projects/{$this->project->id}/attachments/{$attachment->id}", [
                'visible_to_user_ids' => [$this->accountant->id],
            ]);

        $response->assertStatus(200);
        $viewerIds = collect($response->json('data.visible_to_users'))->pluck('id')->all();
        $this->assertContains($this->accountant->id, $viewerIds);
        $this->assertNotContains($this->managerUser->id, $viewerIds);
        $this->assertDatabaseMissing('project_attachment_viewers', [
            'attachment_id' => $attachment->id,
            'user_id' => $this->managerUser->id,
        ]);
    }

    public function test_leading_manager_cannot_update_viewers_on_a_file_they_did_not_upload(): void
    {
        $this->project->managers()->attach($this->managerEmployee->id);

        $attachment = ProjectAttachment::factory()->create([
            'project_id' => $this->project->id,
            'uploaded_by_user_id' => $this->admin->id,
        ]);
        $attachment->viewers()->sync([$this->managerUser->id]);

        $this->withHeaders(['Authorization' => $this->tokenFor($this->managerUser)])
            ->patchJson("/api/v1/projects/{$this->project->id}/attachments/{$attachment->id}", [
                'visible_to_user_ids' => [$this->managerUser->id, $this->accountant->id],
            ])
            ->assertStatus(403);
    }

    public function test_non_primary_admin_can_update_attachment_viewers(): void
    {
        $otherAdmin = User::create([
            'name' => 'Other Admin',
            'email' => 'admin2@regd.test',
            'password' => Hash::make('password'),
            'role' => 'admin',
        ]);
        $this->assertFalse($otherAdmin->fresh()->is_primary);

        $this->project->managers()->attach($this->managerEmployee->id);

        $attachment = ProjectAttachment::factory()->create([
            'project_id' => $this->project->id,
            'uploaded_by_user_id' => $this->admin->id,
        ]);
        $attachment->viewers()->sync([$this->managerUser->id, $this->accountant->id]);

        $response = $this->withHeaders(['Authorization' => $this->tokenFor($otherAdmin)])
            ->patchJson("/api/v1/projects/{$this->project->id}/attachments/{$attachment->id}", [
                'visible_to_user_ids' => [$this->accountant->id],
            ]);

        $response->assertStatus(200);
        $viewerIds = collect($response->json('data.visible_to_users'))->pluck('id')->all();
        $this->assertContains($this->accountant->id, $viewerIds);
        $this->assertNotContains($this->managerUser->id, $viewerIds);
    }

    public function test_uploader_can_add_and_remove_other_viewers(): void
    {
        $this->project->managers()->attach($this->managerEmployee->id);

        $attachment = ProjectAttachment::factory()->create([
            'project_id' => $this->project->id,
            'uploaded_by_user_id' => $this->managerUser->id,
        ]);
        $attachment->viewers()->sync([$this->managerUser->id, $this->accountant->id]);

        $removed = $this->withHeaders(['Authorization' => $this->tokenFor($this->managerUser)])
            ->patchJson("/api/v1/projects/{$this->project->id}/attachments/{$attachment->id}", [
                'visible_to_user_ids' => [$this->managerUser->id],
            ]);

        $removed->assertStatus(200);
        $afterRemove = collect($removed->json('data.visible_to_users'))->pluck('id')->all();
        $this->assertContains($this->managerUser->id, $afterRemove);
        $this->assertNotContains($this->accountant->id, $afterRemove);

        $added = $this->withHeaders(['Authorization' => $this->tokenFor($this->managerUser)])
            ->patchJson("/api/v1/projects/{$this->project->id}/attachments/{$attachment->id}", [
                'visible_to_user_ids' => [$this->managerUser->id, $this->accountant->id],
            ]);

        $added->assertStatus(200);
        $afterAdd = collect($added->json('data.visible_to_users'))->pluck('id')->all();
        $this->assertContains($this->managerUser->id, $afterAdd);
        $this->assertContains($this->accountant->id, $afterAdd);
    }

    public function test_uploader_cannot_drop_themselves_from_viewers(): void
    {
        $this->project->managers()->attach($this->managerEmployee->id);

        $attachment = ProjectAttachment::factory()->create([
            'project_id' => $this->project->id,
            'uploaded_by_user_id' => $this->managerUser->id,
        ]);
        $attachment->viewers()->sync([$this->managerUser->id, $this->accountant->id]);

        $response = $this->withHeaders(['Authorization' => $this->tokenFor($this->managerUser)])
            ->patchJson("/api/v1/projects/{$this->project->id}/attachments/{$attachment->id}", [
                'visible_to_user_ids' => [$this->accountant->id],
            ]);

        $response->assertStatus(200);
        $viewerIds = collect($response->json('data.visible_to_users'))->pluck('id')->all();
        $this->assertContains($this->managerUser->id, $viewerIds);
        $this->assertContains($this->accountant->id, $viewerIds);
        $this->assertDatabaseHas('project_attachment_viewers', [
            'attachment_id' => $attachment->id,
            'user_id' => $this->managerUser->id,
        ]);
    }

    public function test_named_viewer_who_did_not_upload_cannot_see_or_update_viewers(): void
    {
        $this->project->managers()->attach($this->managerEmployee->id);

        $attachment = ProjectAttachment::factory()->create([
            'project_id' => $this->project->id,
            'uploaded_by_user_id' => $this->admin->id,
        ]);
        $attachment->viewers()->sync([$this->accountant->id]);

        $show = $this->withHeaders(['Authorization' => $this->tokenFor($this->accountant)])
            ->getJson("/api/v1/projects/{$this->project->id}/attachments/{$attachment->id}");
        $show->assertStatus(200);
        $this->assertArrayNotHasKey('visible_to_users', $show->json('data'));

        $list = $this->withHeaders(['Authorization' => $this->tokenFor($this->accountant)])
            ->getJson("/api/v1/projects/{$this->project->id}/attachments");
        $list->assertStatus(200);
        $row = collect($list->json('data'))->firstWhere('id', $attachment->id);
        $this->assertIsArray($row);
        $this->assertArrayNotHasKey('visible_to_users', $row);

        $this->withHeaders(['Authorization' => $this->tokenFor($this->accountant)])
            ->patchJson("/api/v1/projects/{$this->project->id}/attachments/{$attachment->id}", [
                'visible_to_user_ids' => [$this->accountant->id, $this->managerUser->id],
            ])
            ->assertStatus(403);
    }

    public function test_engineer_cannot_update_attachment_viewers(): void
    {
        $this->project->employees()->attach($this->engineerEmployee->id, [
            'role' => 'member',
            'assigned_at' => now()->toDateString(),
        ]);

        $attachment = ProjectAttachment::factory()->create([
            'project_id' => $this->project->id,
            'uploaded_by_user_id' => $this->admin->id,
        ]);

        $this->withHeaders(['Authorization' => $this->tokenFor($this->engineerUser)])
            ->patchJson("/api/v1/projects/{$this->project->id}/attachments/{$attachment->id}", [
                'visible_to_user_ids' => [],
            ])
            ->assertStatus(403);
    }

    public function test_update_viewers_rejects_user_not_assigned_to_the_project(): void
    {
        $attachment = ProjectAttachment::factory()->create([
            'project_id' => $this->project->id,
            'uploaded_by_user_id' => $this->admin->id,
        ]);

        $this->withHeaders(['Authorization' => $this->tokenFor($this->admin)])
            ->patchJson("/api/v1/projects/{$this->project->id}/attachments/{$attachment->id}", [
                'visible_to_user_ids' => [$this->otherAccountant->id],
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['visible_to_user_ids']);
    }
}
