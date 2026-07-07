<?php

namespace App\Http\Controllers\Api\Admin;

use App\Domain\Assigns\Actions\CreateAssign;
use App\Domain\Assigns\Actions\RevokeAssign;
use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\StoreAssignRequest;
use App\Http\Requests\Admin\UpdateAssignRequest;
use App\Http\Resources\AssignResource;
use App\Http\Traits\ApiResponse;
use App\Models\Assign;
use App\Models\Department;
use App\Models\School;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AssignController extends Controller
{
    use ApiResponse;

    public function index(Request $request): JsonResponse
    {
        $perPage = min((int) ($request->per_page ?? 20), 100);

        $query = Assign::with(['assessment:id,title_ar,title_en', 'assignable', 'assignedBy:id,name']);

        if ($request->assessment_id) $query->where('assessment_id', $request->assessment_id);
        if ($request->assignable_type) {
            $morphType = match ($request->assignable_type) {
                'department' => Department::class,
                'school'     => School::class,
                default      => null,
            };
            if ($morphType) $query->where('assignable_type', $morphType);
        }
        if ($request->has('is_active')) $query->where('is_active', (bool) $request->is_active);

        return $this->paginatedResponse($query->latest()->paginate($perPage), AssignResource::class);
    }

    public function store(StoreAssignRequest $request, CreateAssign $action): JsonResponse
    {
        $assign = $action->execute($request->validated());
        $assign->load(['assessment:id,title_ar,title_en', 'assignable', 'assignedBy:id,name']);
        return response()->json(['success' => true, 'data' => new AssignResource($assign)], 201);
    }

    public function update(UpdateAssignRequest $request, Assign $assign): JsonResponse
    {
        $assign->update($request->validated());
        $assign->load(['assessment:id,title_ar,title_en', 'assignable', 'assignedBy:id,name']);
        return response()->json(['success' => true, 'data' => new AssignResource($assign)]);
    }

    public function revoke(Assign $assign, RevokeAssign $action): JsonResponse
    {
        $assign = $action->execute($assign);
        $assign->load(['assessment:id,title_ar,title_en', 'assignable', 'assignedBy:id,name']);
        return response()->json(['success' => true, 'data' => new AssignResource($assign)]);
    }

    public function destroy(Assign $assign): JsonResponse
    {
        $assign->delete();
        return response()->json(['success' => true, 'data' => null]);
    }
}
