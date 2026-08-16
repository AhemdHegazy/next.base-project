<?php

namespace App\Http\Controllers\Api\Student;

use App\Domain\Journey\Actions\SyncAssessmentStepSubmission;
use App\Domain\Journey\Compass\LegacyCompassAdapter;
use App\Domain\Journey\Services\GuidedReadingCategoryLoader;
use App\Domain\Journey\Services\SkillPlanLoader;
use App\Domain\Journey\Services\StepLockResolver;
use App\Domain\Notifications\NotificationMessages;
use App\Domain\Passport\Services\TopCategoryResolver;
use App\Http\Controllers\Controller;
use App\Http\Requests\Journey\StepContentRequest;
use App\Http\Resources\ActivityResource;
use App\Http\Traits\ApiResponse;
use App\Models\Activity;
use App\Models\AssessmentAttempt;
use App\Models\AttemptCategoryScore;
use App\Models\AttemptSkillScore;
use App\Models\CareerPath;
use App\Models\Category;
use App\Models\Plan;
use App\Models\RelatedValueSkill;
use App\Models\Skill;
use App\Models\StepSubmission;
use App\Models\TeacherStudent;
use App\Models\User;
use App\Notifications\GenericNotification;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;

class StepController extends Controller
{
    use ApiResponse;

    /**
     * The journey stays locked until a facilitator (ميسّر) is assigned. Guards the
     * step endpoints so a student can't reach a step by direct URL before assignment.
     */
    private function ensureHasTeacher(): void
    {
        abort_unless(
            TeacherStudent::where('student_id', auth()->id())->exists(),
            403,
            'لم يتم تعيين ميسّر لك بعد.'
        );
    }

