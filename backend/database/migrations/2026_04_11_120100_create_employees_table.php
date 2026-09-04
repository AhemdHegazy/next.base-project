<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Cycle Craft ERP — Phase 1, Task 01-01
 *
 * The `employees` row is the anchor every other module attaches to:
 * timesheets, attendance, leave, payroll, and project assignments all
 * reference an employee, not a user. The split lets HR add a person
 * before issuing them a login.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('employees', function (Blueprint $table) {
            $table->uuid('id')->primary();

            // Optional link to the auth user. Nullable so HR can create an
            // employee record before provisioning a login. Unique because
            // one user maps to at most one employee.
            $table->uuid('user_id')->nullable()->unique();

            $table->string('employee_code', 32)->unique();

            $table->string('full_name_en');
            $table->string('full_name_ar');

            $table->string('department', 64);     // Engineering / Administration / Accounting / Management
            // Position is now a FK to the `positions` reference table.
            // `positions` must migrate before this table — the
            // timestamp 2026_04_11_124100 (positions) precedes this
            // file's 2026_04_11_120100, so we move the employees
            // table to run after them. If you ever rename this file,
            // make sure positions/departments/employee_types migrate
            // BEFORE employees.
            $table->uuid('position_id')->nullable();
            $table->enum('employment_type', ['full_time', 'part_time', 'contract'])->default('full_time');

            $table->date('hire_date');

            // Money is always stored as integer piasters to avoid float drift.
            $table->bigInteger('basic_salary')->default(0);

            $table->string('phone', 32)->nullable();
            $table->text('address')->nullable();
            $table->string('national_id', 32)->nullable()->unique();

            $table->enum('status', ['active', 'inactive', 'terminated'])->default('active');

            // Reporting line — used by approval policies in the timesheet
            // and leave modules. Self-referential, nullable so the very top
            // of the org chart has no manager.
            $table->uuid('manager_id')->nullable();

            $table->text('notes')->nullable();

            $table->timestamps();
            $table->softDeletes();

            // Foreign keys (declared after the columns so the schema reads top-down).
            $table->foreign('user_id')
                ->references('id')->on('users')
                ->nullOnDelete();

            $table->foreign('manager_id')
                ->references('id')->on('employees')
                ->nullOnDelete();

            // Indexes for the most common filters in the admin UI.
            $table->index(['department', 'status']);
            $table->index('manager_id');
            $table->index('status');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('employees');
    }
};
