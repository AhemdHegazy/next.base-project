<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Cycle Craft ERP — Phase 2
 *
 * One row per (timesheet, day, project-or-category). A timesheet is
 * the sum of these entries.
 *
 * Two flavours of entry:
 *  - **billable**: linked to a `project_id` (the engineer is logging
 *    paid work on a specific project)
 *  - **non-billable**: `project_id` is null and `non_billable_category`
 *    holds one of the customer's existing categories (general office,
 *    vacation, illness, …)
 *
 * Exactly one of (project_id, non_billable_category) must be set —
 * enforced by the TimesheetService at write time. The unique index
 * prevents an engineer from logging two entries for the same project
 * (or category) on the same day.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('timesheet_entries', function (Blueprint $table): void {
            $table->uuid('id')->primary();

            $table->uuid('timesheet_id');

            // Either project_id OR non_billable_category — never both.
            $table->uuid('project_id')->nullable();

            $table->date('work_date');

            // 0–24 with two-decimal precision (e.g. 7.5h).
            $table->decimal('hours', 4, 2)->default(0);
            $table->decimal('overtime_hours', 4, 2)->default(0);

            $table->boolean('is_billable')->default(true);

            // The customer's existing non-billable buckets — see the
            // NonBillableCategory enum for the canonical list.
            $table->string('non_billable_category', 32)->nullable();

            $table->text('notes')->nullable();

            $table->timestamps();

            $table->foreign('timesheet_id')
                ->references('id')->on('timesheets')
                ->cascadeOnDelete();

            $table->foreign('project_id')
                ->references('id')->on('projects')
                ->nullOnDelete();

            // One entry per (timesheet, project, day) for billable rows.
            // Service layer additionally enforces uniqueness for the
            // non-billable case (timesheet, category, day).
            $table->unique(['timesheet_id', 'project_id', 'work_date'], 'timesheet_billable_unique');

            $table->index('work_date');
            $table->index(['timesheet_id', 'work_date']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('timesheet_entries');
    }
};
