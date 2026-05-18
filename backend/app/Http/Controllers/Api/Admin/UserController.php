<?php

namespace App\Http\Controllers\Api\Admin;

use App\Domain\Users\Actions\CreateUser;
use App\Domain\Users\Actions\DeleteUser;
use App\Domain\Users\Actions\SetUserActive;
use App\Domain\Users\Actions\UpdateUser;
use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\StoreUserRequest;
use App\Http\Requests\Admin\UpdateUserRequest;
use App\Http\Resources\UserResource;
use App\Http\Traits\ApiResponse;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class UserController extends Controller
{
    use ApiResponse;

    public function index(Request $request): JsonResponse
    {
        $perPage = min((int) ($request->per_page ?? 25), 100);

        $query = User::with(['area', 'department', 'school']);

        if ($request->role) $query->where('role', $request->role);
        if ($request->area_id) $query->where('area_id', $request->area_id);
        if ($request->department_id) $query->where('department_id', $request->department_id);
        if ($request->school_id) $query->where('school_id', $request->school_id);
        if ($request->has('is_active')) $query->where('is_active', (bool) $request->is_active);
        if ($request->search) {
            $query->where(fn ($q) =>
                $q->where('name', 'like', "%{$request->search}%")
                  ->orWhere('email', 'like', "%{$request->search}%")
            );
        }

        return $this->paginatedResponse($query->paginate($perPage), UserResource::class);
    }

    public function store(StoreUserRequest $request, CreateUser $action): JsonResponse
    {
        $user = $action->execute($request->validated());
        $user->load(['area', 'department', 'school']);
        return response()->json(['success' => true, 'data' => new UserResource($user)], 201);
    }

    public function show(User $user): JsonResponse
    {
        $user->load(['area', 'department', 'school']);
        return response()->json(['success' => true, 'data' => new UserResource($user)]);
    }

    public function update(UpdateUserRequest $request, User $user, UpdateUser $action): JsonResponse
    {
        $user = $action->execute($user, $request->validated());
        return response()->json(['success' => true, 'data' => new UserResource($user)]);
    }

    public function destroy(User $user, DeleteUser $action): JsonResponse
    {
        $action->execute($user);
        return response()->json(['success' => true, 'data' => null]);
    }

    public function activate(User $user, SetUserActive $action): JsonResponse
    {
        $action->execute($user, true);
        return response()->json(['success' => true, 'data' => null, 'message' => 'User activated']);
    }

    public function deactivate(User $user, SetUserActive $action): JsonResponse
    {
        $action->execute($user, false);
        return response()->json(['success' => true, 'data' => null, 'message' => 'User deactivated']);
    }
}
