<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

class AssessmentSkillsSeeder extends Seeder
{
    public function run(): void
    {
        // IDs preserved from production (gaps: 6, 8, 10 were deleted in original system)
        // Upsert on id, updating only icon/color — keeps created_at/updated_at and any
        // existing content untouched while giving every skill a lucide icon + brand color.
        // Icon keys are kebab-case keys that already exist in SkillsPage.tsx ICON_MAP.
        //
        // category_id is the skill's domain, matching AssessmentCategoriesSeeder's
        // load-bearing ids: 1 ذهنية, 2 رقمية, 3 شخصية, 4 اجتماعية. The values below
        // were read back off production questions, so a fresh install matches the
        // live grouping. Deliberately NOT in the upsert's update list: on an
        // existing install the migration backfill already owns this column, and
        // an admin may have corrected it since.
        $rows = [
            ['id' =>  1, 'category_id' => 1, 'name_ar' => 'التحليل النقدي',                      'name_en' => 'Critical Analysis',               'slug' => 'critical-analysis',            'icon' => 'search',         'color' => '#6366f1', 'created_at' => '2025-09-13 17:13:35', 'updated_at' => '2025-09-25 08:51:42'],
            ['id' =>  2, 'category_id' => 1, 'name_ar' => 'الإدارة المالية',                     'name_en' => 'Financial Management',             'slug' => 'financial-management',         'icon' => 'wallet',         'color' => '#c48821', 'created_at' => '2025-09-13 19:13:28', 'updated_at' => '2025-09-25 09:18:09'],
            ['id' =>  3, 'category_id' => 1, 'name_ar' => 'الإبداع والابتكار',                   'name_en' => 'Creativity and Innovation',        'slug' => 'creativity-innovation',        'icon' => 'lightbulb',      'color' => '#ec4899', 'created_at' => '2025-09-13 19:13:35', 'updated_at' => '2025-09-25 08:52:15'],
            ['id' =>  4, 'category_id' => 1, 'name_ar' => 'حل المشكلات واتخاذ القرارات',         'name_en' => 'Problem Solving',                  'slug' => 'problem-solving',              'icon' => 'compass',        'color' => '#0ea5e9', 'created_at' => '2025-09-13 19:13:51', 'updated_at' => '2025-09-15 09:42:57'],
            ['id' =>  5, 'category_id' => 2, 'name_ar' => 'التعلم والتفاعل الرقمي',             'name_en' => 'Digital Learning',                 'slug' => 'digital-learning',             'icon' => 'monitor',        'color' => '#3b82f6', 'created_at' => '2025-09-13 19:15:09', 'updated_at' => '2025-09-25 09:24:21'],
            ['id' =>  7, 'category_id' => 2, 'name_ar' => 'البحث واستخدام البيانات',             'name_en' => 'Research and Data',                'slug' => 'research-and-data',            'icon' => 'database',       'color' => '#8b5cf6', 'created_at' => '2025-09-13 19:15:28', 'updated_at' => '2025-09-25 09:25:04'],
            ['id' =>  9, 'category_id' => 3, 'name_ar' => 'الوعي الوظيفي والمهني',              'name_en' => 'Career Awareness',                 'slug' => 'career-awareness',             'icon' => 'briefcase',      'color' => '#0d9488', 'created_at' => '2025-09-13 19:16:00', 'updated_at' => '2025-09-25 09:01:41'],
            ['id' => 11, 'category_id' => 3, 'name_ar' => 'الاتصال والتواصل',                   'name_en' => 'Communication',                    'slug' => 'communication',                'icon' => 'message-circle', 'color' => '#10b981', 'created_at' => '2025-09-13 19:16:11', 'updated_at' => '2025-09-25 09:03:35'],
            ['id' => 12, 'category_id' => 3, 'name_ar' => 'إدارة الوقت',                        'name_en' => 'Time Management',                  'slug' => 'time-management',              'icon' => 'clock',          'color' => '#f97316', 'created_at' => '2025-09-13 19:16:17', 'updated_at' => '2025-09-25 09:11:36'],
            ['id' => 13, 'category_id' => 4, 'name_ar' => 'الذكاء العاطفي',                     'name_en' => 'Emotional Intelligence',           'slug' => 'emotional-intelligence',       'icon' => 'heart',          'color' => '#ef4444', 'created_at' => '2025-09-13 19:16:35', 'updated_at' => '2025-09-25 09:13:50'],
            ['id' => 14, 'category_id' => 4, 'name_ar' => 'القيادة',                            'name_en' => 'Leadership',                       'slug' => 'leadership',                   'icon' => 'crown',          'color' => '#eab308', 'created_at' => '2025-09-13 19:16:42', 'updated_at' => '2025-09-13 19:16:42'],
            ['id' => 15, 'category_id' => 4, 'name_ar' => 'التعايش واحترام الآخر',             'name_en' => 'Coexistence and Respect',          'slug' => 'coexistence-respect',          'icon' => 'handshake',      'color' => '#06b6d4', 'created_at' => '2025-09-13 19:16:50', 'updated_at' => '2025-09-25 09:14:40'],
            ['id' => 16, 'category_id' => 4, 'name_ar' => 'المواطنة',                           'name_en' => 'Citizenship',                      'slug' => 'citizenship',                  'icon' => 'globe',          'color' => '#22c55e', 'created_at' => '2025-09-13 19:16:59', 'updated_at' => '2025-09-25 09:17:17'],
        ];

        // Insert missing rows; for existing rows only icon/color are refreshed.
        DB::table('skills')->upsert($rows, ['id'], ['icon', 'color']);
    }
}
