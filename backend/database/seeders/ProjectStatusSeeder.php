<?php

namespace Database\Seeders;

use App\Models\ProjectStatus;
use Illuminate\Database\Seeder;

/**
 * Seeds the default project lifecycle statuses. The old enum had only
 * `active` / `archived`; that distinction is preserved via `is_terminal`
 * (non-terminal = "active", terminal = "archived/closed").
 *
 *   - "Active"    is_default (where new projects + backfilled `active` land)
 *   - "Archived"  is_terminal (where backfilled `archived` land)
 */
class ProjectStatusSeeder extends Seeder
{
    public function run(): void
    {
        $statuses = [
            ['name' => 'Active',    'color' => '#2563eb', 'order' => 1, 'is_default' => true,  'is_terminal' => false],
            ['name' => 'On Hold',   'color' => '#f59e0b', 'order' => 2, 'is_default' => false, 'is_terminal' => false],
            ['name' => 'Completed', 'color' => '#16a34a', 'order' => 3, 'is_default' => false, 'is_terminal' => true],
            ['name' => 'Archived',  'color' => '#6b7280', 'order' => 4, 'is_default' => false, 'is_terminal' => true],
        ];

        foreach ($statuses as $status) {
            ProjectStatus::firstOrCreate(['name' => $status['name']], $status);
        }
    }
}
