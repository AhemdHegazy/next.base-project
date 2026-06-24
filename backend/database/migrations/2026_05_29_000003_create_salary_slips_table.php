<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('salary_slips', function (Blueprint $table): void {
            $table->uuid('id')->primary();

            $table->uuid('payroll_period_id');
            $table->uuid('employee_id');

            // Snapshot the rate at generation so historical slips are immutable.
            $table->unsignedBigInteger('hourly_rate_piasters');
            $table->decimal('overtime_multiplier', 5, 2);

            $table->decimal('regular_hours', 10, 2)->default(0);
            $table->decimal('overtime_hours', 10, 2)->default(0);

            // All money stored as integer piasters (1 EGP = 100 piasters).
            $table->unsignedBigInteger('regular_pay_piasters')->default(0);
            $table->unsignedBigInteger('overtime_pay_piasters')->default(0);
            $table->unsignedBigInteger('total_pay_piasters')->default(0);

            $table->enum('status', ['pending', 'paid'])->default('pending');
            $table->timestamp('paid_at')->nullable();
            $table->uuid('paid_by')->nullable();

            $table->text('notes')->nullable();
            $table->timestamps();

            $table->foreign('payroll_period_id')
                ->references('id')->on('payroll_periods')
                ->cascadeOnDelete();

            $table->foreign('employee_id')
                ->references('id')->on('employees')
                ->restrictOnDelete();

            $table->foreign('paid_by')->references('id')->on('users')->nullOnDelete();

            $table->unique(['payroll_period_id', 'employee_id'], 'salary_slips_period_employee_unique');
            $table->index(['payroll_period_id', 'status'], 'slips_period_status_idx');
            $table->index('employee_id');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('salary_slips');
    }
};
