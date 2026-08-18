<?php

namespace Database\Seeders;

use App\Models\Activity;
use App\Models\Journey;
use App\Models\JourneyPhase;
use App\Models\JourneyStation;
use Illuminate\Database\Seeder;

/**
 * Snapshot of the live journey structure as authored through the admin UI.
 *
 * Rows are keyed by (parent, order) rather than by id, so ids are assigned by
 * the database and are not expected to match the source environment.
 *
 * The post-assessment step points at assessment id 3 and the pre-assessment at
 * id 1 via config_json. These are plain integers in a JSON column with no
 * foreign key behind them, so nothing fails loudly if those assessments are
 * absent — this seeder must run after AssessmentSeeder.
 */
class JourneySeeder extends Seeder
{
    public function run(): void
    {
        // ── Journey ──────────────────────────────────────────────────────────
        $journey = Journey::firstOrCreate(
            ['title_ar' => 'رحلة المؤثر المهاري'],
            [
                'title_en'           => 'Journy Skills',
                'description_ar'     => 'Et cillum ipsum sit',
                'description_en'     => 'Exercitationem a ven',
                'is_active'          => true,
                'passport_threshold' => 70,
                'badge_threshold'    => 95,
            ]
        );

        // ── Phases ───────────────────────────────────────────────────────────
        $phase1 = JourneyPhase::firstOrCreate(
            ['journey_id' => $journey->id, 'order' => 1],
            [
                'title_ar'       => 'المرحلة الأولي (التهيئة والأنطلاق)',
                'title_en'       => 'المرحلة الأولي (التهيئة والأنطلاق)',
                'duration_hours' => 0,
                'is_external'    => true,
            ]
        );

        $phase2 = JourneyPhase::firstOrCreate(
            ['journey_id' => $journey->id, 'order' => 2],
            [
                'title_ar'       => 'المرحلة الثانيه (التأهيل والتأثير)',
                'title_en'       => 'المرحلة الثانيه (التأهيل والتأثير)',
                'duration_hours' => 35,
                'is_external'    => false,
            ]
        );

        $phase3 = JourneyPhase::firstOrCreate(
            ['journey_id' => $journey->id, 'order' => 3],
            [
                'title_ar'       => 'المرحلة الثالثة (التقييم و التحفيز)',
                'title_en'       => 'المرحلة الثالثة (التقييم و التحفيز)',
                'duration_hours' => 0,
                'is_external'    => true,
            ]
        );

        $phase4 = JourneyPhase::firstOrCreate(
            ['journey_id' => $journey->id, 'order' => 4],
            [
                'title_ar'       => 'المرحلة الرابعه (التوثيق والأغلاق)',
                'title_en'       => 'المرحلة الرابعه (التوثيق والأغلاق)',
                'duration_hours' => 0,
                'is_external'    => true,
            ]
        );

        // ── Phase 2 Stations ─────────────────────────────────────────────────
        $station1 = JourneyStation::firstOrCreate(
            ['phase_id' => $phase2->id, 'order' => 1],
            [
                'title_ar'       => 'الأكتشاف والحافزية',
                'title_en'       => 'الأكتشاف والحافزية',
                'duration_hours' => 4,
            ]
        );

        $station2 = JourneyStation::firstOrCreate(
            ['phase_id' => $phase2->id, 'order' => 2],
            [
                'title_ar'       => 'الفهم والاكتساب',
                'title_en'       => 'الفهم والاكتساب',
                'duration_hours' => 14,
            ]
        );

        $station3 = JourneyStation::firstOrCreate(
            ['phase_id' => $phase2->id, 'order' => 3],
            [
                'title_ar'       => 'الأنعكاس والتأثير',
                'title_en'       => 'الأنعكاس والتأثير',
                'duration_hours' => 17,
            ]
        );

        $station4 = JourneyStation::firstOrCreate(
            ['phase_id' => $phase2->id, 'order' => 4],
            [
                'title_ar'       => 'قمرة المعرفة بالمهارات',
                'title_en'       => 'قمرة المعرفة بالمهارات',
                'duration_hours' => 1,
            ]
        );

        // ── Phase 1 Steps (phase-level, no station) ──────────────────────────
        $this->createStep($journey->id, $phase1->id, null, [
            'title_ar'       => 'خطابات إدارات التعليم',
            'title_en'       => 'خطابات إدارات التعليم',
            'type'           => 'step',
            'order'          => 1,
            'duration_hours' => 0,
        ]);

        $this->createStep($journey->id, $phase1->id, null, [
            'title_ar'       => 'المادة الإثرائية القبلية المركزية مع المنسقين',
            'title_en'       => 'المادة الإثرائية القبلية المركزية مع المنسقين',
            'type'           => 'step',
            'order'          => 2,
            'duration_hours' => null,
        ]);

        $this->createStep($journey->id, $phase1->id, null, [
            'title_ar'       => 'ترشيح الميسرين المنسقين والطلاب',
            'title_en'       => 'ترشيح الميسرين المنسقين والطلاب',
            'type'           => 'step',
            'order'          => 3,
            'duration_hours' => null,
        ]);

        $this->createStep($journey->id, $phase1->id, null, [
            'title_ar'       => 'مخيمات المهارات للميسرين ومدراء المدارس',
            'title_en'       => 'مخيمات المهارات للميسرين ومدراء المدارس',
            'type'           => 'step',
            'order'          => 4,
            'duration_hours' => 0,
        ]);

        $this->createStep($journey->id, $phase1->id, null, [
            'title_ar'       => 'خطط المتابعه للإدارات',
            'title_en'       => 'خطط المتابعه للإدارات',
            'type'           => 'step',
            'order'          => 5,
            'duration_hours' => null,
        ]);

        // ── Phase 2 / Station 1 — الأكتشاف والحافزية ─────────────────────────
        $this->createStep($journey->id, $phase2->id, $station1->id, [
            'title_ar'           => 'القاء التعريفي',
            'title_en'           => 'القاء التعريفي',
            'type'               => 'attendance',
            'order'              => 1,
            'duration_hours'     => 1,
            'is_primary'         => true,
            'grade_upper'        => 5,
            'grade_lower'        => null,
            'approval_indicator' => 'facilitator_dropdown',
            'criterion_upper_ar' => 'حضور اجباري للطلاب لاستحقاق الدرجة',
            'criterion_lower_ar' => 'حضور اجباري للطلاب لاستحقاق الدرجة',
            'config_json'        => ['facilitator_options_ar' => ['حضر', 'لم يحضر']],
        ]);

        $this->createStep($journey->id, $phase2->id, $station1->id, [
            'title_ar'           => 'مجلس السفراء',
            'title_en'           => 'مجلس السفراء',
            'type'               => 'attendance',
            'order'              => 2,
            'duration_hours'     => 1,
            'grade_upper'        => 5,
            'grade_lower'        => 3,
            'approval_indicator' => 'facilitator_dropdown',
            'criterion_upper_ar' => 'عادي: الأقل - إجابة محدودة-',
            'criterion_lower_ar' => 'مؤثر: الأعلى - ظهور الدافعية والحماس والرغبة في معايشة رحلة المبادرة',
            'config_json'        => ['facilitator_options_ar' => ['حضر', 'لم يحضر']],
        ]);

        $this->createStep($journey->id, $phase2->id, $station1->id, [
            'title_ar'           => 'القياس المهاري القبلي',
            'title_en'           => 'القياس المهاري القبلي',
            'type'               => 'assessment_pre',
            'order'              => 3,
            'duration_hours'     => 1,
            'is_primary'         => true,
            'grade_upper'        => 10,
            'grade_lower'        => null,
            'approval_indicator' => 'automated',
            'criterion_upper_ar' => 'كاملة عند الإتمام',
            'criterion_lower_ar' => 'كاملة عند الإتمام',
            'config_json'        => ['assessment_id' => 1, 'assessment_type' => 'pre'],
        ]);

        $this->createStep($journey->id, $phase2->id, $station1->id, [
            'title_ar'           => 'مساحات التأمل',
            'title_en'           => 'مساحات التأمل',
            'type'               => 'reflection_space',
            'order'              => 4,
            'duration_hours'     => 1,
            'grade_upper'        => 5,
            'grade_lower'        => 3,
            'approval_indicator' => 'facilitator_dropdown',
            'criterion_upper_ar' => 'مؤثر: الأعلى - يظهر لديه عمق التوجه وفهم الاحتياج ونقاط القوة',
            'criterion_lower_ar' => 'عادي: الأقل - إجابة محدودة-',
            'config_json'        => ['prompt_ar' => null, 'prompt_en' => null],
        ]);

        // ── Phase 2 / Station 2 — الفهم والاكتساب ────────────────────────────
        $this->createStep($journey->id, $phase2->id, $station2->id, [
            'title_ar'           => 'القراءة الموجهة',
            'title_en'           => 'القراءة الموجهة',
            'type'               => 'guided_reading',
            'order'              => 1,
            'duration_hours'     => 4,
            'grade_upper'        => 10,
            'grade_lower'        => 6,
            'approval_indicator' => 'facilitator_dropdown',
            'criterion_upper_ar' => 'مؤثر: الأعلى - استفسارات شاملة للأربع مجالات',
            'criterion_lower_ar' => 'عادي: الأقل - إجابة محدودة-',
            // prompts are populated at runtime from the assessment categories
            'config_json'        => ['prompts' => []],
        ]);

        $this->createStep($journey->id, $phase2->id, $station2->id, [
            'title_ar'           => 'ورش التأهيل',
            'title_en'           => 'ورش التأهيل',
            'type'               => 'attendance_workshop',
            'order'              => 2,
            'duration_hours'     => 8,
            'is_primary'         => true,
            'grade_upper'        => 10,
            'grade_lower'        => null,
            'approval_indicator' => 'facilitator_dropdown',
            'criterion_upper_ar' => 'كاملة عند الحضور',
            'criterion_lower_ar' => 'كاملة عند الحضور',
            'config_json'        => null,
        ]);

        $this->createStep($journey->id, $phase2->id, $station2->id, [
            'title_ar'           => 'الخطط المهارية',
            'title_en'           => 'الخطط المهارية',
            'type'               => 'skill_plan',
            'order'              => 3,
            'duration_hours'     => 2,
            'grade_upper'        => 10,
            'grade_lower'        => 5,
            'approval_indicator' => 'facilitator_dropdown',
            'criterion_upper_ar' => 'مؤثر: الأعلى - خطة تركز على بناء تدخلات لنقاط القوة وتحسينات للنقاط الأقل',
            'criterion_lower_ar' => 'عادي: الأقل - إجابة محدودة-',
            'config_json'        => ['prompt_ar' => null, 'prompt_en' => null],
        ]);

        // ── Phase 2 / Station 3 — الأنعكاس والتأثير ──────────────────────────
        $this->createStep($journey->id, $phase2->id, $station3->id, [
            'title_ar'           => 'مجتمعات التطبيق المهاري-جماعي-',
            'title_en'           => 'مجتمعات التطبيق المهاري-جماعي-',
            'type'               => 'community_forum',
            'order'              => 1,
            'duration_hours'     => 6,
            'grade_upper'        => 10,
            'grade_lower'        => 8,
            'approval_indicator' => 'facilitator_dropdown',
            'criterion_upper_ar' => 'الأعلى - عضو فعال ومشارك-',
            'criterion_lower_ar' => 'الأقل - عضو غير فعال-',
            'config_json'        => ['fields' => ['description', 'uses_in_life', 'impact_on_society']],
        ]);

        $this->createStep($journey->id, $phase2->id, $station3->id, [
            'title_ar'           => 'خرائط المعرفة -جماعي-',
            'title_en'           => 'خرائط المعرفة -جماعي-',
            'type'               => 'knowledge_map',
            'order'              => 2,
            'duration_hours'     => 8,
            'grade_upper'        => 15,
            'grade_lower'        => 8,
            'approval_indicator' => 'facilitator_dropdown',
            'criterion_upper_ar' => 'الأعلى - شارك في أكثر من 6 مهارات-',
            'criterion_lower_ar' => 'الأقل - مشارك في 6 مهارات -',
            'config_json'        => [
                'fields' => [
                    'skill_name', 'concept_objective', 'associated_values',
                    'governing_principles', 'how_to_use', 'mature_behaviors', 'application_contexts',
                ],
            ],
        ]);

        $this->createStep($journey->id, $phase2->id, $station3->id, [
            'title_ar'           => 'البوصلة المهارية (فردي)',
            'title_en'           => 'البوصلة المهارية (فردي)',
            'type'               => 'compass',
            'order'              => 3,
            'duration_hours'     => 2,
            'grade_upper'        => 10,
            'grade_lower'        => 7,
            'approval_indicator' => 'facilitator_dropdown',
            'criterion_upper_ar' => 'الأعلى - بناء عدة تدخلات واقعية قابلة للتطبيق-',
            'criterion_lower_ar' => 'الأقل - إجابة محدودة-',
            'config_json'        => ['top_skills_count' => 3],
        ]);

        // ── Phase 2 / Station 4 — قمرة المعرفة بالمهارات ─────────────────────
        $this->createStep($journey->id, $phase2->id, $station4->id, [
            'title_ar'           => 'القياس المهاري البعدي',
            'title_en'           => 'القياس المهاري البعدي',
            'type'               => 'assessment_post',
            'order'              => 1,
            'duration_hours'     => 1,
            'is_primary'         => true,
            'grade_upper'        => 10,
            'grade_lower'        => null,
            'approval_indicator' => 'automated',
            'criterion_upper_ar' => 'كاملة عند الإتمام',
            'criterion_lower_ar' => 'كاملة عند الإتمام',
            'config_json'        => ['assessment_id' => 3, 'assessment_type' => 'post'],
        ]);

        // ── Phase 3 Steps (phase-level, no station) ──────────────────────────
        $this->createStep($journey->id, $phase3->id, null, [
            'title_ar'       => 'تفعيل التحفيز',
            'title_en'       => 'تفعيل التحفيز',
            'type'           => 'step',
            'order'          => 1,
            'duration_hours' => null,
        ]);

        $this->createStep($journey->id, $phase3->id, null, [
            'title_ar'       => 'أصدار جواز المعرفة بالمهارات',
            'title_en'       => 'أصدار جواز المعرفة بالمهارات',
            'type'           => 'step',
            'order'          => 2,
            'duration_hours' => null,
        ]);

        $this->createStep($journey->id, $phase3->id, null, [
            'title_ar'       => 'الأجتماعات الداخلية (4 خرائط مرشحة عن المجالات فى كل إدارة)',
            'title_en'       => 'الأجتماعات الداخلية (4 خرائط مرشحة عن المجالات فى كل إدارة)',
            'type'           => 'step',
            'order'          => 3,
            'duration_hours' => null,
        ]);

        // ── Phase 4 Steps (phase-level, no station) ──────────────────────────
        $this->createStep($journey->id, $phase4->id, null, [
            'title_ar'       => 'مستوي التقدم المهاري',
            'title_en'       => 'مستوي التقدم المهاري',
            'type'           => 'step',
            'order'          => 1,
            'duration_hours' => null,
        ]);

        $this->createStep($journey->id, $phase4->id, null, [
            'title_ar'       => 'التقرير النهائي',
            'title_en'       => 'التقرير النهائي',
            'type'           => 'step',
            'order'          => 2,
            'duration_hours' => null,
        ]);
    }

    /**
     * @param  array<string, mixed>  $data
     */
    private function createStep(int $journeyId, int $phaseId, ?int $stationId, array $data): Activity
    {
        return Activity::firstOrCreate(
            [
                'journey_id' => $journeyId,
                'phase_id'   => $phaseId,
                'station_id' => $stationId,
                'order'      => $data['order'],
            ],
            array_merge([
                'modality'           => null,
                'duration_hours'     => null,
                'duration_minutes'   => 0,
                'min_score'          => 8,
                'max_score'          => 10,
                'rubric_json'        => null,
                'is_primary'         => false,
                'grade_upper'        => null,
                'grade_lower'        => null,
                'config_json'        => null,
                'approval_indicator' => null,
                'criterion_upper_ar' => null,
                'criterion_lower_ar' => null,
                'is_active'          => true,
            ], $data, [
                'journey_id' => $journeyId,
                'phase_id'   => $phaseId,
                'station_id' => $stationId,
            ])
        );
    }
}
