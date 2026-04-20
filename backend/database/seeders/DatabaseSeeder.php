<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;

/**
 * Master seeder for the RegD ERP.
 *
 * Order matters: every seeder added here must be safe to call after
 * `migrate:fresh`. As new modules ship, register their seeders below
 * in dependency order (e.g. EmployeeSeeder before TimesheetSeeder).
 */
class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        $this->call([
            // Phase 0 — Foundation
            AdminUserSeeder::class,        // admin / manager / engineer accounts
            FeatureFlagSeeder::class,      // module on/off switches
            WorkRuleSeeder::class,         // company-wide work rules singleton

            // Phase 1 — HR reference tables (seed before EmployeeSeeder so
            // dropdowns are pre-populated; the existing EmployeeSeeder still
            // writes the legacy string columns on employees for now).
            DepartmentSeeder::class,
            PositionSeeder::class,
            EmployeeTypeSeeder::class,

            // Phase 1 — Employee Management
            EmployeeSeeder::class,

            // Phase 1 — Project reference tables (must precede ProjectSeeder)
            ProjectKindSeeder::class,
            ClientSeeder::class,
            ServiceSeeder::class,

            // Phase 2 — Time Tracking reference tables
            NonBillableCategorySeeder::class,

            // Phase 2 — Time Tracking (projects use the reference table FKs)
            ProjectSeeder::class,
        ]);
    }
}
