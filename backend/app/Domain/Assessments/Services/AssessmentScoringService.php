<?php

namespace App\Domain\Assessments\Services;

use App\Models\AssessmentAttempt;
use App\Models\AttemptCategoryScore;
use App\Models\AttemptSkillScore;
use App\Models\Level;
use Illuminate\Support\Facades\DB;

class AssessmentScoringService
{
    /** Max points per Likert item (weights 1–5 in SaveAnswer). */
    private const LIKERT_MAX_POINTS = 5;

    public function score(AssessmentAttempt $attempt): AssessmentAttempt
    {
        return DB::transaction(function () use ($attempt) {
            $attempt->load([
                'answers.question.options',
                'answers.question.skill',
                // Domains are shared, so their questions MUST be constrained to this
                // attempt's assessment — otherwise every other assessment's questions
                // inflate total_points and every score below is wrong.
                'assessment.categories.allQuestions' => fn ($q) => $q
                    ->where('assessment_id', $attempt->assessment_id)
                    ->where('is_active', true),
                'assessment.levels',
            ]);

            AttemptCategoryScore::where('attempt_id', $attempt->id)->delete();
            AttemptSkillScore::where('attempt_id', $attempt->id)->delete();

            // 1. Per-category scores
        $scoredCategories = collect();
        // Raw points across the domains that scored — the axis the assessment
        // bands are defined on (40–200 for a 40-item Likert).
        $overallEarnedPoints = 0;

        foreach ($attempt->assessment->categories as $category) {
            $categoryQuestions = $category->allQuestions;

            // A domain can be linked to an assessment that asks nothing in it.
            // Scoring it would write a 0% row and drag the weighted overall down.
            if ($categoryQuestions->isEmpty()) {
                continue;
            }

            $totalPoints  = $this->maxPointsForQuestions($categoryQuestions);
            $earnedPoints = $attempt->answers
                ->whereIn('question_id', $categoryQuestions->pluck('id'))
                ->sum('points_earned');
            $pct   = $this->percentage($earnedPoints, $totalPoints);
            // Bands are raw points, not percent — see DefaultLevelBands.
            $level = Level::forCategory($category->id, $earnedPoints);

            AttemptCategoryScore::create([
                'attempt_id'       => $attempt->id,
                'category_id'      => $category->id,
                'total_points'     => $totalPoints,
                'earned_points'    => $earnedPoints,
                'score_percentage' => $pct,
                'level_id'         => $level?->id,
            ]);

            $scoredCategories->push($category);
            $overallEarnedPoints += $earnedPoints;
        }

        // 2. Per-skill scores
        $allQuestions = $attempt->assessment->categories->flatMap->allQuestions;
        $bySkill      = $allQuestions->whereNotNull('skill_id')->groupBy('skill_id');

        foreach ($bySkill as $skillId => $skillQuestions) {
            $totalPoints  = $this->maxPointsForQuestions($skillQuestions);
            $earnedPoints = $attempt->answers
                ->whereIn('question_id', $skillQuestions->pluck('id'))
                ->sum('points_earned');
            $pct        = $this->percentage($earnedPoints, $totalPoints);
            $skillLevel = Level::forSkill((int) $skillId, $earnedPoints);

            AttemptSkillScore::create([
                'attempt_id'       => $attempt->id,
                'skill_id'         => $skillId,
                'total_points'     => $totalPoints,
                'earned_points'    => $earnedPoints,
                'score_percentage' => $pct,
                'level_id'         => $skillLevel?->id,
            ]);
        }

        // 3. Weighted overall score — over the domains that actually scored, so a
        //    linked-but-empty domain neither contributes weight nor dilutes the result.
        $totalWeight   = $scoredCategories->sum('weight');
        $weightedScore = 0;

        foreach ($scoredCategories as $cat) {
            $catScore = AttemptCategoryScore::where('attempt_id', $attempt->id)
                ->where('category_id', $cat->id)
                ->first();
            $weightedScore += ($catScore?->score_percentage ?? 0) * $cat->weight;
        }

        $overallPct   = $totalWeight > 0 ? (int) round($weightedScore / $totalWeight) : 0;
        $overallLevel = Level::forAssessment($attempt->assessment_id, $overallEarnedPoints);

        // 4. Mark attempt complete
        $attempt->update([
            'completed_at'           => now(),
            'status'                 => 'completed',
            'total_score_percentage' => $overallPct,
            'level_id'               => $overallLevel?->id,
            'passed'                 => $overallPct >= $attempt->assessment->pass_score,
        ]);

            return $attempt->fresh([
                'categoryScores.category', 'categoryScores.level',
                'skillScores.skill', 'skillScores.level', 'level',
            ]);
        });
    }

    private function maxPointsForQuestions($questions): int
    {
        return $questions->count() * self::LIKERT_MAX_POINTS;
    }

    /** @return int 0–100 */
    private function percentage(int $earned, int $total): int
    {
        if ($total <= 0) {
            return 0;
        }

        return (int) min(100, max(0, round($earned / $total * 100)));
    }
}
