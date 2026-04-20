<?php

namespace Database\Seeders;

use App\Models\Position;
use Illuminate\Database\Seeder;

/**
 * Seeds a handful of default positions. Admins add more from the
 * admin UI as needed.
 */
class PositionSeeder extends Seeder
{
    public function run(): void
    {
        $positions = [
            ['name' => 'Structural Engineer', 'sort_order' => 1],
            ['name' => 'MEP Engineer', 'sort_order' => 2],
            ['name' => 'Architect', 'sort_order' => 3],
            ['name' => 'Project Manager', 'sort_order' => 4],
            ['name' => 'Site Engineer', 'sort_order' => 5],
            ['name' => 'BIM Coordinator', 'sort_order' => 6],
            ['name' => 'Accountant', 'sort_order' => 7],
            ['name' => 'HR Specialist', 'sort_order' => 8],
            ['name' => 'Administrative Assistant', 'sort_order' => 9],
        ];

        foreach ($positions as $row) {
            Position::firstOrCreate(
                ['name' => $row['name']],
                array_merge($row, ['is_active' => true]),
            );
        }
    }
}
