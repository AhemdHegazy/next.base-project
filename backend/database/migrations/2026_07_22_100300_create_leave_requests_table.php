<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Phase 4 — Leave Management.
 *
 * Leave request workflow states (App\Enums\LeaveRequestStatus):
 *   pending → approved | rejected | modification_requested | cancelled
 *   modification_requested → resubmitted | cancelled
 *   resubmitted → approved | rejected | modification_requested | cancelled
 *   approved → cancellation_requested → cancelled | approved (rejected cancel)
 *
 * `days_by_year` stores the per-calendar-year split of `total_days`
 * ({"2026": 3.5, "2027": 2}) computed at submit/resubmit time. Balance
 * reservation, deduction and release always replay this stored split so
 * a later holiday/weekend config change can never desynchronise the
 * balances from what was actually reserved.
 *
 * The reviewer is NOT stored ahead of time — who may review is derived
 * live from ManagerScopeService (handles "manager changed while the
 * request was pending"). `reviewed_by/reviewed_at` record the decision.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('leave_requests', function (Blueprint $table) {
            $table->uuid('id')->primary();
            // Human-facing sequential number, e.g. LR-2026-00042.
            $table->string('request_number', 20)->unique();
            $table->uuid('employee_id');
            $table->uuid('leave_type_id');

            $table->date('start_date');
            $table->date('end_date');
            // Half-day boundaries: start_half_day = the first day is a
            // half day; end_half_day = the last day is. A single-day
            // half-day request sets start_half_day only.
            $table->boolean('start_half_day')->default(false);
            $table->boolean('end_half_day')->default(false);

            // Server-computed working days (excludes weekends + public
            // holidays). Never trusted from the client.
            $table->decimal('total_days', 5, 2);
            $table->json('days_by_year');

            $table->text('reason');

            // Single optional attachment on the private `local` disk,
            // served only via a 15-minute signed URL.
            $table->string('attachment_path')->nullable();
            $table->string('attachment_name')->nullable();
            $table->string('attachment_mime_type', 128)->nullable();

            $table->enum('status', [
                'pending',
                'modification_requested',
                'resubmitted',
                'approved',
                'rejected',
                'cancelled',
                'cancellation_requested',
            ])->default('pending');

            // Decision trail.
            $table->uuid('reviewed_by')->nullable();
            $table->timestamp('reviewed_at')->nullable();
            $table->text('rejection_reason')->nullable();
            $table->text('modification_message')->nullable();
            $table->text('employee_response')->nullable();
            $table->text('cancellation_reason')->nullable();

            // Once-per-transition markers guarding double deduction /
            // double restore (same pattern as timesheets' breach marker).
            $table->timestamp('balance_deducted_at')->nullable();
            $table->timestamp('balance_restored_at')->nullable();

            $table->timestamp('cancelled_at')->nullable();
            $table->uuid('cancelled_by')->nullable();

            $table->timestamps();
            $table->softDeletes();

            $table->foreign('employee_id')->references('id')->on('employees')->cascadeOnDelete();
            $table->foreign('leave_type_id')->references('id')->on('leave_types')->restrictOnDelete();
            $table->foreign('reviewed_by')->references('id')->on('users')->nullOnDelete();
            $table->foreign('cancelled_by')->references('id')->on('users')->nullOnDelete();

            // List screens filter by employee+status; the overlap check
            // and the calendar scan by employee + date range.
            $table->index(['employee_id', 'status']);
            $table->index(['employee_id', 'start_date', 'end_date']);
            $table->index('leave_type_id');
            $table->index('status');
            $table->index('start_date');
            $table->index('end_date');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('leave_requests');
    }
};
