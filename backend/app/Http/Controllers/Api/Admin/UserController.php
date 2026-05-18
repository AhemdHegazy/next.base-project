<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponse;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password;

class UserController extends Controller
{
    use ApiResponse;

    public function index(Request $request): JsonResponse
    {
        $query = User::with(['area', 'department', 'school']);

        if ($request->role) $query->where('role', $request->role);
        if ($request->area_id) $query->where('area_id', $request->area_id);
        if ($request->department_id) $query->where('department_id', $request->department_id);
        if ($request->school_id) $query->where('school_id', $request->school_id);
        if ($request->search) {
            $query->where(fn ($q) => $q->where('name', 'like', "%{$request->search}%")
                ->orWhere('email', 'like', "%{$request->search}%"));
        }

        return $this->successResponse($query->paginate(25));
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'name' => 'required|string|max:255',
            'email' => 'required|email|unique:users',
            'password' => ['required', Password::min(8)],
            'role' => ['required', Rule::in(['manager', 'teacher', 'student'])],
            'phone' => 'nullable|string|max:20',
            'address' => 'nullable|string|max:500',
            'area_id' => 'nullable|exists:areas,id',
            'department_id' => 'nullable|exists:departments,id',
            'school_id' => 'nullable|exists:schools,id',
        ]);

        $data['password'] = Hash::make($data['password']);
        $user = User::create($data);

        return $this->successResponse($user->load(['area', 'department', 'school']), null, 201);
    }

    public function show(User $user): JsonResponse
    {
        return $this->successResponse($user->load(['area', 'department', 'school']));
    }

    public function update(Request $request, User $user): JsonResponse
    {
        $data = $request->validate([
            'name' => 'sometimes|string|max:255',
            'email' => ['sometimes', 'email', Rule::unique('users')->ignore($user->id)],
            'password' => ['sometimes', Password::min(8)],
            'phone' => 'nullable|string|max:20',
            'address' => 'nullable|string|max:500',
            'area_id' => 'nullable|exists:areas,id',
            'department_id' => 'nullable|exists:departments,id',
            'school_id' => 'nullable|exists:schools,id',
        ]);

        if (isset($data['password'])) {
            $data['password'] = Hash::make($data['password']);
        }

        $user->update($data);

        return $this->successResponse($user->load(['area', 'department', 'school']));
    }

    public function destroy(User $user): JsonResponse
    {
        $user->delete();

        return $this->successResponse(null, 'User deleted');
    }

    public function activate(User $user): JsonResponse
    {
        $user->update(['is_active' => true]);

        return $this->successResponse(null, 'User activated');
    }

    public function deactivate(User $user): JsonResponse
    {
        $user->update(['is_active' => false]);

        return $this->successResponse(null, 'User deactivated');
    }
}
