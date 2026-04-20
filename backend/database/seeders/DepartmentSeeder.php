<?php

namespace Database\Seeders;

use App\Models\Department;
use Illuminate\Database\Seeder;

/**
 * Seeds the 4 departments HR currently uses. Idempotent.
 */
class DepartmentSeeder extends Seeder
{
    public function run(): void
    {
        $departments = [
            ['name' => 'Engineering', 'sort_order' => 1],
            ['name' => 'Administration', 'sort_order' => 2],
            ['name' => 'Accounting', 'sort_order' => 3],
            ['name' => 'Management', 'sort_order' => 4],
        ];

        foreach ($departments as $row) {
            Department::firstOrCreate(
                ['name' => $row['name']],
                array_merge($row, ['is_active' => true]),
            );
        }
    }
}
