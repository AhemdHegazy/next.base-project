<?php

namespace Database\Seeders;

use App\Models\NonBillableCategory;
use Illuminate\Database\Seeder;

/**
 * Seeds the 10 original non-billable categories that were previously
 * hardcoded in the NonBillableCategory PHP enum. The `key` values
 * match the existing timesheet_entries.non_billable_category data.
 */
class NonBillableCategorySeeder extends Seeder
{
    public function run(): void
    {
        $categories = [
            ['key' => 'general_office',       'name_en' => 'General Office',       'name_ar' => null, 'sort_order' => 0],
            ['key' => 'general_engineering',   'name_en' => 'General Engineering',   'name_ar' => null, 'sort_order' => 1],
            ['key' => 'general_marketing',     'name_en' => 'General Marketing',     'name_ar' => null, 'sort_order' => 2],
            ['key' => 'standard_details',      'name_en' => 'Standard Details',      'name_ar' => null, 'sort_order' => 3],
            ['key' => 'seminars_and_courses',  'name_en' => 'Seminars and Courses',  'name_ar' => null, 'sort_order' => 4],
            ['key' => 'illness_and_medical',   'name_en' => 'Illness and Medical',   'name_ar' => null, 'sort_order' => 5],
            ['key' => 'vacation',              'name_en' => 'Vacation',              'name_ar' => null, 'sort_order' => 6],
            ['key' => 'statutory_holidays',    'name_en' => 'Statutory Holidays',    'name_ar' => null, 'sort_order' => 7],
            ['key' => 'time_in_lieu',          'name_en' => 'Time in Lieu',          'name_ar' => null, 'sort_order' => 8],
            ['key' => 'other',                 'name_en' => 'Other',                 'name_ar' => null, 'sort_order' => 9],
        ];

        foreach ($categories as $cat) {
            NonBillableCategory::firstOrCreate(
                ['key' => $cat['key']],
                $cat,
            );
        }
    }
}
