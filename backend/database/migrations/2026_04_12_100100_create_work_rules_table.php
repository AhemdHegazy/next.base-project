<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Singleton settings table for the company's work rules.
 *
 * One row per app, seeded by WorkRulesSeeder. Stores the numbers the
 * admin needs to tune centrally:
 *
 *  - `standard_hours_per_day`          — typical working day, default 8.
 *  - `standard_working_days_per_month` — typical working month, default 22 (Fri+Sat weekend).
 *  - `overtime_multiplier`             — multiplier applied to the hourly
 *                                        rate when computing OT pay, default 1.5x.
 *
 * The frontend uses `hours_per_day` × `days_per_month` to offer a
 * "calculate hourly rate from basic salary" helper in the employee
 * form. Phase 5 payroll uses `overtime_multiplier` in the OT formula.
 *
 * Kept as a plain settings row (no singleton flag column, no unique
 * constraint) — the service layer is the enforcer: `WorkRuleService::current()`
 * always returns the first row, creating it with defaults if missing.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('work_rules', function (Blueprint $table): void {
            $table->uuid('id')->primary();

            // Typical working day in hours. Decimal so HR can set 7.5 / 8.5 if needed.
            $table->decimal('standard_hours_per_day', 4, 2)->default(8);

            // Typical working days in a month — 22 for a Sun–Thu week (Fri+Sat off),
            // 26 for a six-day week. Used in the derived-hourly-rate helper.
            $table->unsignedSmallInteger('standard_working_days_per_month')->default(22);

            // OT hourly-rate multiplier. Egyptian labor law ranges from
            // 1.35x (daytime) to 2x (weekend/holiday); the default is the
            // flat 1.5x already baked into the spec. Admin can change it.
            $table->decimal('overtime_multiplier', 4, 2)->default(1.5);

            $table->uuid('updated_by')->nullable();
            $table->timestamps();

            $table->foreign('updated_by')
                ->references('id')->on('users')
                ->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('work_rules');
    }
};
