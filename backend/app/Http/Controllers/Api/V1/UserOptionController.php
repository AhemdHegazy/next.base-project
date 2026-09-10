<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\UserOptionResource;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Picker options for user-backed dropdowns.
 *
 * The project form lets a manager pick the accountant who owns the
 * project's finances, but `/admin/users` is admin-only — a manager
 * hitting it gets a 403. Rather than widen that endpoint (it exposes
 * the whole directory plus suspension state and linked employee rows),
 * this returns slim id + name + email + role rows.
 *
 * Managers may only request `role=accountant` (the project-form picker).
 * Admins may also pass `roles[]` so leave-balance allocation can list
 * every login — engineers, managers, accountants, and admins — from
 * the users table rather than the employee directory.
 */
class UserOptionController extends Controller
{
    /**
     * GET /api/v1/users/options?role=accountant
     * GET /api/v1/users/options?roles[]=user&roles[]=manager&roles[]=accountant&roles[]=admin
     */
    public function index(Request $request): JsonResponse
    {
        $isAdmin = $request->user()?->hasExactRole('admin') === true;

        $filters = $request->validate([
            'role' => [
                $isAdmin ? 'required_without:roles' : 'required',
                'string',
                $isAdmin ? 'in:user,manager,admin,accountant' : 'in:accountant',
            ],
            'roles' => [$isAdmin ? 'required_without:role' : 'prohibited', 'array', 'min:1'],
            'roles.*' => ['string', 'in:user,manager,admin,accountant'],
            'status' => ['nullable', 'string', 'in:active,suspended'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:200'],
            'page' => ['nullable', 'integer', 'min:1'],
        ]);

        $roles = $filters['roles'] ?? [$filters['role']];

        $query = User::query()
            ->with('employee:id,user_id')
            ->whereIn('role', $roles);

        if (($filters['status'] ?? null) === 'active') {
            $query->whereNull('suspended_at');
        } elseif (($filters['status'] ?? null) === 'suspended') {
            $query->whereNotNull('suspended_at');
        }

        $perPage = min(max((int) ($filters['per_page'] ?? 100), 1), 200);

        return $this->paginated(
            $query->orderBy('name')->paginate($perPage),
            UserOptionResource::class,
        );
    }
}
