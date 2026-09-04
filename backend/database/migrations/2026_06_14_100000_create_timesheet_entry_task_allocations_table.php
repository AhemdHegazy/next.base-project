<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Cycle Craft ERP — Time Tracking × Task Management
 *
 * Junction table that splits a single timesheet day-cell's hours across
 * one or more project tasks. The cell total (`timesheet_entries.hours +
 * overtime_hours`) equals the SUM of its allocations — the allocation
 * rows are the source of truth for "which task got which hours".
 *
 * One cell can map to many tasks (the unique index keeps a task to a
 * single row per cell); one task accumulates hours across many cells /
 * days, which is what powers the per-task `logged_hours` rollup.
 *
 * Allocations belong to their entry and die with it (cascade) — the
 * grid's wipe-and-replace save recreates entries + allocations together
 * inside one transaction. `task_id` is RESTRICTed on delete: logged time
 * is payroll-relevant history, and tasks soft-delete anyway, so a hard
 * force-delete of a task that still has hours logged against it is
 * blocked rather than silently dropping the records.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('timesheet_entry_task_allocations', function (Blueprint $table): void {
            $table->uuid('id')->primary();

            $table->uuid('timesheet_entry_id');
            $table->uuid('task_id');

            // Portion of the cell total assigned to this task. 0–24 with
            // two-decimal precision, mirroring timesheet_entries.hours.
            $table->decimal('hours', 4, 2)->default(0);

            $table->text('notes')->nullable();

            $table->timestamps();

            $table->foreign('timesheet_entry_id')
                ->references('id')->on('timesheet_entries')
                ->cascadeOnDelete();

            $table->foreign('task_id')
                ->references('id')->on('tasks')
                ->restrictOnDelete();

            $table->index('timesheet_entry_id');
            $table->index('task_id');

            // A task appears at most once per cell — its hours IS that
            // cell's allocation to that task.
            $table->unique(['timesheet_entry_id', 'task_id'], 'entry_task_unique');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('timesheet_entry_task_allocations');
    }
};
