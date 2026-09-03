<?php

namespace Database\Seeders;

use App\Enums\EmployeeStatus;
use App\Enums\EmploymentType;
use App\Models\Employee;
use App\Models\Position;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

/**
 * Demo employee cohort with KNOWN hourly rates — the rates drive every
 * computed cost / estimated-price figure in the breach scenarios, so they
 * must be deterministic (EmployeeFactory leaves hourly_rate_piasters = 0,
 * which would make those metrics meaningless).
 *
 * Also:
 *   - adds the missing `accountant` role user (accountant@regd.local);
 *   - backfills hourly rates onto the three AdminUserSeeder-linked
 *     employees (RGD-0001..0003), which previously had rate 0;
 *   - builds a small manager hierarchy.
 *
 * Idempotent: users keyed on email, employees keyed on employee_code.
 * Money is integer piasters (EGP × 100). hourly_rate_piasters values are
 * in piasters/hour (e.g. 15_000 = 150.00 EGP/hr).
 */
class DemoEmployeesSeeder extends Seeder
{
    public function run(): void
    {
        DB::transaction(function (): void {
            $this->seedAccountantUser();
            $this->backfillSeededTrioRates();
            $this->seedDemoCohort();
        });
    }

    private function seedAccountantUser(): void
    {
        User::firstOrCreate(
            ['email' => 'accountant@regd.local'],
            [
                'name' => 'Rigid Accountant',
                'password' => Hash::make('password'),
                'role' => 'accountant',
                'email_verified_at' => now(),
            ],
        );
    }

    /**
     * The three real employees linked to admin/manager/engineer users were
     * created by EmployeeSeeder with hourly_rate_piasters = 0. Give them
     * realistic rates so they contribute sensible cost figures.
     */
    private function backfillSeededTrioRates(): void
    {
        $rates = [
            'RGD-0001' => 30_000, // admin   — 300 EGP/hr
            'RGD-0002' => 25_000, // manager — 250 EGP/hr
            'RGD-0003' => 15_000, // engineer — 150 EGP/hr
        ];

        foreach ($rates as $code => $rate) {
            Employee::where('employee_code', $code)
                ->where('hourly_rate_piasters', 0)
                ->update(['hourly_rate_piasters' => $rate]);
        }
    }

    private function seedDemoCohort(): void
    {
        $manager = Employee::where('employee_code', 'RGD-0002')->first();
        $defaultPositionId = Position::query()->value('id'); // nullable FK; any is fine.

        // employee_code => [name, department, rate piasters/hr, reports_to code]
        $cohort = [
            ['DEMO-E01', 'Tarek Salah',  'Engineering',    20_000, 'RGD-0002'],
            ['DEMO-E02', 'Mona Adel',    'Engineering',    10_000, 'DEMO-E01'],
            ['DEMO-E03', 'Karim Fouad',  'Engineering',    15_000, 'DEMO-E01'],
            ['DEMO-E04', 'Sara Nabil',   'Engineering',    12_000, 'DEMO-E01'],
            ['DEMO-E05', 'Youssef Amir', 'Engineering',    18_000, 'RGD-0002'],
            ['DEMO-E06', 'Heba Mostafa', 'Engineering',    22_000, 'RGD-0002'],
            ['DEMO-E07', 'Omar Khaled',  'Engineering',    16_000, 'RGD-0002'],
            ['DEMO-E08', 'Nourhan Said', 'Accounting',     14_000, 'RGD-0002'],
            ['DEMO-E09', 'Aly Hassan',   'Administration',  9_000, 'RGD-0002'],
            ['DEMO-E10', 'Dina Fathy',   'Engineering',    13_000, 'DEMO-E01'],
        ];

        // First pass: create everyone (manager_id resolved in a second pass
        // so codes that report to other DEMO codes always resolve).
        $seq = 1;
        foreach ($cohort as [$code, $name, $dept, $rate]) {
            Employee::firstOrCreate(
                ['employee_code' => $code],
                [
                    'full_name_en' => $name,
                    'full_name_ar' => $name,
                    'department' => $dept,
                    'position_id' => $defaultPositionId,
                    'employment_type' => EmploymentType::FullTime->value,
                    'hire_date' => now()->subYears(3)->subMonths($seq)->toDateString(),
                    'basic_salary' => $rate * 160, // ~160 working hrs/month, in piasters
                    'hourly_rate_piasters' => $rate,
                    'national_id' => '300101010' . str_pad((string) $seq, 5, '0', STR_PAD_LEFT),
                    'status' => EmployeeStatus::Active->value,
                    'manager_id' => $manager?->id,
                ],
            );
            $seq++;
        }

        // Second pass: wire the sub-hierarchy (E02/E03/E04/E10 -> E01).
        foreach ($cohort as [$code, , , , $reportsTo]) {
            if ($reportsTo === 'RGD-0002') {
                continue; // already set to the manager above.
            }
            $leadId = Employee::where('employee_code', $reportsTo)->value('id');
            if ($leadId !== null) {
                Employee::where('employee_code', $code)->update(['manager_id' => $leadId]);
            }
        }
    }
}
