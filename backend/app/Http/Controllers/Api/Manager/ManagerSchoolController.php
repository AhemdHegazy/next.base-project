<?php

namespace App\Http\Controllers\Api\Manager;

use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponse;
use App\Models\School;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ManagerSchoolController extends Controller
{
    use ApiResponse;

    private function deptId(): ?int
    {
        /** @var \App\Models\User|null $user */
        $user = request()->user();
        return $user?->department_id;
    }

    public function index(Request $request): JsonResponse
    {
        $deptId = $this->deptId();
        if (!$deptId) {
            return $this->successResponse(['data' => [], 'meta' => []]);
        }

        $perPage = min($request->integer('per_page', 15), 100);
        $query = School::where('department_id', $deptId)->with('department')
            ->withCount([
                'users as teachers_count' => fn ($q) => $q->where('role', 'teacher'),
                'users as students_count' => fn ($q) => $q->where('role', 'student'),
            ]);

        if ($request->filled('search')) {
            $query->where(fn ($q) => $q->where('name_ar', 'like', "%{$request->search}%")
                ->orWhere('name_en', 'like', "%{$request->search}%"));
        }

        if ($request->boolean('no_pagination')) {
            return $this->successResponse($query->get());
        }

        return $this->successResponse($query->paginate($perPage));
    }

    public function show(School $school): JsonResponse
    {
        abort_unless($school->department_id === $this->deptId(), 403);
        return $this->successResponse($school->load('department'));
    }

    // Managers cannot create/update/delete schools
    public function store(): JsonResponse  { abort(403); }
    public function update(): JsonResponse { abort(403); }
    public function destroy(): JsonResponse { abort(403); }
}