    public function show(int $stepId): JsonResponse
    {
        $this->ensureHasTeacher();

        $student = auth()->user();
        $step = Activity::findOrFail($stepId);

        $submission = StepSubmission::firstOrCreate(
            ['step_id' => $step->id, 'student_id' => $student->id],
            ['status' => 'not_started']
        );

        if ($this->isAssessmentStep($step)) {
            $synced = app(SyncAssessmentStepSubmission::class)->syncForStep($step, $student->id);
            if ($synced) {
                $submission = $synced;
            }
        }

        $extra = [];

        // For compass: load top skills from the student's pre-assessment attempt
        if ($step->type === 'compass') {
            $extra['top_skills'] = $this->loadTopSkills($student->id, $step);
            $resolved = app(TopCategoryResolver::class)->resolve($student->id);
            $extra['compass'] = [
                'categories'      => $resolved['categories'],
                'top_category_id' => $resolved['top_category_id'],
            ];
            // Part A picks from the skill list; Part B's path/role dropdowns are
            // career_paths filtered client-side by the chosen domain.
            $extra['skills'] = Skill::orderBy('name_ar')->get(['id', 'name_ar', 'category_id']);
            $extra['career_paths'] = CareerPath::orderBy('category_id')->orderBy('order')
                ->get(['id', 'name', 'type', 'category_id']);
        }

        // For assessment steps: load linked assessment + any in-progress attempt
        if ($this->isAssessmentStep($step) && ! empty($step->config_json['assessment_id'])) {
            $assessmentId = (int) $step->config_json['assessment_id'];
            $attempt = AssessmentAttempt::where('student_id', $student->id)
                ->where('assessment_id', $assessmentId)
                ->latest()
                ->first();
            $extra['assessment_id'] = $assessmentId;
            $extra['current_attempt'] = $attempt ? [
                'id'     => $attempt->id,
                'status' => $attempt->status,
            ] : null;
        }

        // For reflection space: pre-assessment domain scores
        if ($this->isReflectionSpaceStep($step)) {
            $extra['pre_category_scores'] = $this->loadPreAssessmentCategoryScores($student->id, $step);
            $extra['pre_skill_scores'] = $this->loadPreAssessmentSkillScores($student->id, $step);
        }

        if ($step->type === 'guided_reading') {
            $extra['reading_categories'] = app(GuidedReadingCategoryLoader::class)->load($student->id, $step);
        }

        // The four skill domains (المهارات الذهنية/الرقمية/الشخصية/الاجتماعية) the
        // worksheet asks the student to analyse. Categories are global.
        if ($step->type === 'community_forum') {
            $extra['categories'] = Category::orderBy('order')->get(['id', 'name_ar', 'name_en']);
        }

        if ($step->type === 'knowledge_map') {
            $extra['skills'] = Skill::orderBy('name_ar')->get(['id', 'name_ar', 'category_id']);

            // القيم المرتبطة — the related_value_skills table. Each row is either
            // tied to a specific skill (skill_id) or general (skill_id null). The
            // worksheet filters by the chosen skill and shows the two apart, so
            // skill_id rides along with every option. Optional field.
            $extra['related_values'] = RelatedValueSkill::with('category:id,name_ar')
                ->orderByRaw('skill_id IS NULL')   // skill-specific first, general last
                ->orderBy('order')
                ->get(['id', 'title', 'type', 'icon', 'category_id', 'skill_id'])
                ->map(fn (RelatedValueSkill $rv) => [
                    'id'            => $rv->id,
                    'name'          => $rv->title,
                    'type'          => $rv->type,
                    'icon'          => $rv->icon,
                    'skill_id'      => $rv->skill_id,
                    'category_id'   => $rv->category_id,
                    'category_name' => $rv->category?->name_ar,
                ]);
        }

        if ($step->type === 'skill_plan') {
            $planPayload = app(SkillPlanLoader::class)->load($student->id, $step);
            $extra['plan']               = $planPayload['plan'];
            $extra['assessment_summary'] = $planPayload['assessment_summary'];
            $extra['plan_options']       = $planPayload['plan_options'];
            $submission                  = $submission->fresh();
        }

        // The unified activity contract (config normalised + server-computed lock)
        // that the ActivityRenderer consumes. Returned alongside the legacy `step`
        // and `$extra` keys so components not yet migrated keep working unchanged.
        $locked = app(StepLockResolver::class)->isLocked($step, $student->id);
        $configExtra = match (true) {
            $step->type === 'compass' => [
                'compass' => $extra['compass'] ?? null,
                'skills' => $extra['skills'] ?? [],
                'career_paths' => $extra['career_paths'] ?? [],
            ],
            $step->type === 'knowledge_map' => [
                'skills' => $extra['skills'] ?? [],
                'related_values' => $extra['related_values'] ?? [],
            ],
            $this->isReflectionSpaceStep($step) => [
                'pre_category_scores' => $extra['pre_category_scores'] ?? [],
                'pre_skill_scores' => $extra['pre_skill_scores'] ?? [],
            ],
            $step->type === 'guided_reading' => [
                'prompts' => $extra['reading_categories'] ?? [],
            ],
            $step->type === 'community_forum' => [
                'categories' => $extra['categories'] ?? [],
            ],
            default => [],
        };

        return $this->successResponse(array_merge([
            'step'       => $this->stepData($step),
            'submission' => $this->submissionData($submission),
            'activity'   => ActivityResource::for($step, $locked, $configExtra)->resolve(),
        ], $extra));
    }

    public function submission(int $stepId): JsonResponse
    {
        $student = auth()->user();
        $step = Activity::findOrFail($stepId);

        $submission = StepSubmission::where('step_id', $step->id)
            ->where('student_id', $student->id)
            ->first();

        return $this->successResponse($submission ? $this->submissionData($submission) : null);
    }

