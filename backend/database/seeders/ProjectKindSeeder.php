<?php

namespace Database\Seeders;

use App\Models\ProjectKind;
use Illuminate\Database\Seeder;

/**
 * Seeds the default project kinds — C (Concrete) and T (Technical) —
 * matching the customer's existing Excel labels. Idempotent via
 * firstOrCreate so re-seeding is safe.
 *
 * Admins can add new kinds (Steel, MEP, Geotechnical, …) from the
 * admin UI without editing this file.
 */
class ProjectKindSeeder extends Seeder
{
    public function run(): void
    {
        $kinds = [
            ['code' => 'C', 'name' => 'Concrete', 'name_ar' => 'خرسانة', 'sort_order' => 1],
            ['code' => 'T', 'name' => 'Technical', 'name_ar' => 'فني', 'sort_order' => 2],
        ];

        foreach ($kinds as $kind) {
            ProjectKind::firstOrCreate(
                ['code' => $kind['code']],
                array_merge($kind, ['is_active' => true]),
            );
        }
    }
}
