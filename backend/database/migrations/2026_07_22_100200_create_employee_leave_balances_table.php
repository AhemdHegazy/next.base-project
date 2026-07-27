<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Phase 4 — Leave Management.
 *
 * One balance row per (employee, leave type, calendar year).
 *
 * Available balance is always DERIVED, never stored:
 *   allocated + carried_forward + adjustment - used - pending
 *
 * `pending_days` implements the reservation strategy: submitting a
 * request holds the days so parallel pending requests can't jointly
 * overspend; approval moves them to `used_days`; rejection/cancellation
 * releases them. All mutations go through LeaveBalanceService inside a
 * transaction with the row locked.
 *
 * Decimal(5,2) because half-day leave produces .5 values.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('employee_leave_balances', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('employee_id');
            $table->uuid('leave_type_id');
            $table->unsignedSmallInteger('year');

            $table->decimal('allocated_days', 5, 2)->default(0);
            $table->decimal('carried_forward_days', 5, 2)->default(0);
            // Signed — manual corrections can subtract as well as add.
            $table->decimal('adjustment_days', 5, 2)->default(0);
            $table->decimal('used_days', 5, 2)->default(0);
            $table->decimal('pending_days', 5, 2)->default(0);

            $table->timestamps();

            $table->foreign('employee_id')->references('id')->on('employees')->cascadeOnDelete();
            // Restrict — a leave type referenced by balances must be
            // deactivated, never hard-deleted.
            $table->foreign('leave_type_id')->references('id')->on('leave_types')->restrictOnDelete();

            $table->unique(['employee_id', 'leave_type_id', 'year']);
            $table->index(['leave_type_id', 'year']);
            $table->index('year');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('employee_leave_balances');
    }
};
