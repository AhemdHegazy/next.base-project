<?php

namespace Database\Seeders;

use App\Models\Journey;
use App\Models\JourneyPhase;
use App\Models\JourneyStation;
use App\Models\Activity;
use Illuminate\Database\Seeder;

class JourneySeeder extends Seeder
{
    public function run(): void
    {
        // ── Journey ──────────────────────────────────────────────────────────
        $journey = Journey::firstOrCreate(
            ['title_ar' => 'رحلة المؤثر المهاري'],
            [
                'title_en'       => 'Skill Influencer Journey',
                'description_ar' => 'رحلة تأهيلية متكاملة تهدف إلى بناء المهارات وتطويرها عبر مراحل منظمة',
                'description_en' => 'A comprehensive qualification journey aimed at building and developing skills through structured phases',
                'is_active'      => true,
            ]
        );

        // ── Phases ───────────────────────────────────────────────────────────
        $phase1 = JourneyPhase::firstOrCreate(
            ['journey_id' => $journey->id, 'order' => 1],
            [
                'title_ar'       => 'التهيئة والانطلاق',
                'title_en'       => 'Preparation & Launch',
                'duration_hours' => null,
                'is_external'    => true,
            ]
        );

        $phase2 = JourneyPhase::firstOrCreate(
            ['journey_id' => $journey->id, 'order' => 2],
            [
                'title_ar'       => 'التأهيل والتأثير',
                'title_en'       => 'Qualification & Influence',
                'duration_hours' => 35,
                'is_external'    => false,
            ]
        );

        $phase3 = JourneyPhase::firstOrCreate(
            ['journey_id' => $journey->id, 'order' => 3],
            [
                'title_ar'       => 'التقييم والتحفيز',
                'title_en'       => 'Evaluation & Motivation',
                'duration_hours' => null,
                'is_external'    => false,
            ]
        );

        $phase4 = JourneyPhase::firstOrCreate(
            ['journey_id' => $journey->id, 'order' => 4],
            [
                'title_ar'       => 'التوثيق والإغلاق',
                'title_en'       => 'Documentation & Closure',
                'duration_hours' => null,
                'is_external'    => false,
            ]
        );

        // ── Phase 2 Stations ─────────────────────────────────────────────────
        $station1 = JourneyStation::firstOrCreate(
            ['phase_id' => $phase2->id, 'order' => 1],
            [
                'title_ar'       => 'الاكتشاف والحافزية',
                'title_en'       => 'Discovery & Motivation',
                'duration_hours' => 4,
            ]
        );

        $station2 = JourneyStation::firstOrCreate(
            ['phase_id' => $phase2->id, 'order' => 2],
            [
                'title_ar'       => 'الفهم والاكتساب',
                'title_en'       => 'Understanding & Acquisition',
                'duration_hours' => 14,
            ]
        );

        $station3 = JourneyStation::firstOrCreate(
            ['phase_id' => $phase2->id, 'order' => 3],
            [
                'title_ar'       => 'الانعكاس والتأثير',
                'title_en'       => 'Reflection & Impact',
                'duration_hours' => 17,
            ]
        );

        // ── Phase 2 Steps ─────────────────────────────────────────────────────
        // Station 1 — 5 steps
        $this->createStep($journey->id, $phase2->id, $station1->id, [
            'title_ar'          => 'اللقاء التعريفي',
            'title_en'          => 'Introductory Meeting',
            'type'              => 'attendance',
            'order'             => 1,
            'is_primary'        => true,
            'grade_upper'       => 5,
            'grade_lower'       => null,
            'approval_indicator' => 'facilitator_dropdown',
            'criterion_upper_ar' => null,
            'criterion_lower_ar' => null,
            'config_json'       => null,
        ]);

        $this->createStep($journey->id, $phase2->id, $station1->id, [
            'title_ar'          => 'مجالس السفراء',
            'title_en'          => 'Ambassador Councils',
            'type'              => 'reflection',
            'order'             => 2,
            'is_primary'        => false,
            'grade_upper'       => 5,
            'grade_lower'       => 3,
            'approval_indicator' => 'facilitator_dropdown',
            'criterion_upper_ar' => 'مشاركة عميقة ومؤثرة في مجلس السفراء مع ربط واضح بالمهارات المستهدفة',
            'criterion_lower_ar' => 'حضور ومشاركة أساسية في مجلس السفراء',
            'config_json'       => ['subtype' => 'ambassador', 'prompt_ar' => 'شارك تأملاتك من مجلس السفراء', 'prompt_en' => 'Share your reflections from the ambassador council'],
        ]);

        $this->createStep($journey->id, $phase2->id, $station1->id, [
            'title_ar'          => 'القياس المهاري القبلي',
            'title_en'          => 'Pre-Assessment',
            'type'              => 'assessment',
            'order'             => 3,
            'is_primary'        => true,
            'grade_upper'       => 10,
            'grade_lower'       => null,
            'approval_indicator' => 'automated',
            'criterion_upper_ar' => null,
            'criterion_lower_ar' => null,
            // assessment_id must be updated after seeding the actual assessment
            'config_json'       => ['assessment_id' => 1, 'assessment_type' => 'pre'],
        ]);

        $this->createStep($journey->id, $phase2->id, $station1->id, [
            'title_ar'          => 'مساحات التأمل',
            'title_en'          => 'Reflection Spaces',
            'type'              => 'reflection',
            'order'             => 4,
            'is_primary'        => false,
            'grade_upper'       => 5,
            'grade_lower'       => 3,
            'approval_indicator' => 'facilitator_dropdown',
            'criterion_upper_ar' => 'تأمل عميق يظهر وعياً ذاتياً ورؤية واضحة للنمو المهاري',
            'criterion_lower_ar' => 'تأمل أساسي يعكس الفهم العام للمهارات',
            'config_json'       => ['subtype' => 'space', 'prompt_ar' => 'تأمل في مهاراتك وكيف يمكن تطويرها', 'prompt_en' => 'Reflect on your skills and how they can be developed'],
        ]);

        $this->createStep($journey->id, $phase2->id, $station1->id, [
            'title_ar'          => 'القراءة الموجهة',
            'title_en'          => 'Guided Reading',
            'type'              => 'guided_reading',
            'order'             => 5,
            'is_primary'        => false,
            'grade_upper'       => 10,
            'grade_lower'       => 6,
            'approval_indicator' => 'facilitator_dropdown',
            'criterion_upper_ar' => 'استيعاب عميق للمحتوى مع ربط واضح بالواقع وأمثلة ذاتية',
            'criterion_lower_ar' => 'فهم أساسي للمحتوى المقروء',
            'config_json'       => ['prompts' => []],
            // prompts populated dynamically from assessment categories
        ]);

        // Station 2 — 4 steps
        $this->createStep($journey->id, $phase2->id, $station2->id, [
            'title_ar'          => 'ورش التأهيل التفاعلية',
            'title_en'          => 'Interactive Qualification Workshops',
            'type'              => 'attendance',
            'order'             => 6,
            'is_primary'        => true,
            'grade_upper'       => 10,
            'grade_lower'       => null,
            'approval_indicator' => 'facilitator_dropdown',
            'criterion_upper_ar' => null,
            'criterion_lower_ar' => null,
            'config_json'       => null,
        ]);

        $this->createStep($journey->id, $phase2->id, $station2->id, [
            'title_ar'          => 'الخطط المهارية',
            'title_en'          => 'Skill Plans',
            'type'              => 'skill_plan',
            'order'             => 7,
            'is_primary'        => false,
            'grade_upper'       => 10,
            'grade_lower'       => 5,
            'approval_indicator' => 'facilitator_dropdown',
            'criterion_upper_ar' => 'خطة مهارية متكاملة وواقعية مع أهداف محددة وخطوات عملية واضحة',
            'criterion_lower_ar' => 'خطة مهارية أساسية تتضمن الأهداف الرئيسية',
            'config_json'       => ['prompt_ar' => 'ضع خطتك المهارية للأسابيع القادمة', 'prompt_en' => 'Develop your skill plan for the coming weeks'],
        ]);

        $this->createStep($journey->id, $phase2->id, $station2->id, [
            'title_ar'          => 'مجتمعات التطبيق المهاري',
            'title_en'          => 'Skill Application Communities',
            'type'              => 'community_forum',
            'order'             => 8,
            'is_primary'        => false,
            'grade_upper'       => 10,
            'grade_lower'       => 8,
            'approval_indicator' => 'facilitator_dropdown',
            'criterion_upper_ar' => 'إسهام فعّال ومؤثر في المجتمع مع تفاعل بنّاء مع مشاركات الآخرين',
            'criterion_lower_ar' => 'مشاركة أساسية في مجتمع التطبيق المهاري',
            'config_json'       => ['fields' => ['description', 'uses_in_life', 'impact_on_society']],
        ]);

        $this->createStep($journey->id, $phase2->id, $station2->id, [
            'title_ar'          => 'خرائط المعرفة',
            'title_en'          => 'Knowledge Maps',
            'type'              => 'knowledge_map',
            'order'             => 9,
            'is_primary'        => false,
            'grade_upper'       => 15,
            'grade_lower'       => 8,
            'approval_indicator' => 'facilitator_dropdown',
            'criterion_upper_ar' => 'خريطة معرفية شاملة وعميقة تربط المفاهيم بالتطبيق العملي والقيم',
            'criterion_lower_ar' => 'خريطة معرفية أساسية تغطي المحاور الرئيسية',
            'config_json'       => [
                'fields' => [
                    'skill_name', 'concept_objective', 'associated_values',
                    'governing_principles', 'how_to_use', 'mature_behaviors', 'application_contexts',
                ],
            ],
        ]);

        // Station 3 — 3 steps
        $this->createStep($journey->id, $phase2->id, $station3->id, [
            'title_ar'          => 'البوصلة المهارية',
            'title_en'          => 'Skill Compass',
            'type'              => 'compass',
            'order'             => 10,
            'is_primary'        => false,
            'grade_upper'       => 10,
            'grade_lower'       => 7,
            'approval_indicator' => 'facilitator_dropdown',
            'criterion_upper_ar' => 'تحليل عميق للمهارات الأعلى مع خطط تطوير واضحة وقابلة للتطبيق',
            'criterion_lower_ar' => 'تحديد المهارات الأعلى مع خطة تطوير أساسية',
            'config_json'       => ['top_skills_count' => 3],
        ]);

        $this->createStep($journey->id, $phase2->id, $station3->id, [
            'title_ar'          => 'القياس المهاري البعدي',
            'title_en'          => 'Post-Assessment',
            'type'              => 'assessment',
            'order'             => 11,
            'is_primary'        => true,
            'grade_upper'       => 10,
            'grade_lower'       => null,
            'approval_indicator' => 'automated',
            'criterion_upper_ar' => null,
            'criterion_lower_ar' => null,
            // assessment_id must be updated after seeding the actual assessment
            'config_json'       => ['assessment_id' => 1, 'assessment_type' => 'post'],
        ]);

        $this->createStep($journey->id, $phase2->id, $station3->id, [
            'title_ar'          => 'تصميم جواز المعرفة والشارة',
            'title_en'          => 'Knowledge Passport & Badge Design',
            'type'              => 'passport',
            'order'             => 12,
            'is_primary'        => false,
            'grade_upper'       => null,
            'grade_lower'       => null,
            'approval_indicator' => 'automated',
            'criterion_upper_ar' => null,
            'criterion_lower_ar' => null,
            'config_json'       => null,
        ]);

        // ── Phase 3 Steps ─────────────────────────────────────────────────────
        $this->createStep($journey->id, $phase3->id, null, [
            'title_ar'          => 'تفعيل التحفيز',
            'title_en'          => 'Motivation Activation',
            'type'              => 'badge',
            'order'             => 1,
            'is_primary'        => false,
            'grade_upper'       => null,
            'grade_lower'       => null,
            'approval_indicator' => 'automated',
            'criterion_upper_ar' => null,
            'criterion_lower_ar' => null,
            'config_json'       => null,
        ]);

        // ── Phase 4 Steps ─────────────────────────────────────────────────────
        $this->createStep($journey->id, $phase4->id, null, [
            'title_ar'          => 'مستوى التقدم المهاري',
            'title_en'          => 'Skill Progress Level',
            'type'              => 'progress_report',
            'order'             => 1,
            'is_primary'        => false,
            'grade_upper'       => null,
            'grade_lower'       => null,
            'approval_indicator' => 'automated',
            'criterion_upper_ar' => null,
            'criterion_lower_ar' => null,
            'config_json'       => null,
        ]);

        $this->createStep($journey->id, $phase4->id, null, [
            'title_ar'          => 'الاحتفاءات الداخلية',
            'title_en'          => 'Internal Celebrations',
            'type'              => 'nominations_view',
            'order'             => 2,
            'is_primary'        => false,
            'grade_upper'       => null,
            'grade_lower'       => null,
            'approval_indicator' => 'automated',
            'criterion_upper_ar' => null,
            'criterion_lower_ar' => null,
            'config_json'       => null,
        ]);

        $this->createStep($journey->id, $phase4->id, null, [
            'title_ar'          => 'التقرير النهائي',
            'title_en'          => 'Final Report',
            'type'              => 'final_report',
            'order'             => 3,
            'is_primary'        => false,
            'grade_upper'       => null,
            'grade_lower'       => null,
            'approval_indicator' => 'automated',
            'criterion_upper_ar' => null,
            'criterion_lower_ar' => null,
            'config_json'       => null,
        ]);
    }

    private function createStep(int $journeyId, int $phaseId, ?int $stationId, array $data): Activity
    {
        return Activity::firstOrCreate(
            [
                'journey_id' => $journeyId,
                'phase_id'   => $phaseId,
                'station_id' => $stationId,
                'order'      => $data['order'],
            ],
            array_merge($data, [
                'journey_id' => $journeyId,
                'phase_id'   => $phaseId,
                'station_id' => $stationId,
                'is_active'  => true,
                'modality'   => null,
                'duration_hours'   => 0,
                'duration_minutes' => 0,
                'min_score'  => 0,
                'max_score'  => $data['grade_upper'] ?? 0,
            ])
        );
    }
}
