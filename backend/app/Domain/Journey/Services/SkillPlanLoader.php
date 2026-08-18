<?php

namespace App\Domain\Journey\Services;

use App\Models\Activity;
use App\Models\AssessmentAttempt;
use App\Models\AttemptCategoryScore;
use App\Models\AttemptSkillScore;
use App\Models\Category;
use App\Models\Plan;
use App\Models\Recommendation;
use App\Models\Skill;
use App\Models\StepSubmission;

class SkillPlanLoader
{
    /**
     * Resolve the seeding assessment for a skill_plan step.
     * 1. Prefer explicit activity.config_json['assessment_id'].
     * 2. Fall back to the latest assessment-type activity in the same journey that
     *    comes before this step (ordered by phase.order, station.order, activity.order).
     */
    public function resolveSeedingAssessment(Activity $step): ?Activity
    {
        if (! empty($step->config_json['assessment_id'])) {
            $candidate = Activity::where('journey_id', $step->journey_id)
                ->whereIn('type', ['assessment', 'assessment_pre', 'assessment_post'])
                ->where(function ($q) use ($step) {
                    $aid = (int) $step->config_json['assessment_id'];
                    $q->where('config_json->assessment_id', $aid)
                      ->orWhere('config_json->assessment_id', (string) $aid);
                })
                ->first();
            if ($candidate) {
                return $candidate;
            }
        }

        return Activity::where('journey_id', $step->journey_id)
            ->whereIn('type', ['assessment', 'assessment_pre', 'assessment_post'])
            ->where('is_active', true)
            ->whereHas('phase', fn ($q) => $q->whereNull('is_external')->orWhere('is_external', false))
            ->orderByRaw('(SELECT `order` FROM journey_phases WHERE journey_phases.id = activities.phase_id) ASC')
            ->orderByRaw('(SELECT `order` FROM journey_stations WHERE journey_stations.id = activities.station_id) ASC')
            ->orderBy('order')
            ->first();
    }

    public function load(int $studentId, Activity $step): array
    {
        $seedStep = $this->resolveSeedingAssessment($step);
        if (! $seedStep || empty($seedStep->config_json['assessment_id'])) {
            return $this->emptyPayload($step, null);
        }

        $assessmentId = (int) $seedStep->config_json['assessment_id'];

        $attempt = AssessmentAttempt::where('student_id', $studentId)
            ->where('assessment_id', $assessmentId)
            ->where('status', 'completed')
            ->latest('completed_at')
            ->first();

        $plan = Plan::firstOrCreate(
            ['activity_id' => $step->id, 'student_id' => $studentId],
            [
                'journey_id'            => $step->journey_id,
                'assessment_attempt_id' => $attempt?->id,
            ],
        );

        $submission = StepSubmission::firstOrCreate(
            ['step_id' => $step->id, 'student_id' => $studentId],
            ['status' => 'not_started'],
        );

        if ($plan->step_submission_id !== $submission->id) {
            $plan->step_submission_id = $submission->id;
            $plan->save();
        }

        if ($attempt && $plan->assessment_attempt_id !== $attempt->id) {
            $plan->assessment_attempt_id = $attempt->id;
            $plan->save();
        }

        $plan->load(['sections', 'works']);

        return [
            'plan'               => $this->planData($plan),
            'assessment_summary' => $attempt ? $this->assessmentSummary($attempt) : null,
            'plan_options'       => $this->planOptions($assessmentId),
            'submission_status'  => $submission->status,
        ];
    }

    public function planData(Plan $plan): array
    {
        return [
            'id'                    => $plan->id,
            'activity_id'           => $plan->activity_id,
            'student_id'            => $plan->student_id,
            'journey_id'            => $plan->journey_id,
            'assessment_attempt_id' => $plan->assessment_attempt_id,
            'step_submission_id'    => $plan->step_submission_id,
            'comment'               => $plan->comment,
            'sections'              => $plan->sections->map(fn ($s) => [
                'id'          => $s->id,
                'item_type'   => $s->item_type,
                'category_id' => $s->category_id,
                'description' => $s->description,
                'order'       => $s->order,
            ])->all(),
            'works' => $plan->works->map(fn ($w) => [
                'id'          => $w->id,
                'category_id' => $w->category_id,
                'skill_id'    => $w->skill_id,
                'goal'        => $w->goal,
                'activity'    => $w->activity,
                'period'      => $w->period,
                'support'     => $w->support,
                'indicator'   => $w->indicator,
                'order'       => $w->order,
            ])->all(),
            'updated_at' => $plan->updated_at?->toISOString(),
        ];
    }