    public function submit(StepContentRequest $request, int $stepId): JsonResponse
    {
        $this->ensureHasTeacher();

        $student = auth()->user();
        $step = Activity::findOrFail($stepId);

        // Block submitting approved or attendance steps
        if (in_array($step->type, ['attendance', 'attendance_workshop', 'passport', 'badge', 'progress_report', 'nominations_view', 'final_report'])) {
            return $this->errorResponse('لا يمكن التقديم لهذا النوع من الأنشطة', null, null, 422);
        }

        $contentJson = $this->validateContent($request, $step);

        $submission = StepSubmission::firstOrCreate(
            ['step_id' => $step->id, 'student_id' => $student->id],
            ['status' => 'not_started']
        );

        if ($submission->status === 'approved') {
            return $this->errorResponse('تم اعتماد هذا النشاط بالفعل', null, null, 422);
        }

        $submission->update([
            'content_json' => $contentJson,
            'status'       => 'submitted',
        ]);

        // Notify the assigned teacher on a genuine transition to `submitted` — a
        // re-submit of an already-submitted step is not a change and stays quiet.
        if ($submission->wasChanged('status') && $submission->status === 'submitted') {
            $this->notifyTeacherOfSubmission($student, $step);
        }

        return $this->successResponse($this->submissionData($submission->fresh()));
    }

    /**
     * Tell the student's facilitator a step is waiting in their approval queue.
     * Best-effort: a notification failure must never fail the submit itself.
     */
    private function notifyTeacherOfSubmission(User $student, Activity $step): void
    {
        try {
            // `teacher_student.student_id` is unique, so a student has at most one
            // facilitator; students with none are simply skipped.
            $teacherId = TeacherStudent::where('student_id', $student->id)->value('teacher_id');
            if (! $teacherId) {
                return;
            }

            User::find($teacherId)?->notify(new GenericNotification(
                ...NotificationMessages::activityAwaitingApproval($student->name, $step->title_ar),
                type: 'activity',
                link: '/teacher/journey/queue',
            ));
        } catch (\Throwable $e) {
            Log::warning('Submit notification failed', ['step' => $step->id, 'e' => $e->getMessage()]);
        }
    }

    public function save(StepContentRequest $request, int $stepId): JsonResponse
    {
        $this->ensureHasTeacher();

        $student = auth()->user();
        $step = Activity::findOrFail($stepId);

        if (in_array($step->type, ['attendance', 'attendance_workshop', 'passport', 'badge', 'progress_report', 'nominations_view', 'final_report'])) {
            return $this->errorResponse('لا يمكن الحفظ لهذا النوع من الأنشطة', null, null, 422);
        }

        $submission = StepSubmission::firstOrCreate(
            ['step_id' => $step->id, 'student_id' => $student->id],
            ['status' => 'not_started']
        );

        if ($submission->status === 'approved') {
            return $this->errorResponse('تم اعتماد هذا النشاط بالفعل', null, null, 422);
        }

        if ($submission->status === 'submitted') {
            return $this->errorResponse('تم إرسال هذا النشاط للمراجعة — لا يمكن تعديل المسودة', null, null, 422);
        }

        $contentJson = $this->validateDraftContent($request, $step);

        $submission->update([
            'content_json' => $contentJson,
            'status'       => 'in_progress',
        ]);

        return $this->successResponse($this->submissionData($submission->fresh()), 'تم حفظ المسودة');
    }

    private function validateDraftContent(Request $request, Activity $step): ?array
    {
        return match ($step->type) {
            'reflection', 'reflection_space', 'reflection_ambassador' => $this->normalizeReflection($request, $step),
            'guided_reading' => $this->validateGuidedReadingDraft($request),
            'community_forum' => $this->validateCommunityForumDraft($request),
            // knowledge_map is validated by StepContentRequest; here we only normalise.
            'knowledge_map' => $this->normalizeKnowledgeMap($request),
            'skill_plan' => ['_type' => 'skill_plan'],
            'compass' => $this->validateCompassDraft($request),
            'assessment' => $request->validate(['attempt_id' => 'nullable|integer']),
            default => null,
        };
    }

    private function validateGuidedReadingDraft(Request $request): array
    {
        $request->validate([
            'responses'                  => 'nullable|array',
            'responses.*.category_id'    => 'required_with:responses|integer',
            'responses.*.reflection'     => 'nullable|string|max:50000',
            'responses.*.questions'      => 'nullable|string|max:50000',
            'responses.*.text'           => 'nullable|string|max:50000',
        ]);

        return ['responses' => $this->normalizeGuidedReadingResponses($request->input('responses', []))];
    }

