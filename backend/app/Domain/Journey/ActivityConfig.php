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
 * fully specified. The other branches provide safe defaults for the keys the
 * current code already reads; they are fleshed out per type as each component is
 * migrated to the unified ActivityRenderer contract.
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

            'attendance' => [
                // Facilitator marks attendance; the student submits nothing.
                'facilitator_options_ar' => self::stringList($json['facilitator_options_ar'] ?? ['حضر', 'لم يحضر']),
            ],

            'assessment', 'assessment_pre', 'assessment_post' => [
                'assessment_id'   => isset($json['assessment_id']) ? (int) $json['assessment_id'] : null,
                'assessment_type' => $json['assessment_type'] ?? ($type === 'assessment_post' ? 'post' : ($type === 'assessment_pre' ? 'pre' : null)),
            ],

            'reflection_space' => [
                'subtype'   => $json['subtype'] ?? 'space',
                'prompt_ar' => (string) ($json['prompt_ar'] ?? ''),
            ],

            'guided_reading' => [
                'prompt_ar' => (string) ($json['prompt_ar'] ?? ''),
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
