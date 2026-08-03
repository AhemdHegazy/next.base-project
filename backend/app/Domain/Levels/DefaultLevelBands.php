<?php

namespace App\Domain\Levels;

use App\Models\Level;
use InvalidArgumentException;

/**
 * The three level bands from the مهارات المستقبل scoring key.
 *
 * min_score/max_score are RAW POINTS, not percentages: a 40-item Likert
 * assessment scores 40–200 (40 items × weights 1–5) and each 10-item domain
 * scores 10–50. AssessmentScoringService resolves levels from earned points to
 * match, and Level::resolve() reads the same two columns the same way.
 *
 * Skills are absent on purpose — a skill's ceiling depends on how many
 * questions carry it, so there is no fixed range to generate. Skill bands stay
 * manual on /admin/levels.
 *
 * Shared by GenerateDefaultLevels and AssessmentLevelsSeeder so a generated set
 * and a freshly seeded one cannot drift apart. Mirrors DefaultAssessmentOptions,
 * which plays the same role for the answer scale.
 */
final class DefaultLevelBands
{
    /** Lowest band first; `order` follows this array. */
    private const BANDS = [
        ['name_ar' => 'منخفض', 'name_en' => 'Low',    'color' => '#cc1e1e'],
        ['name_ar' => 'متوسط', 'name_en' => 'Medium', 'color' => '#00c0f0'],
        ['name_ar' => 'مرتفع', 'name_en' => 'High',   'color' => '#299900'],
    ];

    /** type => [[min, max], ...], index-aligned with BANDS. */
    private const RANGES = [
        'assessment' => [[40, 93], [94, 147], [148, 200]],
        'category'   => [[10, 23], [24, 37], [38, 50]],
    ];

    /** The level types this class can generate for — skill is excluded. */
    public static function types(): array
    {
        return array_keys(self::RANGES);
    }

    /**
     * Insert-ready rows for one scope, in ascending band order.
     *
     * @return array<int, array<string, mixed>>
     */
    public static function rowsFor(string $type, int $ownerId): array
    {
        if (! isset(self::RANGES[$type])) {
            throw new InvalidArgumentException("No default level bands are defined for type [{$type}].");
        }

        $now         = now();
        $ownerColumn = Level::OWNER_COLUMNS[$type];
        $rows        = [];

        foreach (self::BANDS as $index => $band) {
            [$min, $max] = self::RANGES[$type][$index];

            // The owner column is assigned after the three nulls so the one
            // matching $type overwrites its own null; the other two stay null.
            $rows[] = $band + [
                'description_ar' => null,
                'description_en' => null,
                'min_score'      => $min,
                'max_score'      => $max,
                'order'          => $index + 1,
                'type'           => $type,
                'assessment_id'  => null,
                'category_id'    => null,
                'skill_id'       => null,
                $ownerColumn     => $ownerId,
                'created_at'     => $now,
                'updated_at'     => $now,
            ];
        }

        return $rows;
    }
}
