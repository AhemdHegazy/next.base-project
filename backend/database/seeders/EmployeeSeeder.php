<?php

namespace Database\Seeders;

use App\Enums\EmploymentType;
use App\Models\Employee;
use App\Models\Position;
use App\Models\User;
use Illuminate\Database\Seeder;

/**
 * Phase 1 Task 01-01 — seed real employee rows linked to the three
 * accounts seeded by AdminUserSeeder, plus a few extra fakes so the
 * list page has something to render in dev.
 *
 * Idempotent: re-running `migrate:fresh --seed` does not duplicate.
 *
 * Must run AFTER `PositionSeeder` — employees now reference positions
 * by FK, and we resolve the right position by name up front.
 */
class EmployeeSeeder extends Seeder
{
    public function run(): void
    {
        // Resolve positions the existing seed data used to hard-code
        // as free text. firstOrCreate guarantees these exist even if
        // PositionSeeder didn't include one of them.
        $positions = [
            'Engineering Manager' => Position::firstOrCreate(
                ['name' => 'Engineering Manager'],
                ['is_active' => true, 'sort_order' => 0],
            ),
            'Office Administrator' => Position::firstOrCreate(
                ['name' => 'Office Administrator'],
                ['is_active' => true, 'sort_order' => 0],
            ),
            'Structural Engineer' => Position::firstOrCreate(
                ['name' => 'Structural Engineer'],
                ['is_active' => true, 'sort_order' => 1],
            ),
        ];

        // Real employees linked to the three role-seeded users.
        $admin = User::where('email', 'admin@cyclecraft.local')->first();
        $manager = User::where('email', 'manager@cyclecraft.local')->first();
        $engineer = User::where('email', 'engineer@cyclecraft.local')->first();

        $managerEmployee = $manager
            ? Employee::firstOrCreate(
                ['user_id' => $manager->id],
                [
                    'employee_code' => 'CCT-0002',
                    'full_name_en' => 'Omar Fahmy',
                    'full_name_ar' => 'عمر فهمي',
                    'department' => 'Engineering',
                    'position_id' => $positions['Engineering Manager']->id,
                    'employment_type' => EmploymentType::FullTime->value,
                    'hire_date' => '2020-01-01',
                    'basic_salary' => 3_500_000, // 35,000 EGP in piasters
                    'phone' => '+201000000002',
                ]
            )
            : null;

        if ($admin) {
            Employee::firstOrCreate(
                ['user_id' => $admin->id],
                [
                    'employee_code' => 'CCT-0001',
                    'full_name_en' => 'Layla Hassan',
                    'full_name_ar' => 'ليلى حسن',
                    'department' => 'Management',
                    'position_id' => $positions['Office Administrator']->id,
                    'employment_type' => EmploymentType::FullTime->value,
                    'hire_date' => '2019-06-01',
                    'basic_salary' => 4_500_000,
                    'phone' => '+201000000001',
                ]
            );
        }

        if ($engineer) {
            Employee::firstOrCreate(
                ['user_id' => $engineer->id],
                [
                    'employee_code' => 'CCT-0003',
                    'full_name_en' => 'Nadia Saleh',
                    'full_name_ar' => 'نادية صالح',
                    'department' => 'Engineering',
                    'position_id' => $positions['Structural Engineer']->id,
                    'employment_type' => EmploymentType::FullTime->value,
                    'hire_date' => '2022-03-15',
                    'basic_salary' => 1_800_000,
                    'phone' => '+201000000003',
                    'manager_id' => $managerEmployee?->id,
                ]
            );
        }

        // Fake employees so the directory has rows to browse.
        // Skip if we already have at least 10 — keeps reseeding fast.
        if (Employee::count() < 10) {
            Employee::factory()->count(15)->create([
                'manager_id' => $managerEmployee?->id,
            ]);
        }
    }
}
