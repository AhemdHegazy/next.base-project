<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;

/**
 * Master seeder for the Rigid ERP.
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
            ProjectStatusSeeder::class,
            ClientSeeder::class,
            ServiceSeeder::class,

            // Phase 2 — Time Tracking reference tables
            NonBillableCategorySeeder::class,

            // Phase 2 — Time Tracking (projects use the reference table FKs)
            ProjectSeeder::class,

            // Invoicing — currencies must come before any bank-account/invoice seeder.
            CurrencySeeder::class,

            // Geography — countries must come before any demo project (projects
            // reference country_id). No CountrySeeder existed before.
            CountrySeeder::class,

            // Phase 8 — Task Management
            TaskStatusSeeder::class,

            // Phase 4 — Leave Management (leave types catalog; balances
            // are allocated by admins via bulk-allocate, not seeded).
            LeaveTypeSeeder::class,
            PublicHolidaySeeder::class,

            // ----------------------------------------------------------------
            // Demo / test dataset — full project journey end-to-end. Each of
            // these builds on the reference seeders above and must run in this
            // order (employees → projects → tasks → timesheets → invoices).
            // All idempotent; safe under migrate:fresh --seed and re-runs.
            // ----------------------------------------------------------------
            DemoFinanceSetupSeeder::class,         // bank accounts + invoice branding
            DemoEmployeesSeeder::class,            // known hourly rates + accountant user
            DemoProjectsSeeder::class,             // per-status + breach scenarios
            DemoTasksSeeder::class,                // tasks + RACI + comments
            DemoTimesheetsSeeder::class,           // 4 months of weekly timesheets
            DemoInvoicesAndPaymentsSeeder::class,  // invoices + payments
        ]);
    }
}
