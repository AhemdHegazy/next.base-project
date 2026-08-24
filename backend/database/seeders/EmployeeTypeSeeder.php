<?php

namespace Database\Seeders;

use App\Models\EmployeeType;
use Illuminate\Database\Seeder;

/**
 * Seeds the 3 types that used to be the `EmploymentType` enum. Codes
 * match the old enum values so existing data (where the employees
 * table still stores `full_time`/`part_time`/`contract` as strings)
 * can map to these rows by code.
 */
class EmployeeTypeSeeder extends Seeder
{
    public function run(): void
    {
        $types = [
            ['code' => 'full_time', 'name' => 'Full Time', 'pay_scheme' => 'full_time', 'sort_order' => 1],
            ['code' => 'part_time', 'name' => 'Part Time', 'pay_scheme' => 'part_time', 'sort_order' => 2],
            ['code' => 'contract', 'name' => 'Contract', 'pay_scheme' => 'freelance', 'sort_order' => 3],
        ];

        foreach ($types as $row) {
            EmployeeType::firstOrCreate(
                ['code' => $row['code']],
                array_merge($row, ['is_active' => true]),
            );
        }
    }
}
