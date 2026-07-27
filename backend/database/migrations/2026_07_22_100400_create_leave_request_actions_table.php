<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Phase 4 — Leave Management.
 *
 * Immutable per-request audit trail. Rows are only ever INSERTED by
 * LeaveRequestService / LeaveApprovalService inside the same
 * transaction as the state change they record — there is no update or
 * delete path (and no updated_at column on purpose).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('leave_request_actions', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('leave_request_id');
            // Nullable so history survives a deleted user account.
            $table->uuid('actor_id')->nullable();

            // App\Enums\LeaveRequestActionType value.
            $table->string('action', 40);
            $table->string('previous_status', 40)->nullable();
            $table->string('new_status', 40)->nullable();
            $table->text('comment')->nullable();
            $table->json('metadata')->nullable();

            $table->timestamp('created_at');

            $table->foreign('leave_request_id')->references('id')->on('leave_requests')->cascadeOnDelete();
            $table->foreign('actor_id')->references('id')->on('users')->nullOnDelete();

            $table->index(['leave_request_id', 'created_at']);
            $table->index('action');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('leave_request_actions');
    }
};
