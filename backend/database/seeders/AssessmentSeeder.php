<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

class AssessmentSeeder extends Seeder
{
    public function run(): void
    {
        DB::table('assessments')->insertOrIgnore([
            [
                'id'               => 1,
                'title_ar'         => 'مهارات المستقبل',
                'title_en'         => 'Future Skills',
                'slug'             => 'future-skills',
                'description_ar'   => 'قياس مهارات المستقبل لدى الطلاب في أربعة محاور: المهارات الذهنية والرقمية والشخصية والاجتماعية',
                'description_en'   => 'Measuring future skills for students across four domains: cognitive, digital, personal, and social skills',
                'duration_minutes' => null,
                'pass_score'       => null,
                'is_active'        => 1,
                'created_at'       => '2025-09-12 20:00:00',
                'updated_at'       => '2025-09-12 20:00:00',
            ],
        ]);
    }
}
