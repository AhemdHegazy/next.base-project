<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\UserOptionResource;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Picker options for user-backed dropdowns that non-admins need.
 *
 * The project form lets a manager pick the accountant who owns the
 * project's finances, but `/admin/users` is admin-only — a manager
 * hitting it gets a 403. Rather than widen that endpoint (it exposes
 * the whole directory plus suspension state and linked employee rows),
 * this returns just the accountants, as id + name + email.
 *
 * The `role` filter is deliberately restricted to `accountant`: this is
 * not a general-purpose user directory for managers, and validation
 * rejects anything else with a 422 rather than quietly listing admins.
 */
class UserOptionController extends Controller
{
    /**
     * GET /api/v1/users/options?role=accountant
     */
    public function index(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'role' => ['required', 'string', 'in:accountant'],
            'status' => ['nullable', 'string', 'in:active,suspended'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:200'],
        ]);

        $query = User::query()->where('role', $filters['role']);

        if (($filters['status'] ?? null) === 'active') {
            $query->whereNull('suspended_at');
        } elseif (($filters['status'] ?? null) === 'suspended') {
            $query->whereNotNull('suspended_at');
        }

        $perPage = min(max((int) ($filters['per_page'] ?? 100), 1), 200);

        return $this->paginated(
            $query->orderBy('created_at')->paginate($perPage),
            UserOptionResource::class,
        );
    }
}
