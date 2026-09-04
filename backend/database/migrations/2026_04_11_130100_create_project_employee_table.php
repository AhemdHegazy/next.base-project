<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Cycle Craft ERP — Phase 2
 *
 * Pivot linking employees to the projects they've been assigned to.
 * `role` distinguishes the project lead from regular team members so
 * Phase 6 can later show "X is the lead, Y/Z are members" in the
 * project detail page.
 *
 * The TimesheetService uses this table to validate that an engineer
 * is only logging hours against projects they're assigned to.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('project_employee', function (Blueprint $table): void {
            // Traditional Laravel pivot shape — composite PK on
            // (project_id, employee_id). No surrogate `id` column: the
            // pair is already unique and Laravel's belongsToMany /
            // sync() machinery expects this layout.
            $table->uuid('project_id');
            $table->uuid('employee_id');

            $table->enum('role', ['lead', 'member'])->default('member');

            $table->date('assigned_at');

            $table->timestamps();

            $table->primary(['project_id', 'employee_id']);

            $table->foreign('project_id')
                ->references('id')->on('projects')
                ->cascadeOnDelete();

            $table->foreign('employee_id')
                ->references('id')->on('employees')
                ->cascadeOnDelete();

            // The composite PK already indexes (project_id, employee_id)
            // in that order, so lookups by employee alone still need a
            // dedicated index.
            $table->index('employee_id');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('project_employee');
    }
};
