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
 *   - adds the missing `accountant` role user (accountant@cyclecraft.local);
 *   - backfills hourly rates onto the three AdminUserSeeder-linked
 *     employees (CCT-0001..0003), which previously had rate 0;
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
            ['email' => 'accountant@cyclecraft.local'],
            [
                'name' => 'Karim Doss',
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
            'CCT-0001' => 30_000, // admin   — 300 EGP/hr
            'CCT-0002' => 25_000, // manager — 250 EGP/hr
            'CCT-0003' => 15_000, // engineer — 150 EGP/hr
        ];

        foreach ($rates as $code => $rate) {
            Employee::where('employee_code', $code)
                ->where('hourly_rate_piasters', 0)
                ->update(['hourly_rate_piasters' => $rate]);
        }
    }

    private function seedDemoCohort(): void
    {
        $manager = Employee::where('employee_code', 'CCT-0002')->first();
        $defaultPositionId = Position::query()->value('id'); // nullable FK; any is fine.

        // employee_code => [name_en, name_ar, department, rate piasters/hr, reports_to]
        //
        // Arabic names are real translations rather than a copy of the Latin
        // string, so the directory, exports and PDF rendering get exercised
        // in both scripts (the app is Arabic-default and RTL).
        $cohort = [
            ['DEMO-E01', 'Tarek Salah', 'طارق صلاح',  'Engineering',    20_000, 'CCT-0002'],
            ['DEMO-E02', 'Mona Adel', 'منى عادل',    'Engineering',    10_000, 'DEMO-E01'],
            ['DEMO-E03', 'Karim Fouad', 'كريم فؤاد',  'Engineering',    15_000, 'DEMO-E01'],
            ['DEMO-E04', 'Sara Nabil', 'سارة نبيل',   'Engineering',    12_000, 'DEMO-E01'],
            ['DEMO-E05', 'Youssef Amir', 'يوسف عامر', 'Engineering',    18_000, 'CCT-0002'],
            ['DEMO-E06', 'Heba Mostafa', 'هبة مصطفى', 'Engineering',    22_000, 'CCT-0002'],
            ['DEMO-E07', 'Omar Khaled', 'عمر خالد',  'Engineering',    16_000, 'CCT-0002'],
            ['DEMO-E08', 'Nourhan Said', 'نورهان سعيد', 'Accounting',     14_000, 'CCT-0002'],
            ['DEMO-E09', 'Aly Hassan', 'علي حسن',   'Administration',  9_000, 'CCT-0002'],
            ['DEMO-E10', 'Dina Fathy', 'دينا فتحي',   'Engineering',    13_000, 'DEMO-E01'],
        ];

        // First pass: create everyone (manager_id resolved in a second pass
        // so codes that report to other DEMO codes always resolve).
        $seq = 1;
        foreach ($cohort as [$code, $name, $nameAr, $dept, $rate]) {
            Employee::firstOrCreate(
                ['employee_code' => $code],
                [
                    'full_name_en' => $name,
                    'full_name_ar' => $nameAr,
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
        foreach ($cohort as [$code, , , , , $reportsTo]) {
            if ($reportsTo === 'CCT-0002') {
                continue; // already set to the manager above.
            }
            $leadId = Employee::where('employee_code', $reportsTo)->value('id');
            if ($leadId !== null) {
                Employee::where('employee_code', $code)->update(['manager_id' => $leadId]);
            }
        }
    }
}
