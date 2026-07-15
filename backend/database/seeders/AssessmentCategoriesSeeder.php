<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

/**
 * The four global skill domains.
 *
 * These are shared by every assessment (and by career paths, passport designs
 * and the compass), so they carry no assessment_id — AssessmentSeeder's
 * assessment is linked to them through the assessment_category pivot below.
 *
 * The literal ids are load-bearing: career_paths and the passport designs key
 * off them. insertOrIgnore keeps the seeder idempotent.
 */
class AssessmentCategoriesSeeder extends Seeder
{
    public function run(): void
    {
        DB::table('categories')->insertOrIgnore([
            [
                'id'             => 1,
                'name_ar'        => 'المهارات الذهنية',
                'name_en'        => 'المهارات الذهنية',
                'description_ar' => "تتضمن 10 فقرات تقيس قدرة الطالب على التفكير النقدي والتحليلي والإبداعي، وحل المشكلات المعقدة، واتخاذ القرارات الرشيدة؛ بما يضمن التعامل مع مواقف جديدة بمرونة وابتكار",
                'description_en' => null,
                'color'          => '#1F6B4C',
                'weight'         => 1,
                'order'          => 1,
                'created_at'     => '2025-09-12 20:25:26',
                'updated_at'     => '2025-09-13 19:10:42',
            ],
            [
                'id'             => 2,
                'name_ar'        => 'المهارات الرقمية',
                'name_en'        => 'المهارات الرقمية',
                'description_ar' => "تتضمن 10 فقرات تقيس قدرة الطالب على التعامل مع التقنية، وإدارة المعلومات، وضمان الاستخدام الآمن والمسؤول للأدوات الرقمية، إلى جانب توظيفها في التعلم والإنتاجية",
                'description_en' => null,
                'color'          => '#1B2A4A',
                'weight'         => 1,
                'order'          => 2,
                'created_at'     => '2025-09-12 20:29:03',
                'updated_at'     => '2025-09-13 19:11:02',
            ],
            [
                'id'             => 3,
                'name_ar'        => 'المهارات الشخصية',
                'name_en'        => 'المهارات الشخصية',
                'description_ar' => "تتضمن 10 فقرات تقيس قدرة الطالب على إدارة الذات مثل المرونة، الانضباط، المبادرة، والقدرة على التعلم المستمر",
                'description_en' => null,
                'color'          => '#7A5A1E',
                'weight'         => 1,
                'order'          => 3,
                'created_at'     => '2025-09-12 20:29:08',
                'updated_at'     => '2025-09-13 19:11:17',
            ],
            [
                'id'             => 4,
                'name_ar'        => 'المهارات الاجتماعية',
                'name_en'        => 'المهارات الاجتماعية',
                'description_ar' => "تتضمن 10 فقرات تغطي مهارات التواصل الفعّال، التعاون، العمل بروح الفريق، والقدرة على بناء علاقات إيجابية، بما يعزز المواطنة الفاعلة والمسؤولية المجتمعية",
                'description_en' => null,
                'color'          => '#6E1F2A',
                'weight'         => 1,
                'order'          => 4,
                'created_at'     => '2025-09-13 19:11:34',
                'updated_at'     => '2025-09-16 00:39:59',
            ],
        ]);

        // Link them to the seeded assessment. Without this the domains exist but no
        // assessment tests any of them, so the take screen would come back empty.
        DB::table('assessment_category')->insertOrIgnore(
            collect([1, 2, 3, 4])
                ->map(fn (int $categoryId) => ['assessment_id' => 1, 'category_id' => $categoryId])
                ->all()
        );
    }
}
