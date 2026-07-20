<?php

namespace App\Domain\Journey\Compass;

use App\Models\Category;

/**
 * Read-time upcaster for compass submissions saved under the pre-`f15afa9` schema.
 *
 * The old shape (`skills_v1`) was:
 *
 *     {
 *       "skills": [{ "skill_id": 3, "skill_name_ar": "…",
 *                    "current_level_label": "…", "action_plan": "…" }],
 *       "chosen_category_id": 2,
 *       "top_category_id": 2
 *     }
 *
 * The current shape carries four separate Part-A collections plus a chosen
 * path/role. Rendering a `skills_v1` row through the current view produced «—»
 * for every field, so approved and graded student work displayed as blank.
 *
 * This class is deliberately a READ-TIME adapter:
 *   - it never writes, and callers must never persist its output;
 *   - the stored `content_json` is left byte-for-byte untouched;
 *   - it is reversible — deleting this class restores the previous behaviour.
 *
 * A data migration was rejected: the two shapes are not losslessly equivalent
 * (three Part-A collections have no `skills_v1` counterpart), so a migration
 * would have to invent answers the student never gave. An adapter can instead
 * mark them absent and let the UI say so.
 *
 * @see docs/moather-mahary/P0-CORRECTNESS-REPORT.md
 */
class LegacyCompassAdapter
{
    /** Identifier stamped onto adapted content so the UI can label it. */
    public const LEGACY_SCHEMA = 'skills_v1';

    /**
     * Keys that only ever exist in the current shape. The presence of any one
     * of them proves the row was written by the current code path.
     */
    private const MODERN_KEYS = [
        'top_performing_categories',
        'skills_drawn_to',
        'skills_actually_applied',
        'skills_with_impact',
        'chosen_path',
        'chosen_role',
    ];

    /**
     * Upcast a stored compass `content_json` to the current read model.
     *
     * Returns the input untouched when it is null or already current, so this
     * is safe to call unconditionally on any compass submission.
     *
     * @param  array<string, mixed>|null  $content
     * @return array<string, mixed>|null
     */
    public static function upcast(?array $content): ?array
    {
        if ($content === null || ! self::isLegacy($content)) {
            return $content;
        }

        $chosenId = self::intOrNull($content['chosen_category_id'] ?? null);
        $topId = self::intOrNull($content['top_category_id'] ?? null) ?? $chosenId;

        // Resolve names from the categories table. A lookup is not an invention;
        // if the row was deleted we leave the field empty rather than guess.
        $names = self::categoryNames(array_filter([$chosenId, $topId]));

        $topCategoryName = $topId !== null ? ($names[$topId] ?? null) : null;

        // `array_merge` order matters: the original values are the base, so every
        // legacy key survives verbatim — including `skills` and any key this
        // adapter does not know about.
        return array_merge($content, [
            '_type' => 'compass',
            '_legacy' => true,
            '_legacy_schema' => self::LEGACY_SCHEMA,

            // `skills_v1` recorded skills the student selected to plan against,
            // each with a forward-looking `action_plan`. That is an intent to
            // develop, which maps honestly onto "المهارات التي تميل لها".
            'skills_drawn_to' => self::skillsToItems($content['skills'] ?? []),

            // Deliberately empty. `action_plan` was a statement of future intent,
            // never evidence that a skill had been applied or had impact, and the
            // old form had no field for either. Inventing them would fabricate
            // student answers. The UI labels these «غير مسجّل في النموذج السابق».
            'skills_actually_applied' => [],
            'skills_with_impact' => [],

            // `skills_v1` stored a single category id under both keys. It is the
            // student's chosen domain rather than a measured ranking, so this is
            // an approximation — surfaced to the reader by the `_legacy` notice.
            'top_performing_categories' => $topId !== null && $topCategoryName !== null
                ? [['id' => $topId, 'name' => $topCategoryName]]
                : [],

            'chosen_category_id' => $chosenId,
            'chosen_category_name' => $chosenId !== null ? ($names[$chosenId] ?? null) : null,

            // The old form never collected a future path or role.
            'chosen_path' => null,
            'chosen_role' => null,

            'top_category_id' => $topId,
        ]);
    }

    /**
     * A row is legacy when it carries `skills` and none of the current keys.
     *
     * `chosen_category_id` and `top_category_id` are NOT usable as markers —
     * they exist in both shapes.
     *
     * @param  array<string, mixed>  $content
     */
    public static function isLegacy(array $content): bool
    {
        if (! array_key_exists('skills', $content)) {
            return false;
        }

        foreach (self::MODERN_KEYS as $key) {
            if (array_key_exists($key, $content)) {
                return false;
            }
        }

        return true;
    }

    /**
     * Apply the adapter only when the submission belongs to a compass step.
     * Other activity types legitimately use a `skills` key of their own.
     *
     * @param  array<string, mixed>|null  $content
     * @return array<string, mixed>|null
     */
    public static function upcastFor(?string $stepType, ?array $content): ?array
    {
        return $stepType === 'compass' ? self::upcast($content) : $content;
    }

    /**
     * @param  mixed  $skills
     * @return list<array{id: int, name: string|null}>
     */
    private static function skillsToItems($skills): array
    {
        if (! is_array($skills)) {
            return [];
        }

        $items = [];

        foreach ($skills as $row) {
            if (! is_array($row)) {
                continue;
            }

            $id = self::intOrNull($row['skill_id'] ?? null);

            if ($id === null) {
                continue;
            }

            $name = $row['skill_name_ar'] ?? null;

            $items[] = [
                'id' => $id,
                'name' => is_string($name) && $name !== '' ? $name : null,
            ];
        }

        return $items;
    }

    /**
     * @param  list<int>  $ids
     * @return array<int, string>
     */
    private static function categoryNames(array $ids): array
    {
        if ($ids === []) {
            return [];
        }

        return Category::whereIn('id', array_unique($ids))
            ->pluck('name_ar', 'id')
            ->all();
    }

    private static function intOrNull(mixed $value): ?int
    {
        return is_numeric($value) ? (int) $value : null;
    }
}
