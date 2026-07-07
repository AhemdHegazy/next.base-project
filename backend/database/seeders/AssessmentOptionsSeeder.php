<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

class AssessmentOptionsSeeder extends Seeder
{
    public function run(): void
    {
        $now = now();

        DB::table('options')->insertOrIgnore([
            // Positive options: higher weight = more positive response
            ['text_ar' => 'دائما',    'text_en' => 'Always',    'weight' => 5, 'type' => 'positive', 'order' => 1, 'assessment_id' => 1, 'category_id' => null, 'question_id' => null, 'created_at' => $now, 'updated_at' => $now],
            ['text_ar' => 'غالبًا',   'text_en' => 'Often',     'weight' => 4, 'type' => 'positive', 'order' => 2, 'assessment_id' => 1, 'category_id' => null, 'question_id' => null, 'created_at' => $now, 'updated_at' => $now],
            ['text_ar' => 'أحيانًا',  'text_en' => 'Sometimes', 'weight' => 3, 'type' => 'positive', 'order' => 3, 'assessment_id' => 1, 'category_id' => null, 'question_id' => null, 'created_at' => $now, 'updated_at' => $now],
            ['text_ar' => 'نادرا ً',  'text_en' => 'Rarely',    'weight' => 2, 'type' => 'positive', 'order' => 4, 'assessment_id' => 1, 'category_id' => null, 'question_id' => null, 'created_at' => $now, 'updated_at' => $now],
            ['text_ar' => 'إطلاقًا',  'text_en' => 'Never',     'weight' => 1, 'type' => 'positive', 'order' => 5, 'assessment_id' => 1, 'category_id' => null, 'question_id' => null, 'created_at' => $now, 'updated_at' => $now],
            // Negative options: inverted weights (agreeing with negative question = lower score)
            ['text_ar' => 'دائما',    'text_en' => 'Always',    'weight' => 1, 'type' => 'negative', 'order' => 1, 'assessment_id' => 1, 'category_id' => null, 'question_id' => null, 'created_at' => $now, 'updated_at' => $now],
            ['text_ar' => 'غالبًا',   'text_en' => 'Often',     'weight' => 2, 'type' => 'negative', 'order' => 2, 'assessment_id' => 1, 'category_id' => null, 'question_id' => null, 'created_at' => $now, 'updated_at' => $now],
            ['text_ar' => 'أحيانًا',  'text_en' => 'Sometimes', 'weight' => 3, 'type' => 'negative', 'order' => 3, 'assessment_id' => 1, 'category_id' => null, 'question_id' => null, 'created_at' => $now, 'updated_at' => $now],
            ['text_ar' => 'نادرا ً',  'text_en' => 'Rarely',    'weight' => 4, 'type' => 'negative', 'order' => 4, 'assessment_id' => 1, 'category_id' => null, 'question_id' => null, 'created_at' => $now, 'updated_at' => $now],
            ['text_ar' => 'إطلاقًا',  'text_en' => 'Never',     'weight' => 5, 'type' => 'negative', 'order' => 5, 'assessment_id' => 1, 'category_id' => null, 'question_id' => null, 'created_at' => $now, 'updated_at' => $now],
        ]);
    }
}
