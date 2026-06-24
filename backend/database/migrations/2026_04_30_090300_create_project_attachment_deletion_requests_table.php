<?php

use App\Enums\AttachmentDeletionRequestStatus;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('project_attachment_deletion_requests', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('attachment_id')->nullable();
            $table->uuid('project_id');
            $table->uuid('requested_by_user_id')->nullable();
            $table->text('reason');
            $table->enum('status', collect(AttachmentDeletionRequestStatus::cases())->pluck('value')->all())
                ->default(AttachmentDeletionRequestStatus::Pending->value);
            $table->uuid('reviewed_by_user_id')->nullable();
            $table->timestamp('reviewed_at')->nullable();
            $table->text('review_note')->nullable();
            $table->timestamps();

            $table->index(['status', 'created_at'], 'padr_status_created_at_idx');

            $table->foreign('attachment_id', 'padr_attachment_id_fk')
                ->references('id')->on('project_attachments')->nullOnDelete();
            $table->foreign('project_id', 'padr_project_id_fk')
                ->references('id')->on('projects')->cascadeOnDelete();
            $table->foreign('requested_by_user_id', 'padr_requested_by_fk')
                ->references('id')->on('users')->nullOnDelete();
            $table->foreign('reviewed_by_user_id', 'padr_reviewed_by_fk')
                ->references('id')->on('users')->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('project_attachment_deletion_requests');
    }
};
