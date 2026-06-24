<?php

namespace Database\Seeders;

use App\Models\TaskStatus;
use Illuminate\Database\Seeder;

class TaskStatusSeeder extends Seeder
{
    public function run(): void
    {
        $statuses = [
            ['name' => 'To Do',       'color' => '#6b7280', 'order' => 1, 'is_default' => true,  'is_terminal' => false],
            ['name' => 'In Progress', 'color' => '#2563eb', 'order' => 2, 'is_default' => false, 'is_terminal' => false],
            ['name' => 'Submitted',   'color' => '#f59e0b', 'order' => 3, 'is_default' => false, 'is_terminal' => false],
            ['name' => 'Completed',   'color' => '#16a34a', 'order' => 4, 'is_default' => false, 'is_terminal' => true],
        ];

        foreach ($statuses as $status) {
            TaskStatus::firstOrCreate(['name' => $status['name']], $status);
        }
    }
}
