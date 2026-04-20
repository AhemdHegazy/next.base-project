<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Adds `hourly_rate_piasters` to the employees table.
 *
 * HR enters this per employee rather than deriving it from basic
 * salary because the customer wants explicit control over each
 * engineer's rate (some engineers have the same monthly salary but
 * different hourly rates for OT purposes). The stored value is the
 * direct input to `overtime_amount = hourly_rate × overtime_hours ×
 * work_rules.overtime_multiplier` in Phase 5 payroll.
 *
 * Defaults to 0 for existing rows so the column can be non-null; HR
 * is expected to fill it in on next edit. The employee form offers a
 * "calculate from basic salary" helper button driven by the current
 * work rules (basic_salary / days_per_month / hours_per_day) so HR
 * doesn't have to do the math by hand.
 *
 * Money is integer piasters end-to-end, matching `basic_salary`.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('employees', function (Blueprint $table): void {
            $table->unsignedBigInteger('hourly_rate_piasters')
                ->default(0)
                ->after('basic_salary');
        });
    }

    public function down(): void
    {
        Schema::table('employees', function (Blueprint $table): void {
            $table->dropColumn('hourly_rate_piasters');
        });
    }
};
