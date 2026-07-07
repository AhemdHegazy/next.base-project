<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;

class RoleController extends Controller
{
    use ApiResponse;

    public function index(): JsonResponse
    {
        $roles = Role::where('guard_name', 'sanctum')
            ->withCount('users')
            ->with('permissions:id,name')
            ->get();

        return response()->json(['success' => true, 'data' => $roles]);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'name'        => 'required|string|max:100|unique:roles,name',
            'permissions' => 'nullable|array',
            'permissions.*' => 'string|exists:permissions,name',
        ]);

        $role = Role::create(['name' => $data['name'], 'guard_name' => 'sanctum']);

        if (!empty($data['permissions'])) {
            $role->syncPermissions($data['permissions']);
        }

        $role->load('permissions:id,name');

        return response()->json(['success' => true, 'data' => $role], 201);
    }

    public function show(Role $role): JsonResponse
    {
        $role->load('permissions:id,name');
        return response()->json(['success' => true, 'data' => $role]);
    }

    public function update(Request $request, Role $role): JsonResponse
    {
        $data = $request->validate([
            'name' => 'sometimes|string|max:100|unique:roles,name,' . $role->id,
        ]);

        $role->update($data);

        return response()->json(['success' => true, 'data' => $role->fresh(['permissions'])]);
    }

    public function destroy(Role $role): JsonResponse
    {
        $role->delete();
        return response()->json(['success' => true, 'data' => null]);
    }

    public function syncPermissions(Request $request, Role $role): JsonResponse
    {
        $data = $request->validate([
            'permissions'   => 'required|array',
            'permissions.*' => 'string|exists:permissions,name',
        ]);

        $role->syncPermissions($data['permissions']);
        $role->load('permissions:id,name');

        return response()->json(['success' => true, 'data' => $role]);
    }
}
