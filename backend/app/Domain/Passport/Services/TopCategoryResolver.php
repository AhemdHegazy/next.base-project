<?php

namespace App\Domain\Passport\Services;

use App\Models\Activity;
use App\Models\AssessmentAttempt;
use App\Models\AttemptCategoryScore;
use App\Models\Category;
use App\Models\Journey;

/**
 * Shared between CheckPassportEligibility and the compass student endpoint.
 * Returns category scores from the most recent assessment (post first, then pre).
 */
class TopCategoryResolver
{
    /**
     * @return array{
     *   categories: array<int, array{category_id:int,name_ar:string,name_en:?string,description_ar:?string,score_percentage:float,earned_points:int,total_points:int,level:?array{name_ar:string,color:?string}}>,
     *   top_category_id: ?int,
     *   top_category: ?Category,
     *   recommended_path: ?string,
     * }
     */
    public function resolve(int $studentId): array
    {
        $journey = Journey::where('is_active', true)->first();

        $attempt = null;

        if ($journey) {
            // Prefer post-assessment; fall back to pre. Steps may be typed as
            // assessment_pre / assessment_post, or as assessment + assessment_type.
            foreach (['post', 'pre'] as $type) {
                $dedicatedType = $type === 'post' ? 'assessment_post' : 'assessment_pre';

                $step = Activity::where('journey_id', $journey->id)
                    ->where(function ($q) use ($type, $dedicatedType) {
                        $q->where('type', $dedicatedType)
                            ->orWhere(function ($q2) use ($type) {
                                $q2->where('type', 'assessment')
                                    ->whereJsonContains('config_json->assessment_type', $type);
                            });
                    })
                    ->first();

                if (! $step || empty($step->config_json['assessment_id'])) {
                    continue;
                }

                $attempt = AssessmentAttempt::where('student_id', $studentId)
                    ->where('assessment_id', $step->config_json['assessment_id'])
                    ->where('status', 'completed')
                    ->latest()
                    ->first();

                if ($attempt) {
                    break;
                }
            }
        }

        if (! $attempt) {
            // No assessment yet → return the skill domains with zero scores. These are
            // global now, so this no longer has to guess that assessment 1 owns them.
            $categoryList = Category::orderBy('order')
                ->get(['id', 'name_ar', 'name_en', 'description_ar']);

            return [
                'categories'       => $categoryList->map(fn ($c) => [
                    'category_id'      => $c->id,
                    'name_ar'          => $c->name_ar,
                    'name_en'          => $c->name_en,
                    'description_ar'   => $c->description_ar,
                    'score_percentage' => 0.0,
                    'earned_points'    => 0,
                    'total_points'     => 0,
                    'level'            => null,
                ])->all(),
                'top_category_id'  => null,
                'top_category'     => null,
                'recommended_path' => null,
            ];
        }

        $scores = AttemptCategoryScore::where('attempt_id', $attempt->id)
            ->with(['category:id,name_ar,name_en,description_ar', 'level:id,name_ar,color'])
            ->orderByDesc('earned_points')
            ->orderByDesc('score_percentage')
            ->get();

        $categories = $scores->map(fn ($cs) => [
            'category_id'      => $cs->category_id,
            'name_ar'          => $cs->category?->name_ar ?? '',
            'name_en'          => $cs->category?->name_en ?? null,
            'description_ar'   => $cs->category?->description_ar,
            'score_percentage' => (float) $cs->score_percentage,
            'earned_points'    => (int) $cs->earned_points,
            'total_points'     => (int) $cs->total_points,
            'level'            => $cs->level ? ['name_ar' => $cs->level->name_ar, 'color' => $cs->level->color] : null,
        ])->all();

        $topRow = $scores->first();

        return [
            'categories'       => $categories,
            'top_category_id'  => $topRow?->category_id,
            'top_category'     => $topRow?->category,
            'recommended_path' => null,
        ];
    }
}
