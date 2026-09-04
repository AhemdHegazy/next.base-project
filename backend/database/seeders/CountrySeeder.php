<?php

namespace Database\Seeders;

use App\Models\Country;
use Illuminate\Database\Seeder;

/**
 * Seeds the three countries Cycle Craft operates across. Idempotent via
 * `firstOrCreate` keyed on the ISO 3166-1 alpha-2 `code`, so re-seeding
 * never duplicates rows or wipes admin edits.
 *
 * There was no CountrySeeder before this — the `countries` table shipped
 * empty, yet `projects.country_id` references it. This fills that gap.
 */
class CountrySeeder extends Seeder
{
    public function run(): void
    {
        $rows = [
            ['code' => 'EG', 'name_en' => 'Egypt',        'name_ar' => 'مصر',      'sort_order' => 1],
            ['code' => 'SA', 'name_en' => 'Saudi Arabia', 'name_ar' => 'السعودية', 'sort_order' => 2],
            ['code' => 'AE', 'name_en' => 'United Arab Emirates', 'name_ar' => 'الإمارات', 'sort_order' => 3],
        ];

        foreach ($rows as $row) {
            Country::firstOrCreate(
                ['code' => $row['code']],
                array_merge($row, ['is_active' => true]),
            );
        }
    }
}