    private function assessmentSummary(AssessmentAttempt $attempt): array
    {
        $level = $attempt->level;

        $categoryScores = AttemptCategoryScore::where('attempt_id', $attempt->id)
            ->with(['category:id,name_ar,name_en', 'level:id,name_ar,name_en,color'])
            ->orderBy('score_percentage')
            ->get()
            ->map(function ($cs) use ($attempt) {
                // Off the attempt: a shared domain no longer names an assessment.
                $recommendations = Recommendation::where('assessment_id', $attempt->assessment_id)
                    ->where(function ($q) use ($cs) {
                        $q->where('category_id', $cs->category_id)
                          ->where('level_id', $cs->level_id);
                    })
                    ->where('is_active', true)
                    ->orderBy('id')
                    ->get(['id', 'title_ar', 'body_ar', 'type', 'min_score', 'max_score'])
                    ->map(fn ($r) => [
                        'id'       => $r->id,
                        'title_ar' => $r->title_ar,
                        'body_ar'  => $r->body_ar,
                        'type'     => $r->type,
                    ])->all();

                return [
                    'category_id'      => $cs->category_id,
                    'name_ar'          => $cs->category?->name_ar,
                    'name_en'          => $cs->category?->name_en,
                    'earned_points'    => (int) $cs->earned_points,
                    'total_points'     => (int) $cs->total_points,
                    'score_percentage' => (float) $cs->score_percentage,
                    'level'            => $cs->level ? [
                        'id'       => $cs->level->id,
                        'name_ar'  => $cs->level->name_ar,
                        'name_en'  => $cs->level->name_en,
                        'color'    => $cs->level->color,
                    ] : null,
                    'recommendations'  => $recommendations,
                ];
            })->all();

        $skillScores = AttemptSkillScore::where('attempt_id', $attempt->id)
            ->with(['skill:id,name_ar,name_en,icon,color,category_id'])
            ->orderByDesc('score_percentage')
            ->get()
            ->map(fn ($ss) => [
                'skill_id'         => $ss->skill_id,
                'name_ar'          => $ss->skill?->name_ar,
                'name_en'          => $ss->skill?->name_en,
                'icon'             => $ss->skill?->icon,
                'color'            => $ss->skill?->color,
                'category_id'      => $ss->skill?->category_id,
                'earned_points'    => (int) $ss->earned_points,
                'total_points'     => (int) $ss->total_points,
                'score_percentage' => (float) $ss->score_percentage,
            ])->all();

        return [
            'attempt' => [
                'id'                  => $attempt->id,
                'assessment_id'       => $attempt->assessment_id,
                'status'              => $attempt->status,
                'total_score_percentage' => $attempt->total_score_percentage !== null
                    ? (float) $attempt->total_score_percentage
                    : null,
                'passed'              => $attempt->passed,
                'completed_at'        => $attempt->completed_at?->toISOString(),
                'level'               => $level ? [
                    'id'      => $level->id,
                    'name_ar' => $level->name_ar,
                    'name_en' => $level->name_en,
                    'color'   => $level->color,
                ] : null,
            ],
            'category_scores' => $categoryScores,
            'skill_scores'    => $skillScores,
        ];
    }

    private function planOptions(int $assessmentId): array
    {
        $categories = Category::forAssessment($assessmentId)
            ->orderBy('order')
            ->get(['id', 'name_ar', 'name_en'])
            ->map(fn ($c) => ['id' => $c->id, 'name_ar' => $c->name_ar, 'name_en' => $c->name_en])
            ->all();

        // category_id rides along so the plan UI can filter skills by the domain
        // the student picked, the same way career paths already do.
        $skills = Skill::orderBy('name_ar')
            ->get(['id', 'name_ar', 'name_en', 'icon', 'color', 'category_id'])
            ->map(fn ($s) => [
                'id'          => $s->id,
                'name_ar'     => $s->name_ar,
                'name_en'     => $s->name_en,
                'icon'        => $s->icon,
                'color'       => $s->color,
                'category_id' => $s->category_id,
            ])->all();

        return [
            'categories' => $categories,
            'skills'     => $skills,
        ];
    }

    private function emptyPayload(Activity $step, ?int $studentId): array
    {
        return [
            'plan'               => null,
            'assessment_summary' => null,
            'plan_options'       => ['categories' => [], 'skills' => []],
            'submission_status'  => 'not_started',
        ];
    }
}