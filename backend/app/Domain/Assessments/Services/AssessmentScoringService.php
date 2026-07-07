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
                'assessment.categories.questions',
                'assessment.levels',
            ]);

            AttemptCategoryScore::where('attempt_id', $attempt->id)->delete();
            AttemptSkillScore::where('attempt_id', $attempt->id)->delete();

            // 1. Per-category scores
        foreach ($attempt->assessment->categories as $category) {
            $categoryQuestions = $category->questions->where('is_active', true);
            $totalPoints  = $this->maxPointsForQuestions($categoryQuestions);
            $earnedPoints = $attempt->answers
                ->whereIn('question_id', $categoryQuestions->pluck('id'))
                ->sum('points_earned');
            $pct   = $this->percentage($earnedPoints, $totalPoints);
            $level = Level::forScore($pct);

            AttemptCategoryScore::create([
                'attempt_id'       => $attempt->id,
                'category_id'      => $category->id,
                'total_points'     => $totalPoints,
                'earned_points'    => $earnedPoints,
                'score_percentage' => $pct,
                'level_id'         => $level?->id,
            ]);
        }

        // 2. Per-skill scores
        $allQuestions = $attempt->assessment->categories->flatMap->questions->where('is_active', true);
        $bySkill      = $allQuestions->whereNotNull('skill_id')->groupBy('skill_id');

        foreach ($bySkill as $skillId => $skillQuestions) {
            $totalPoints  = $this->maxPointsForQuestions($skillQuestions);
            $earnedPoints = $attempt->answers
                ->whereIn('question_id', $skillQuestions->pluck('id'))
                ->sum('points_earned');
            $pct = $this->percentage($earnedPoints, $totalPoints);

            AttemptSkillScore::create([
                'attempt_id'       => $attempt->id,
                'skill_id'         => $skillId,
                'total_points'     => $totalPoints,
                'earned_points'    => $earnedPoints,
                'score_percentage' => $pct,
            ]);
        }

        // 3. Weighted overall score
        $totalWeight   = $attempt->assessment->categories->sum('weight');
        $weightedScore = 0;

        foreach ($attempt->assessment->categories as $cat) {
            $catScore = AttemptCategoryScore::where('attempt_id', $attempt->id)
                ->where('category_id', $cat->id)
                ->first();
            $weightedScore += ($catScore?->score_percentage ?? 0) * $cat->weight;
        }

        $overallPct   = $totalWeight > 0 ? (int) round($weightedScore / $totalWeight) : 0;
        $overallLevel = Level::forScore($overallPct);

        // 4. Mark attempt complete
        $attempt->update([
            'completed_at'           => now(),
            'status'                 => 'completed',
            'total_score_percentage' => $overallPct,
            'level_id'               => $overallLevel?->id,
            'passed'                 => $overallPct >= $attempt->assessment->pass_score,
        ]);

            return $attempt->fresh(['categoryScores.category', 'skillScores.skill', 'level']);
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