    private function validateCompassDraft(Request $request): array
    {
        $request->validate([
            'top_performing_categories'   => 'nullable|array',
            'top_performing_categories.*' => 'integer|exists:categories,id',
            'skills_drawn_to'             => 'nullable|array',
            'skills_drawn_to.*'           => 'integer|exists:skills,id',
            'skills_actually_applied'     => 'nullable|array',
            'skills_actually_applied.*'   => 'integer|exists:skills,id',
            'skills_with_impact'          => 'nullable|array',
            'skills_with_impact.*'        => 'integer|exists:skills,id',
            'chosen_category_id'          => 'nullable|integer|exists:categories,id',
            'chosen_path_id'              => 'nullable|integer|exists:career_paths,id',
            'chosen_role_id'              => 'nullable|integer|exists:career_paths,id',
        ]);

        return $this->normalizeCompass($request);
    }

    /**
     * Resolves every label from the DB rather than trusting the client's, so a
     * renamed domain/skill/path can't leave a stale label in a stored sheet.
     *
     * `top_category_id` is written = `chosen_category_id` for backward compatibility
     * with readers of the old schema.
     */
    private function normalizeCompass(Request $request): array
    {
        $catNames = Category::pluck('name_ar', 'id');
        $skillNames = Skill::pluck('name_ar', 'id');
        $pathNames = CareerPath::pluck('name', 'id');

        $mapCats = fn ($ids) => collect($ids ?? [])
            ->map(fn ($i) => ['id' => (int) $i, 'name' => $catNames[(int) $i] ?? null])->values()->all();
        $mapSkills = fn ($ids) => collect($ids ?? [])
            ->map(fn ($i) => ['id' => (int) $i, 'name' => $skillNames[(int) $i] ?? null])->values()->all();

        $catId = $request->input('chosen_category_id') ? (int) $request->input('chosen_category_id') : null;
        $pathId = $request->input('chosen_path_id') ? (int) $request->input('chosen_path_id') : null;
        $roleId = $request->input('chosen_role_id') ? (int) $request->input('chosen_role_id') : null;

        return [
            '_type'                     => 'compass',
            'top_performing_categories' => $mapCats($request->input('top_performing_categories')),
            'skills_drawn_to'           => $mapSkills($request->input('skills_drawn_to')),
            'skills_actually_applied'   => $mapSkills($request->input('skills_actually_applied')),
            'skills_with_impact'        => $mapSkills($request->input('skills_with_impact')),
            'chosen_category_id'        => $catId,
            'chosen_category_name'      => $catId ? ($catNames[$catId] ?? null) : null,
            'chosen_path'               => $pathId ? ['id' => $pathId, 'name' => $pathNames[$pathId] ?? null] : null,
            'chosen_role'               => $roleId ? ['id' => $roleId, 'name' => $pathNames[$roleId] ?? null] : null,
            'top_category_id'           => $catId,
        ];
    }

    private function validateContent(Request $request, Activity $step): ?array
    {
        return match ($step->type) {
            'reflection', 'reflection_space', 'reflection_ambassador' => $this->normalizeReflection($request, $step),
            'guided_reading' => $this->validateGuidedReading($request),
            'community_forum' => $this->validateCommunityForum($request),
            // knowledge_map is validated by StepContentRequest; here we only normalise.
            'knowledge_map' => $this->normalizeKnowledgeMap($request),
            'skill_plan'  => $this->validateSkillPlanSubmit($request, $step),
            'compass'     => $this->validateCompass($request),
            'assessment'  => $request->validate(['attempt_id' => 'required|integer']),
            default       => null,
        };
    }

    private function normalizeReflection(Request $request, Activity $step): array
    {
        return $request->only('text') + ['_type' => $step->type];
    }

    private function validateGuidedReading(Request $request): array
    {
        $request->validate([
            'responses'                  => 'required|array|min:1',
            'responses.*.category_id'    => 'required|integer',
            'responses.*.reflection'     => 'required|string|min:5',
            'responses.*.questions'      => 'required|string|min:5',
        ]);

        return ['responses' => $this->normalizeGuidedReadingResponses($request->responses)];
    }

