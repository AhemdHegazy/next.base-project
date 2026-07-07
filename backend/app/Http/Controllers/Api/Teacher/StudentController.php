<?php

namespace App\Http\Controllers\Api\Teacher;

use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponse;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class StudentController extends Controller
{
    use ApiResponse;

    public function index(Request $request): JsonResponse
    {
        $perPage = min((int) ($request->per_page ?? 15), 100);
        $query = auth()->user()->students()->with(['school', 'grades.activity']);

        if ($request->filled('search')) {
            $query->where(fn ($q) => $q->where('name', 'like', "%{$request->search}%")
                ->orWhere('email', 'like', "%{$request->search}%"));
        }

        return $this->successResponse($query->paginate($perPage));
    }

    public function show(User $student): JsonResponse
    {
        $isAssigned = auth()->user()->students()->where('users.id', $student->id)->exists();
        abort_unless($isAssigned, 403);

        return $this->successResponse($student->load(['school', 'grades.activity']));
    }
}
