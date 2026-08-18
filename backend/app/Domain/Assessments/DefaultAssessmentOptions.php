<?php

namespace App\Domain\Assessments;

/**
 * The standard five-point answer scale every assessment starts with.
 *
 * An assessment-level option is the fallback scale for any question that has no
 * options of its own (see Assessment::options()), so without these a freshly
 * created assessment cannot be taken at all. Seeding them on create saves the
 * admin from re-typing the same ten rows every time; they stay fully editable
 * under خيارات القياس on /admin/assessments.
 *
 * The same five labels are emitted twice:
 *   - positive (تصاعدي): the first label scores highest — "always" on a
 *     desirable behaviour is the best answer.
 *   - negative (تنازلي): weights inverted — "always" on an undesirable
 *     behaviour is the worst answer.
 *
 * This is the single source of truth, shared with AssessmentOptionsSeeder so the
 * seeded assessment and UI-created ones cannot drift apart.
 */
class DefaultAssessmentOptions
{
    /** Most-positive label first; `order` follows this array, weight is derived from it. */
    private const SCALE = [
        ['text_ar' => 'دائمًا',  'text_en' => 'Always'],
        ['text_ar' => 'غالبًا',  'text_en' => 'Often'],
        ['text_ar' => 'أحيانًا', 'text_en' => 'Sometimes'],
        ['text_ar' => 'نادرًا',  'text_en' => 'Rarely'],
        ['text_ar' => 'إطلاقًا', 'text_en' => 'Never'],
    ];

    /**
     * Insert-ready rows for one assessment: 10 in total, grouped positive then
     * negative so a plain insert already lands in the display order the options
     * dialog uses (type, then order).
     *
     * @return array<int, array<string, mixed>>
     */
    public static function rowsFor(int $assessmentId): array
    {
        $now   = now();
        $steps = count(self::SCALE);
        $rows  = [];

        foreach (['positive', 'negative'] as $type) {
            foreach (self::SCALE as $index => $label) {
                $rows[] = $label + [
                    'weight'        => $type === 'positive' ? $steps - $index : $index + 1,
                    'type'          => $type,
                    'order'         => $index + 1,
                    'assessment_id' => $assessmentId,
                    'category_id'   => null,
                    'question_id'   => null,
                    'created_at'    => $now,
                    'updated_at'    => $now,
                ];
            }
        }

        return $rows;
    }
}
