<?php

namespace App\Domain\Passport\Services;

use App\Models\Category;
use App\Models\PassportRecord;
use Illuminate\Support\Collection;

/**
 * Per-skill-domain passport & badge counters, shared by the admin, manager and
 * teacher journey overviews so all three break the same numbers down the same
 * way. Scope is decided by the caller (which student ids it passes in); this
 * service only counts. Two grouped queries, no N+1.
 */
class PassportStats
{
    /**
     * Passport + badge counts per category for the given students, plus totals.
     *
     * A passport with a null category_id matches no category row and is left out
     * of the per-domain breakdown (it still would not surface anywhere useful) —
     * the totals are summed from the same grouped rows so they stay consistent.
     *
     * @param  Collection<int, int>  $studentIds
     * @return array{totals: array{passports_total: int, badges_total: int}, categories: array<int, array{category_id: int, name_ar: string, color: string|null, passports_count: int, badges_count: int}>}
     */
    public function byCategory(Collection $studentIds): array
    {
        if ($studentIds->isEmpty()) {
            return ['totals' => ['passports_total' => 0, 'badges_total' => 0], 'categories' => []];
        }

        $rows = PassportRecord::whereIn('student_id', $studentIds)
            ->selectRaw('category_id, COUNT(*) as passports, SUM(has_badge) as badges')
            ->groupBy('category_id')
            ->get()
            ->keyBy('category_id');

        $categories = Category::orderBy('order')->get(['id', 'name_ar', 'color'])
            ->map(fn (Category $c) => [
                'category_id'     => $c->id,
                'name_ar'         => $c->name_ar,
                'color'           => $c->color,
                'passports_count' => (int) ($rows[$c->id]->passports ?? 0),
                'badges_count'    => (int) ($rows[$c->id]->badges ?? 0),
            ])
            ->filter(fn ($r) => $r['passports_count'] > 0)
            ->values()
            ->all();

        return [
            'totals' => [
                'passports_total' => (int) $rows->sum('passports'),
                'badges_total'    => (int) $rows->sum('badges'),
            ],
            'categories' => $categories,
        ];
    }
}