    /** @param  array<int, array<string, mixed>>  $responses */
    private function normalizeGuidedReadingResponses(array $responses): array
    {
        $categoryIds = collect($responses)->pluck('category_id')->map(fn ($id) => (int) $id)->unique()->filter();
        $names = Category::whereIn('id', $categoryIds)->pluck('name_ar', 'id');

        return collect($responses)->map(function ($row) use ($names) {
            $categoryId = (int) $row['category_id'];
            $reflection = trim((string) ($row['reflection'] ?? $row['text'] ?? ''));

            return [
                'category_id' => $categoryId,
                'name_ar'     => $names[$categoryId] ?? ($row['name_ar'] ?? null),
                'reflection'  => $reflection,
                'questions'   => trim((string) ($row['questions'] ?? '')),
            ];
        })->values()->all();
    }

    private function validateCommunityForum(Request $request): array
    {
        $request->validate([
            'community_expectations'                        => 'required|string|min:3|max:50000',
            'categories'                                    => 'required|array|min:1',
            'categories.*.category_id'                      => 'required|integer|exists:categories,id',
            'categories.*.description'                      => 'required|string|min:3|max:50000',
            'categories.*.uses_in_practical_and_daily_life' => 'required|string|min:3|max:50000',
            'categories.*.impact_on_individual_society'     => 'required|string|min:3|max:50000',
        ]);

        return $this->normalizeCommunityForum($request);
    }

    private function validateCommunityForumDraft(Request $request): array
    {
        $request->validate([
            'community_expectations'                        => 'nullable|string|max:50000',
            'categories'                                    => 'nullable|array',
            'categories.*.category_id'                      => 'required_with:categories|integer',
            'categories.*.description'                      => 'nullable|string|max:50000',
            'categories.*.uses_in_practical_and_daily_life' => 'nullable|string|max:50000',
            'categories.*.impact_on_individual_society'     => 'nullable|string|max:50000',
        ]);

        return $this->normalizeCommunityForum($request);
    }

    /**
     * Stamps each row with the domain's Arabic name from the DB rather than trusting
     * the client's, so a renamed domain can't leave stale labels in a stored submission.
     */
    private function normalizeCommunityForum(Request $request): array
    {
        $rows = collect($request->input('categories', []));
        $ids = $rows->pluck('category_id')->map(fn ($i) => (int) $i)->filter()->unique();
        $names = Category::whereIn('id', $ids)->pluck('name_ar', 'id');

        return [
            '_type'                  => 'community_forum',
            'community_expectations' => trim((string) $request->input('community_expectations', '')),
            'categories'             => $rows->map(fn ($r) => [
                'category_id'                      => (int) $r['category_id'],
                'name_ar'                          => $names[(int) $r['category_id']] ?? ($r['name_ar'] ?? null),
                'description'                      => trim((string) ($r['description'] ?? '')),
                'uses_in_practical_and_daily_life' => trim((string) ($r['uses_in_practical_and_daily_life'] ?? '')),
                'impact_on_individual_society'     => trim((string) ($r['impact_on_individual_society'] ?? '')),
            ])->values()->all(),
        ];
    }

    /**
     * Resolves the skill and related-value labels from the DB rather than trusting
     * the client's, so renaming either can't leave a stale label in a stored sheet.
     */
    private function normalizeKnowledgeMap(Request $request): array
    {
        $skillId = $request->input('skill_id') ? (int) $request->input('skill_id') : null;
        $valueId = $request->input('related_value_id') ? (int) $request->input('related_value_id') : null;

        return [
            '_type'                      => 'knowledge_map',
            'expectations'               => trim((string) $request->input('expectations', '')),
            'skill_id'                   => $skillId,
            'skill_name'                 => $skillId ? Skill::whereKey($skillId)->value('name_ar') : null,
            'definition_and_goal'        => trim((string) $request->input('definition_and_goal', '')),
            'related_value_id'           => $valueId,
            'related_value'              => $valueId ? RelatedValueSkill::whereKey($valueId)->value('title') : null,
            'governing_principles'       => trim((string) $request->input('governing_principles', '')),
            'mature_behaviors'           => trim((string) $request->input('mature_behaviors', '')),
            'applied_contexts'           => array_values($request->input('applied_contexts', [])),
            'improvement_after_applying' => trim((string) $request->input('improvement_after_applying', '')),
        ];
    }

