<?php

namespace App\Http\Controllers\Api\Manager;

use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponse;
use App\Models\Department;
use Illuminate\Http\JsonResponse;

class ManagerDepartmentController extends Controller
{
    use ApiResponse;

    private function deptId(): ?int
    {
        /** @var \App\Models\User|null $user */
        $user = request()->user();
        return $user?->department_id;
    }

    public function index(): JsonResponse
    {
        $deptId = $this->deptId();
        if (!$deptId) {
            return $this->successResponse(['data' => [], 'meta' => []]);
        }

        $department = Department::where('id', $deptId)->withCount('schools')->first();

        return $this->successResponse(['data' => $department ? [$department] : [], 'meta' => []]);
    }

    public function show(Department $department): JsonResponse
    {
        abort_unless($department->id === $this->deptId(), 403);
        return $this->successResponse($department->load('schools'));
    }

    // Managers cannot create/update/delete departments
    public function store(): JsonResponse  { abort(403); }
    public function update(): JsonResponse { abort(403); }
    public function destroy(): JsonResponse { abort(403); }
}
