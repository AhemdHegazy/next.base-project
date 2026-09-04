<?php

namespace Database\Seeders;

use App\Models\FeatureFlag;
use Illuminate\Database\Seeder;

/**
 * Seeds one row per Cycle Craft ERP module. Idempotent — `firstOrCreate`
 * means re-seeding never duplicates rows or wipes admin overrides.
 *
 * Adding a new module? Add a row here AND wrap its routes in
 * `feature:<key>` middleware AND wrap its frontend in
 * `<Feature flag="<key>">`.
 */
class FeatureFlagSeeder extends Seeder
{
    public function run(): void
    {
        $flags = [
            [
                'key' => 'employees',
                'name' => 'Employee Management',
                'description' => 'Employee directory, departments, reporting lines.',
                'is_core' => true,
                'category' => 'module',
            ],
            [
                'key' => 'time_tracking',
                'name' => 'Time Tracking',
                'description' => 'Weekly timesheet grid, approvals, monthly summary export.',
                'is_core' => false,
                'category' => 'module',
            ],
            [
                'key' => 'attendance',
                'name' => 'Attendance',
                'description' => 'Daily check-in / check-out, WFO / WFH logging, flexible hours.',
                'is_core' => false,
                'category' => 'module',
            ],
            [
                'key' => 'leave',
                'name' => 'Leave Management',
                'description' => 'Leave requests, approvals, balance tracking.',
                'is_core' => false,
                'category' => 'module',
            ],
            [
                'key' => 'payroll',
                'name' => 'Payroll',
                'description' => 'Monthly salary slips, overtime, bank transfer files.',
                'is_core' => false,
                'category' => 'module',
            ],
            [
                'key' => 'projects',
                'name' => 'Project Management',
                'description' => 'Projects, clients, services, engineer assignments.',
                'is_core' => false,
                'category' => 'module',
            ],
            [
                'key' => 'reports',
                'name' => 'Reports & Dashboard',
                'description' => 'Cross-module reporting and Excel/PDF exports.',
                'is_core' => false,
                'category' => 'module',
            ],
            [
                'key' => 'accounting',
                'name' => 'Accounting',
                'description' => 'Project attachments, payments, deletion requests, next-payment alerts.',
                'is_core' => false,
                'category' => 'module',
            ],
            [
                'key' => 'invoicing',
                'name' => 'Invoicing',
                'description' => 'Project-scoped invoices: PDF download, email-to-client, bank accounts, currencies, branding.',
                'is_core' => false,
                'category' => 'module',
            ],
            [
                'key' => 'tasks',
                'name' => 'Task Management',
                'description' => 'Task board, RACI assignments, comments, file attachments, and engineer notifications.',
                'is_core' => false,
                'category' => 'module',
            ],
        ];

        foreach ($flags as $flag) {
            FeatureFlag::firstOrCreate(
                ['key' => $flag['key']],
                array_merge($flag, ['is_enabled' => true]),
            );
        }
    }
}