    private function validateCompass(Request $request): array
    {
        $request->validate([
            'top_performing_categories'   => 'required|array|min:1',
            'top_performing_categories.*' => 'integer|exists:categories,id',
            'skills_drawn_to'             => 'required|array|min:1',
            'skills_drawn_to.*'           => 'integer|exists:skills,id',
            'skills_actually_applied'     => 'required|array|min:1',
            'skills_actually_applied.*'   => 'integer|exists:skills,id',
            'skills_with_impact'          => 'required|array|min:1',
            'skills_with_impact.*'        => 'integer|exists:skills,id',
            'chosen_category_id'          => 'required|integer|exists:categories,id',
            'chosen_path_id'              => 'nullable|integer|exists:career_paths,id',
            'chosen_role_id'              => 'nullable|integer|exists:career_paths,id',
        ]);

        return $this->normalizeCompass($request);
    }

    private function validateSkillPlanSubmit(Request $request, Activity $step): array
    {
        $student = auth()->user();

        $plan = Plan::with(['sections', 'works'])
            ->where('activity_id', $step->id)
            ->where('student_id', $student->id)
            ->first();

        $errors = [];

        if (! $plan) {
            $errors['plan'] = 'لم يتم إنشاء الخطة بعد';
        } else {
            if ($plan->sections->where('item_type', 'strengths_point')->isEmpty()) {
                $errors['strengths_point'] = 'يجب إضافة نقطة قوة واحدة على الأقل';
            }
            if ($plan->sections->where('item_type', 'fields_of_development')->isEmpty()) {
                $errors['fields_of_development'] = 'يجب إضافة مجال تطوير واحد على الأقل';
            }
            if ($plan->works->isEmpty()) {
                $errors['works'] = 'يجب إضافة صف عمل واحد على الأقل في خطة العمل';
            }
        }

        if (! empty($errors)) {
            $validator = validator([], []);
            foreach ($errors as $key => $msg) {
                $validator->errors()->add($key, $msg);
            }
            throw new \Illuminate\Validation\ValidationException($validator);
        }

        return ['_type' => 'skill_plan'];
    }

