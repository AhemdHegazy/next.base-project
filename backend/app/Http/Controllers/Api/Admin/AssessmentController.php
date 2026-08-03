<?php

namespace App\Http\Controllers\Api\Admin;

use App\Domain\Assessments\Actions\CreateAssessment;
use App\Domain\Assessments\Actions\DuplicateAssessment;
use App\Domain\Assessments\Actions\ToggleAssessmentStatus;
use App\Domain\Assessments\Actions\UpdateAssessment;
use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\DuplicateAssessmentRequest;
use App\Http\Requests\Admin\StoreAssessmentRequest;
use App\Http\Requests\Admin\UpdateAssessmentRequest;
use App\Http\Resources\AssessmentResource;
use App\Http\Traits\ApiResponse;
use App\Models\Assessment;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AssessmentController extends Controller
{
    use ApiResponse;

    public function index(Request $request): JsonResponse
    {
        $perPage = min((int) ($request->per_page ?? 15), 100);

        $query = Assessment::withCount(['categories', 'assigns', 'levels']);

        if ($request->has('is_active')) {
            $query->where('is_active', (bool) $request->is_active);
        }

        if ($request->search) {
            $query->where(fn ($q) =>
                $q->where('title_ar', 'like', "%{$request->search}%")
                  ->orWhere('title_en', 'like', "%{$request->search}%")
            );
        }

        return $this->paginatedResponse($query->latest()->paginate($perPage), AssessmentResource::class);
    }

    public function store(StoreAssessmentRequest $request, CreateAssessment $action): JsonResponse
    {
        $assessment = $action->execute($request->validated());
        $assessment->loadCount(['categories', 'assigns', 'levels']);
        return response()->json(['success' => true, 'data' => new AssessmentResource($assessment)], 201);
    }

    public function duplicate(Assessment $assessment, DuplicateAssessmentRequest $request, DuplicateAssessment $action): JsonResponse
    {
        $copy = $action->execute($assessment, $request->validated());
        $copy->loadCount(['categories', 'assigns', 'levels']);
        return response()->json(['success' => true, 'data' => new AssessmentResource($copy)], 201);
    }

    public function show(Assessment $assessment): JsonResponse
    {
        $assessment->loadCount(['categories', 'assigns', 'levels'])->load('categories');
        return response()->json(['success' => true, 'data' => new AssessmentResource($assessment)]);
    }

    public function update(UpdateAssessmentRequest $request, Assessment $assessment, UpdateAssessment $action): JsonResponse
    {
        $assessment = $action->execute($assessment, $request->validated());
        $assessment->loadCount(['categories', 'assigns', 'levels']);
        return response()->json(['success' => true, 'data' => new AssessmentResource($assessment)]);
    }

    public function destroy(Assessment $assessment): JsonResponse
    {
        $assessment->delete();
        return response()->json(['success' => true, 'data' => null]);
    }

    public function activate(Assessment $assessment, ToggleAssessmentStatus $action): JsonResponse
    {
        $action->execute($assessment, true);
        return response()->json(['success' => true, 'data' => new AssessmentResource($assessment->fresh())]);
    }

    public function deactivate(Assessment $assessment, ToggleAssessmentStatus $action): JsonResponse
    {
        $action->execute($assessment, false);
        return response()->json(['success' => true, 'data' => new AssessmentResource($assessment->fresh())]);
    }
}
