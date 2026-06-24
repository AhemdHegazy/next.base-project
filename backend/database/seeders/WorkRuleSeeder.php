<?php

namespace Database\Seeders;

use App\Models\WorkRule;
use Illuminate\Database\Seeder;

/**
 * Seeds the single work_rules row with spec defaults.
 *
 * Idempotent — if the row already exists we leave it alone so a
 * re-seed doesn't wipe an admin's customisations. The values below
 * come from specs/phases/05-payroll.md (22 days, 8 hours, 1.5×).
 */
class WorkRuleSeeder extends Seeder
{
    public function run(): void
    {
        if (WorkRule::query()->exists()) {
            return;
        }

        WorkRule::create([
            'standard_hours_per_day' => 8,
            'standard_working_days_per_month' => 22,
            'overtime_multiplier' => 1.5,
            'weekend_days' => WorkRule::DEFAULT_WEEKEND_DAYS,
            'payday' => 25,
        ]);
    }
}