    private function loadTopSkills(int $studentId, Activity $step): array
    {
        $count = $step->config_json['top_skills_count'] ?? 3;
        $preStep = $this->findPreAssessmentStep($step->journey_id);

        if (!$preStep || empty($preStep->config_json['assessment_id'])) {
            return [];
        }

        $attempt = AssessmentAttempt::where('student_id', $studentId)
            ->where('assessment_id', $preStep->config_json['assessment_id'])
            ->where('status', 'completed')
            ->latest()
            ->first();

        if (!$attempt) return [];

        return AttemptSkillScore::where('attempt_id', $attempt->id)
            ->with('skill:id,name_ar,name_en')
            ->orderByDesc('score_percentage')
            ->take($count)
            ->get()
            ->map(fn ($s) => [
                'skill_id'            => $s->skill_id,
                'skill_name_ar'       => $s->skill->name_ar ?? '',
                'skill_name_en'       => $s->skill->name_en ?? '',
                'score_percentage'    => $s->score_percentage,
                'current_level_label' => $s->score_percentage >= 75 ? 'مؤثر' : ($s->score_percentage >= 50 ? 'متقدم' : 'مبتدئ'),
            ])
            ->toArray();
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

    private function loadPreAssessmentCategoryScores(int $studentId, Activity $step): array
    {
        $preStep = $this->findPreAssessmentStep($step->journey_id);

        if (! $preStep || empty($preStep->config_json['assessment_id'])) {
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
            ->with(['category:id,name_ar', 'level:id,name_ar,color'])
            ->orderByDesc('score_percentage')
            ->get()
            ->map(fn ($cs) => [
                'category'         => $cs->category ? [
                    'id'      => $cs->category->id,
                    'name_ar' => $cs->category->name_ar,
                ] : null,
                'score_percentage' => (float) $cs->score_percentage,
                'earned_points'    => $cs->earned_points,
                'total_points'     => $cs->total_points,
                'level'            => $cs->level ? [
                    'name_ar' => $cs->level->name_ar,
                    'color'   => $cs->level->color,
                ] : null,
            ])
            ->values()
            ->all();
    }

    private function loadPreAssessmentSkillScores(int $studentId, Activity $step): array
    {
        $preStep = $this->findPreAssessmentStep($step->journey_id);

        if (! $preStep || empty($preStep->config_json['assessment_id'])) {
            return [];
        }

        $assessmentId = (int) $preStep->config_json['assessment_id'];

        $attempt = AssessmentAttempt::where('student_id', $studentId)
            ->where('assessment_id', $assessmentId)
            ->where('status', 'completed')
            ->latest()
            ->first();

        if (! $attempt) {
            return [];
        }

        // A skill now carries its own domain, so read it straight off the skill
        // instead of deriving it from questions — that join needed a
        // `->unique('skill_id')` and silently dropped one of the domains
        // whenever a skill was used by questions in more than one.
        return AttemptSkillScore::where('attempt_id', $attempt->id)
            ->with('skill:id,name_ar,category_id', 'skill.category:id,name_ar')
            ->orderByDesc('score_percentage')
            ->get()
            ->map(function ($s) {
                $cat = $s->skill?->category;

                return [
                    'skill_id'         => $s->skill_id,
                    'skill_name_ar'    => $s->skill->name_ar ?? '',
                    'score_percentage' => (float) $s->score_percentage,
                    'earned_points'    => $s->earned_points,
                    'total_points'     => $s->total_points,
                    'category'         => $cat ? [
                        'id'      => $cat->id,
                        'name_ar' => $cat->name_ar,
                    ] : null,
                ];
            })
            ->values()
            ->all();
    }

    private function isReflectionSpaceStep(Activity $step): bool
    {
        if ($step->type === 'reflection_space') {
            return true;
        }

        return $step->type === 'reflection' && ($step->config_json['subtype'] ?? null) === 'space';
    }

    private function isAssessmentStep(Activity $step): bool
    {
        return in_array($step->type, ['assessment', 'assessment_pre', 'assessment_post'], true);
    }

    private function stepData(Activity $step): array
    {
        return [
            'id'                 => $step->id,
            'title_ar'           => $step->title_ar,
            'title_en'           => $step->title_en,
            'type'               => $step->type,
            'is_primary'         => $step->is_primary,
            'grade_upper'        => $step->grade_upper,
            'grade_lower'        => $step->grade_lower,
            'approval_indicator' => $step->approval_indicator,
            'criterion_upper_ar' => $step->criterion_upper_ar,
            'criterion_lower_ar' => $step->criterion_lower_ar,
            'config_json'        => $step->config_json,
        ];
    }

    private function submissionData(StepSubmission $sub): array
    {
        // Read-time only: upcasts pre-`f15afa9` compass rows so they render instead
        // of showing «—» for every field. Never persisted — the stored content_json
        // is untouched, and a just-saved row is already current so this is a no-op.
        $contentJson = LegacyCompassAdapter::upcastFor($sub->step?->type, $sub->content_json);

        return [
            'id'              => $sub->id,
            'status'          => $sub->status,
            'content_json'    => $contentJson,
            'grade_awarded'   => $sub->grade_awarded,
            'teacher_note_ar' => $sub->teacher_note_ar,
            'approved_at'     => $sub->approved_at?->toISOString(),
            'updated_at'      => $sub->updated_at?->toISOString(),
        ];
    }
}
