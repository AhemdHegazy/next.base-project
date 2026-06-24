<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('payroll_periods', function (Blueprint $table): void {
            $table->uuid('id')->primary();

            // Inclusive date range for this payroll cycle.
            // e.g. period_start=2026-04-25, period_end=2026-05-24 when payday=25.
            $table->date('period_start');
            $table->date('period_end');

            // Snapshot of work_rules.payday at generation time.
            $table->unsignedTinyInteger('payday');

            $table->enum('status', ['draft', 'generated', 'paid'])->default('generated');

            $table->timestamp('paid_at')->nullable();
            $table->uuid('paid_by')->nullable();
            $table->uuid('generated_by')->nullable();

            $table->timestamps();

            $table->foreign('paid_by')->references('id')->on('users')->nullOnDelete();
            $table->foreign('generated_by')->references('id')->on('users')->nullOnDelete();

            $table->unique(['period_start', 'period_end'], 'payroll_periods_range_unique');
            $table->index('status');
            $table->index('period_start');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('payroll_periods');
    }
};
