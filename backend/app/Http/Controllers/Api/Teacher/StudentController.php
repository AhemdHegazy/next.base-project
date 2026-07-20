<?php

namespace App\Http\Controllers\Api\Teacher;

use App\Http\Controllers\Controller;
use App\Http\Resources\UserResource;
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
        $query = auth()->user()->students()->with(['school', 'area', 'passportRecord']);

        if ($request->filled('search')) {
            $query->where(fn ($q) => $q->where('name', 'like', "%{$request->search}%")
                ->orWhere('email', 'like', "%{$request->search}%"));
        }

        return $this->paginatedResponse($query->paginate($perPage), UserResource::class);
    }

    public function show(User $student): JsonResponse
    {
        $isAssigned = auth()->user()->students()->where('users.id', $student->id)->exists();
        abort_unless($isAssigned, 403);

        return $this->successResponse(new UserResource($student->load(['school', 'area', 'passportRecord'])));
    }
}
