<?php

namespace App\Domain\Journey;

/**
 * Normalises an activity's raw `config_json` into a stable, per-type shape with
 * sensible defaults, so the client can assume the shape is always correct and
 * never scatters defensive null-checks across step components.
 *
 * `config_json` is admin-authored and irregular in the database: some rows are
 * null, some hold `{"prompts": []}`, others `{"facilitator_options_ar": [...]}`.
 * This is the single place that reconciles those into one contract per type.
 *
 * NOTE (staged rollout): `knowledge_map` is the reference implementation and is
 * fully specified. Wave A (T11) added the six display-only types — attendance,
 * passport, badge, progress_report, nominations_view, final_report. The remaining
 * branches provide safe defaults for the keys the current code already reads; they
 * are fleshed out per type as each component is migrated to the unified
 * ActivityRenderer contract.
 */
class ActivityConfig
{
    /** The four fixed application contexts of the «خرائط المعرفة» worksheet. */
    public const KNOWLEDGE_MAP_CONTEXTS = ['اجتماعية', 'تعليمية', 'مهنية', 'ذاتية'];

    /**
     * @param  array<string, mixed>|null  $json  the raw activities.config_json
     * @return array<string, mixed>              a normalised, type-specific config
     */
    public static function normalize(string $type, ?array $json): array
    {
        $json ??= [];

        return match ($type) {
            'knowledge_map' => self::knowledgeMap($json),

            // Classic meeting / ambassador-council attendance — status only.
            'attendance' => [
                'facilitator_options_ar' => self::stringList($json['facilitator_options_ar'] ?? ['حضر', 'لم يحضر']),
                'shows_materials'        => false,
            ],

            // Workshop attendance — same teacher mark, plus every published
            // "حضور ورشة الرحلة" supporting resource is listed for the student.
            'attendance_workshop' => [
                'facilitator_options_ar' => self::stringList($json['facilitator_options_ar'] ?? ['حضر', 'لم يحضر']),
                'shows_materials'        => true,
            ],

            // The two award documents share one component, so the config carries the
            // discriminator explicitly: without it the component would have to read
            // `activity.type`, which the unified contract deliberately does not hand
            // to components. Issuance itself stays entirely server-side — nothing
            // here grants, computes or implies eligibility.
            'passport' => ['document_kind' => 'passport'],
            'badge' => ['document_kind' => 'badge'],

            // The three read-only reports own their endpoints and take no options.
            // They are normalised to a fixed empty shape rather than passed through,
            // so the client is guaranteed an object it can rely on. The raw
            // `config_json` still ships under the legacy `step` key.
            'progress_report', 'nominations_view', 'final_report' => [],

            'assessment', 'assessment_pre', 'assessment_post' => [
                'assessment_id'   => isset($json['assessment_id']) ? (int) $json['assessment_id'] : null,
                'assessment_type' => $json['assessment_type'] ?? ($type === 'assessment_post' ? 'post' : ($type === 'assessment_pre' ? 'pre' : null)),
            ],

            'reflection' => [
                'subtype'   => (string) ($json['subtype'] ?? 'reflection'),
                'prompt_ar' => (string) ($json['prompt_ar'] ?? ''),
                'prompt_en' => (string) ($json['prompt_en'] ?? ''),
            ],

            'reflection_ambassador' => [
                'subtype'   => (string) ($json['subtype'] ?? 'ambassador'),
                'prompt_ar' => (string) ($json['prompt_ar'] ?? ''),
                'prompt_en' => (string) ($json['prompt_en'] ?? ''),
            ],

            'reflection_space' => [
                'subtype'   => (string) ($json['subtype'] ?? 'space'),
                'prompt_ar' => (string) ($json['prompt_ar'] ?? ''),
                'prompt_en' => (string) ($json['prompt_en'] ?? ''),
            ],

            'guided_reading' => [
                'prompt_ar' => (string) ($json['prompt_ar'] ?? ''),
                'prompts'   => is_array($json['prompts'] ?? null) ? array_values($json['prompts']) : [],
            ],

            'community_forum' => [
                'fields' => self::stringList($json['fields'] ?? ['description', 'uses_in_life', 'impact_on_society']),
            ],

            'compass' => [
                'top_skills_count' => (int) ($json['top_skills_count'] ?? 3),
            ],

            'skill_plan' => [
                'prompt_ar' => (string) ($json['prompt_ar'] ?? ''),
            ],

            // Unknown/other types: pass the raw config through unchanged so no data
            // is lost, but guarantee an array (never null) to the client.
            default => $json,
        };
    }

    /**
     * @param  array<string, mixed>  $json
     * @return array<string, mixed>
     */
    private static function knowledgeMap(array $json): array
    {
        return [
            'intro_ar' => (string) ($json['intro_ar']
                ?? 'اختر مهارة وارسم خريطتها: مفهومها، قيمها المرتبطة، مبادئها الحاكمة، سلوكياتها الناضجة، وسياقات تطبيقها. يمكنك الحفظ كمسودة والعودة لاحقاً.'),
            // The allow-list the worksheet offers; kept in sync with the server-side
            // validation rule via the shared const above.
            'applied_contexts' => self::stringList($json['applied_contexts'] ?? self::KNOWLEDGE_MAP_CONTEXTS),
            // القيم المرتبطة is optional by design; an admin can make it required.
            'require_related_value' => (bool) ($json['require_related_value'] ?? false),
        ];
    }

    /**
     * @param  mixed  $value
     * @return array<int, string>
     */
    private static function stringList($value): array
    {
        if (! is_array($value)) {
            return [];
        }

        return array_values(array_map(static fn ($v) => (string) $v, $value));
    }
}
