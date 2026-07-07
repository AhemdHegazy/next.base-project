<?php

namespace App\Domain\Journey\Services;

use App\Models\Activity;
use App\Models\AssessmentAttempt;
use App\Models\AttemptCategoryScore;
use App\Models\Category;

class GuidedReadingCategoryLoader
{
    public function load(int $studentId, Activity $step): array
    {
        $preStep = $this->findPreAssessmentStep($step->journey_id);
        if (! $preStep || empty($preStep->config_json['assessment_id'])) {
            return [];
        }

        $assessmentId  = (int) $preStep->config_json['assessment_id'];
        $configPrompts = collect($step->config_json['prompts'] ?? [])->keyBy('category_id');
        $scoreMap      = collect($this->loadPreAssessmentCategoryScores($studentId, $preStep))
            ->keyBy(fn ($s) => $s['category']['id'] ?? 0);

        return Category::where('assessment_id', $assessmentId)
            ->orderBy('order')
            ->get()
            ->map(function ($cat) use ($configPrompts, $scoreMap) {
                $configured = $configPrompts->get($cat->id);
                $score      = $scoreMap->get($cat->id);

                return [
                    'category_id'      => $cat->id,
                    'name_ar'          => $cat->name_ar,
                    'name_en'          => $cat->name_en,
                    'prompt_ar'        => $configured['prompt_ar'] ?? null,
                    'score_percentage' => $score['score_percentage'] ?? null,
                ];
            })
            ->values()
            ->all();
    }

    /** @param  array<string, mixed>|null  $content */
    public function enrichContent(?array $content, int $studentId, Activity $step): ?array
    {
        if (! $content || empty($content['responses']) || ! is_array($content['responses'])) {
            return $content;
        }

        $names = collect($this->load($studentId, $step))->keyBy('category_id');

        $content['responses'] = collect($content['responses'])->map(function ($row) use ($names) {
            $row = (array) $row;
            $categoryId = (int) ($row['category_id'] ?? 0);

            if (empty($row['name_ar']) && $names->has($categoryId)) {
                $row['name_ar'] = $names[$categoryId]['name_ar'];
            }

            return $row;
        })->values()->all();

        return $content;
    }

    private function findPreAssessmentStep(int $journeyId): ?Activity
    {
        return Activity::where('journey_id', $journeyId)
            ->where(function ($q) {
                $q->where('type', 'assessment_pre')
                    ->orWhere(function ($q2) {
                        $q2->where('type', 'assessment')
                            ->whereJsonContains('config_json->assessment_type', 'pre');
                    });
            })
            ->first();
    }

    private function loadPreAssessmentCategoryScores(int $studentId, Activity $preStep): array
    {
        if (empty($preStep->config_json['assessment_id'])) {
            return [];
        }

        $attempt = AssessmentAttempt::where('student_id', $studentId)
            ->where('assessment_id', $preStep->config_json['assessment_id'])
            ->where('status', 'completed')
            ->latest()
            ->first();

        if (! $attempt) {
            return [];
        }

        return AttemptCategoryScore::where('attempt_id', $attempt->id)
            ->with(['category:id,name_ar'])
            ->orderByDesc('score_percentage')
            ->get()
            ->map(fn ($cs) => [
                'category'         => $cs->category ? [
                    'id'      => $cs->category->id,
                    'name_ar' => $cs->category->name_ar,
                ] : null,
                'score_percentage' => (float) $cs->score_percentage,
            ])
            ->values()
            ->all();
    }
}
