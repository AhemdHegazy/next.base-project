<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Phase 4 — Leave Management.
 *
 * Audit log for manual balance edits (allocation / carry-forward /
 * adjustment changes made by an admin). Append-only, written inside
 * the same transaction as the balance update. Workflow-driven balance
 * movements (reserve / deduct / release) are recorded on the request's
 * own leave_request_actions trail instead.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('leave_balance_adjustments', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('balance_id');
            $table->uuid('actor_id')->nullable();

            // {"allocated_days": "21.00", ...} snapshots of the edited
            // fields before/after — only the fields that changed.
            $table->json('old_values');
            $table->json('new_values');
            $table->text('reason');

            $table->timestamp('created_at');

            $table->foreign('balance_id')->references('id')->on('employee_leave_balances')->cascadeOnDelete();
            $table->foreign('actor_id')->references('id')->on('users')->nullOnDelete();

            $table->index(['balance_id', 'created_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('leave_balance_adjustments');
    }
};
