<?php

namespace Database\Seeders;

use App\Models\Activity;
use Illuminate\Database\Seeder;

class ActivitySeeder extends Seeder
{
    public function run(): void
    {
        $activities = [
            // Station 1 — Discovery & Motivation (4 hours)
            [
                'station' => 1, 'order' => 1,
                'title_ar' => 'جلسة الاكتشاف الذاتي',
                'title_en' => 'Self-Discovery Session',
                'type' => 'live', 'modality' => 'sync',
                'duration_hours' => 2, 'duration_minutes' => 0,
            ],
            [
                'station' => 1, 'order' => 2,
                'title_ar' => 'تقييم الدافعية',
                'title_en' => 'Motivation Assessment',
                'type' => 'assessment', 'modality' => 'async',
                'duration_hours' => 2, 'duration_minutes' => 0,
            ],
            // Station 2 — Understanding & Acquisition (14 hours)
            [
                'station' => 2, 'order' => 1,
                'title_ar' => 'ورشة المهارات القيادية',
                'title_en' => 'Leadership Skills Workshop',
                'type' => 'workshop', 'modality' => 'sync',
                'duration_hours' => 3, 'duration_minutes' => 0,
            ],
            [
                'station' => 2, 'order' => 2,
                'title_ar' => 'المحتوى المعرفي المتخصص',
                'title_en' => 'Specialized Knowledge Content',
                'type' => 'content', 'modality' => 'async',
                'duration_hours' => 3, 'duration_minutes' => 0,
            ],
            [
                'station' => 2, 'order' => 3,
                'title_ar' => 'البث المعرفي',
                'title_en' => 'Knowledge Podcast',
                'type' => 'podcast', 'modality' => 'async',
                'duration_hours' => 2, 'duration_minutes' => 0,
            ],
            [
                'station' => 2, 'order' => 4,
                'title_ar' => 'جلسة الإرشاد الفردي',
                'title_en' => 'Individual Mentoring Session',
                'type' => 'mentoring', 'modality' => 'sync',
                'duration_hours' => 2, 'duration_minutes' => 0,
            ],
            [
                'station' => 2, 'order' => 5,
                'title_ar' => 'خطة تطوير المهارات',
                'title_en' => 'Skill Development Plan',
                'type' => 'plan', 'modality' => 'async',
                'duration_hours' => 4, 'duration_minutes' => 0,
            ],
            // Station 3 — Reflection & Impact (17 hours)
            [
                'station' => 3, 'order' => 1,
                'title_ar' => 'مشروع التأثير المجتمعي',
                'title_en' => 'Community Impact Project',
                'type' => 'community', 'modality' => 'async',
                'duration_hours' => 5, 'duration_minutes' => 0,
            ],
            [
                'station' => 3, 'order' => 2,
                'title_ar' => 'ورشة التفكير الإبداعي',
                'title_en' => 'Creative Thinking Workshop',
                'type' => 'workshop', 'modality' => 'sync',
                'duration_hours' => 3, 'duration_minutes' => 0,
            ],
            [
                'station' => 3, 'order' => 3,
                'title_ar' => 'تقييم المشروع النهائي',
                'title_en' => 'Final Project Assessment',
                'type' => 'assessment', 'modality' => 'async',
                'duration_hours' => 4, 'duration_minutes' => 0,
            ],
            [
                'station' => 3, 'order' => 4,
                'title_ar' => 'جلسة الانعكاس والتقييم الذاتي',
                'title_en' => 'Reflection & Self-Assessment Session',
                'type' => 'live', 'modality' => 'sync',
                'duration_hours' => 2, 'duration_minutes' => 0,
            ],
            [
                'station' => 3, 'order' => 5,
                'title_ar' => 'تقديم المنتج المعرفي',
                'title_en' => 'Knowledge Product Presentation',
                'type' => 'podcast', 'modality' => 'sync',
                'duration_hours' => 3, 'duration_minutes' => 0,
            ],
        ];

        $defaultRubric = [
            '8' => ['ar' => 'يستوفي المتطلبات الأساسية', 'en' => 'Meets basic requirements'],
            '9' => ['ar' => 'يتجاوز التوقعات', 'en' => 'Exceeds expectations'],
            '10' => ['ar' => 'أداء استثنائي ومتميز', 'en' => 'Exceptional and outstanding performance'],
        ];

        foreach ($activities as $data) {
            Activity::firstOrCreate(
                ['station' => $data['station'], 'order' => $data['order']],
                array_merge($data, [
                    'min_score' => 8,
                    'max_score' => 10,
                    'rubric_json' => $defaultRubric,
                ]),
            );
        }
    }
}
