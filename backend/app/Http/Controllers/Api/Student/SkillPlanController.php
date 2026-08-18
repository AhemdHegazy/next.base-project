<?php

namespace App\Http\Controllers\Api\Student;

use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponse;
use App\Domain\Journey\Services\SkillPlanLoader;
use App\Models\Activity;
use App\Models\Category;
use App\Models\Plan;
use App\Models\PlanSection;
use App\Models\PlanWork;
use App\Models\Skill;
use App\Models\StepSubmission;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class SkillPlanController extends Controller
{
    use ApiResponse;

    private const SECTION_TYPES = [
        'strengths_point',
        'fields_of_development',
        'goals_selection',
        'followup_activities',
        'followup_challenges',
        'followup_future_steps',
        'guidelines',
    ];

    /** Section kinds that must be linked to an assessment domain (المجال). */
    private const SECTION_TYPES_WITH_CATEGORY = [
        'strengths_point',
        'fields_of_development',
        'goals_selection',
        'followup_activities',
    ];

    /**
     * Shortest accepted body for a section description / work goal.
     *
     * Surfaced in the message on purpose: the default rendering names the raw
     * `description` field and leaves the student guessing how much more to type.
     */
    private const TEXT_MIN = 3;

    /** @return array<string, string> */
    private static function textMessages(string $field): array
    {
        return [
            "{$field}.required" => 'هذا الحقل مطلوب.',
            "{$field}.min"      => 'النص أقصر من الحد الأدنى (' . self::TEXT_MIN . ' أحرف).',
            "{$field}.max"      => 'النص أطول من الحد الأقصى المسموح.',
        ];
    }

    public function storeSection(Request $request, int $stepId): JsonResponse
    {
        [$plan, $step] = $this->resolveEditablePlan($stepId);

        $data = $request->validate([
            'item_type'   => ['required', Rule::in(self::SECTION_TYPES)],
            'category_id' => ['nullable', 'integer', Rule::exists('categories', 'id')],
            'description' => ['required', 'string', 'min:' . self::TEXT_MIN, 'max:50000'],
            'order'       => ['nullable', 'integer', 'min:0'],
        ], self::textMessages('description'));

        $this->assertSectionCategoryRules($data['item_type'], $data['category_id'] ?? null);
        $this->ensureCategoryBelongsToSeeding($plan, $data['category_id'] ?? null);

        $maxOrder = $plan->sections()->max('order') ?? -1;

        $section = $plan->sections()->create([
            'item_type'   => $data['item_type'],
            'category_id' => $data['category_id'] ?? null,
            'description' => $data['description'],
            'order'       => $data['order'] ?? ($maxOrder + 1),
        ]);

        return $this->successResponse($this->sectionData($section), 'تمت إضافة القسم', 201);
    }

    public function updateSection(Request $request, int $stepId, int $sectionId): JsonResponse
    {
        [$plan, $step] = $this->resolveEditablePlan($stepId);

        $section = PlanSection::where('plan_id', $plan->id)->findOrFail($sectionId);

        $data = $request->validate([
            'item_type'   => ['sometimes', Rule::in(self::SECTION_TYPES)],
            'category_id' => ['sometimes', 'nullable', 'integer', Rule::exists('categories', 'id')],
            'description' => ['sometimes', 'required', 'string', 'min:' . self::TEXT_MIN, 'max:50000'],
            'order'       => ['nullable', 'integer', 'min:0'],
        ], self::textMessages('description'));

        $itemType = $data['item_type'] ?? $section->item_type;
        $categoryId = array_key_exists('category_id', $data) ? $data['category_id'] : $section->category_id;
        $this->assertSectionCategoryRules($itemType, $categoryId);
        $this->ensureCategoryBelongsToSeeding($plan, $categoryId);

        // Follow-up kinds never keep a domain link.
        if (! in_array($itemType, self::SECTION_TYPES_WITH_CATEGORY, true)) {
            $data['category_id'] = null;
        }

        $section->update($data);

        return $this->successResponse($this->sectionData($section->fresh()), 'تم تحديث القسم');
    }

    public function destroySection(int $stepId, int $sectionId): JsonResponse
    {
        [$plan] = $this->resolveEditablePlan($stepId);

        $section = PlanSection::where('plan_id', $plan->id)->findOrFail($sectionId);
        $section->delete();

        return $this->successResponse(null, 'تم حذف القسم');
    }

    public function storeWork(Request $request, int $stepId): JsonResponse
    {
        [$plan, $step] = $this->resolveEditablePlan($stepId);

        $data = $request->validate([
            'category_id' => ['nullable', 'integer', Rule::exists('categories', 'id')],
            'skill_id'    => ['nullable', 'integer', Rule::exists('skills', 'id')],
            'goal'        => ['required', 'string', 'min:' . self::TEXT_MIN, 'max:50000'],
            'activity'    => ['nullable', 'string', 'max:50000'],
            'period'      => ['nullable', 'string', 'max:255'],
            'support'     => ['nullable', 'string', 'max:50000'],
            'indicator'   => ['nullable', 'string', 'max:50000'],
            'order'       => ['nullable', 'integer', 'min:0'],
        ], self::textMessages('goal'));

        $this->ensureCategoryBelongsToSeeding($plan, $data['category_id'] ?? null);

        $maxOrder = $plan->works()->max('order') ?? -1;

        $work = $plan->works()->create($data + ['order' => $data['order'] ?? ($maxOrder + 1)]);

        return $this->successResponse($this->workData($work), 'تمت إضافة صف العمل', 201);
    }

    public function updateWork(Request $request, int $stepId, int $workId): JsonResponse
    {
        [$plan] = $this->resolveEditablePlan($stepId);

        $work = PlanWork::where('plan_id', $plan->id)->findOrFail($workId);

        $data = $request->validate([
            'category_id' => ['sometimes', 'nullable', 'integer', Rule::exists('categories', 'id')],
            'skill_id'    => ['sometimes', 'nullable', 'integer', Rule::exists('skills', 'id')],
            'goal'        => ['sometimes', 'required', 'string', 'min:' . self::TEXT_MIN, 'max:50000'],
            'activity'    => ['sometimes', 'nullable', 'string', 'max:50000'],
            'period'      => ['sometimes', 'nullable', 'string', 'max:255'],
            'support'     => ['sometimes', 'nullable', 'string', 'max:50000'],
            'indicator'   => ['sometimes', 'nullable', 'string', 'max:50000'],
            'order'       => ['nullable', 'integer', 'min:0'],
        ], self::textMessages('goal'));

        $this->ensureCategoryBelongsToSeeding($plan, $data['category_id'] ?? $work->category_id);

        $work->update($data);

        return $this->successResponse($this->workData($work->fresh()), 'تم تحديث صف العمل');
    }

    public function destroyWork(int $stepId, int $workId): JsonResponse
    {
        [$plan] = $this->resolveEditablePlan($stepId);

        $work = PlanWork::where('plan_id', $plan->id)->findOrFail($workId);
        $work->delete();

        return $this->successResponse(null, 'تم حذف صف العمل');
    }

    /**
     * @return array{0: Plan, 1: Activity}
     */
    private function resolveEditablePlan(int $stepId): array
    {
        $student = auth()->user();
        $step = Activity::findOrFail($stepId);

        if ($step->type !== 'skill_plan') {
            abort(response()->json([
                'success' => false,
                'error'   => ['message' => 'هذا النشاط ليس من نوع الخطة المهارية'],
            ], 422));
        }

        $plan = Plan::with('stepSubmission')
            ->where('activity_id', $step->id)
            ->where('student_id', $student->id)
            ->first();

        if (! $plan) {
            $payload = app(SkillPlanLoader::class)->load($student->id, $step);
            $plan = Plan::with('stepSubmission')
                ->where('activity_id', $step->id)
                ->where('student_id', $student->id)
                ->firstOrFail();
        }

        $status = $plan->stepSubmission?->status;
        if (in_array($status, ['submitted', 'approved'], true)) {
            abort(response()->json([
                'success' => false,
                'error'   => ['message' => $status === 'approved'
                    ? 'تم اعتماد الخطة — لا يمكن التعديل'
                    : 'تم إرسال الخطة للمراجعة — لا يمكن التعديل حتى صدور قرار الميسر'],
            ], 422));
        }

        return [$plan, $step];
    }

    private function ensureCategoryBelongsToSeeding(Plan $plan, ?int $categoryId): void
    {
        if (! $categoryId) {
            return;
        }

        $seedStep = app(SkillPlanLoader::class)->resolveSeedingAssessment($plan->step);
        $assessmentId = $seedStep?->config_json['assessment_id'] ?? null;

        if (! $assessmentId) {
            return;
        }

        // Domains are global now — an assessment links to them through the
        // assessment_category pivot, so go through the same scope SkillPlanLoader
        // uses to offer these categories in the first place.
        $exists = Category::whereKey($categoryId)
            ->forAssessment($assessmentId)
            ->exists();

        if (! $exists) {
            abort(response()->json([
                'success' => false,
                'error'   => ['message' => 'المجال المحدد لا ينتمي إلى التقييم المرتبط بهذه الخطة'],
            ], 422));
        }
    }

    private function assertSectionCategoryRules(string $itemType, ?int $categoryId): void
    {
        $needsCategory = in_array($itemType, self::SECTION_TYPES_WITH_CATEGORY, true);

        if ($needsCategory && ! $categoryId) {
            $validator = validator([], []);
            $validator->errors()->add('category_id', 'يجب اختيار المجال');
            throw new \Illuminate\Validation\ValidationException($validator);
        }

        if (! $needsCategory && $categoryId) {
            $validator = validator([], []);
            $validator->errors()->add('category_id', 'هذا النوع لا يرتبط بمجال');
            throw new \Illuminate\Validation\ValidationException($validator);
        }
    }

    private function sectionData(PlanSection $s): array
    {
        return [
            'id'          => $s->id,
            'plan_id'     => $s->plan_id,
            'item_type'   => $s->item_type,
            'category_id' => $s->category_id,
            'description' => $s->description,
            'order'       => $s->order,
        ];
    }

    private function workData(PlanWork $w): array
    {
        return [
            'id'          => $w->id,
            'plan_id'     => $w->plan_id,
            'category_id' => $w->category_id,
            'skill_id'    => $w->skill_id,
            'goal'        => $w->goal,
            'activity'    => $w->activity,
            'period'      => $w->period,
            'support'     => $w->support,
            'indicator'   => $w->indicator,
            'order'       => $w->order,
        ];
    }
}