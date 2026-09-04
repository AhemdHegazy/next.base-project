<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Cycle Craft ERP — Phase 2
 *
 * Weekly timesheets — one row per (employee, week). The week always
 * runs Sunday → Saturday because that's how the customer's existing
 * Excel files are organised.
 *
 * `total_hours` and `total_overtime` are denormalised aggregates that
 * the TimesheetService recomputes whenever entries are saved. They
 * power the list page without an N+1 join.
 *
 * `month` and `year` are also denormalised so the monthly summary
 * report can group quickly without parsing dates.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('timesheets', function (Blueprint $table): void {
            $table->uuid('id')->primary();

            $table->uuid('employee_id');

            // The week the timesheet covers — Sunday to Saturday.
            $table->date('week_start_date');
            $table->date('week_end_date');

            // Denormalised for fast monthly grouping.
            $table->unsignedTinyInteger('month');
            $table->unsignedSmallInteger('year');

            $table->enum('status', ['draft', 'submitted', 'approved', 'rejected'])
                ->default('draft');

            $table->decimal('total_hours', 6, 2)->default(0);
            $table->decimal('total_overtime', 6, 2)->default(0);

            $table->timestamp('submitted_at')->nullable();

            $table->uuid('approved_by')->nullable();
            $table->timestamp('approved_at')->nullable();
            $table->text('rejection_reason')->nullable();

            $table->timestamps();

            $table->foreign('employee_id')
                ->references('id')->on('employees')
                ->cascadeOnDelete();

            $table->foreign('approved_by')
                ->references('id')->on('users')
                ->nullOnDelete();

            // One timesheet per engineer per week.
            $table->unique(['employee_id', 'week_start_date']);

            // Common filters: by employee + month, by status (for the
            // approval queue), by week range.
            $table->index(['employee_id', 'year', 'month']);
            $table->index('status');
            $table->index('week_start_date');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('timesheets');
    }
};
