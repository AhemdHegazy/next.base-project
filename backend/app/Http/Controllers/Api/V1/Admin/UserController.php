<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\SuspendUserRequest;
use App\Http\Requests\Admin\ResetUserPasswordRequest;
use App\Http\Requests\CreateUserRequest;
use App\Http\Requests\UpdateUserRequest;
use App\Models\AdminAuditLog;
use App\Models\User;
use App\Mail\TemporaryPasswordMail;
use App\Services\EmployeeService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Str;
use Tymon\JWTAuth\Facades\JWTAuth;

class UserController extends Controller
{
    public function __construct(
        private readonly EmployeeService $employees,
    ) {
    }

    /**
     * @OA\Get(
     *   path="/api/v1/admin/users",
     *   summary="List all users",
     *   description="Retrieves a paginated list of all users in the system. Admins can filter by role (user, admin), status (active, suspended), creation date range, and search by name or email. Used for user management.",
     *   tags={"Admin"},
     *   security={{"bearerAuth":{}}},
     *
     *   @OA\Parameter(
     *     name="role",
     *     in="query",
     *     description="Filter by user role: user, manager, admin",
     *     required=false,
     *     @OA\Schema(type="string", enum={"user", "manager", "admin"})
     *   ),
     *   @OA\Parameter(
     *     name="status",
     *     in="query",
     *     description="Filter by status: active, suspended",
     *     required=false,
     *     @OA\Schema(type="string", enum={"active", "suspended"})
     *   ),
     *   @OA\Parameter(
     *     name="created_at_from",
     *     in="query",
     *     description="Filter users created from date",
     *     required=false,
     *     @OA\Schema(type="string", format="date-time")
     *   ),
     *   @OA\Parameter(
     *     name="created_at_to",
     *     in="query",
     *     description="Filter users created up to date",
     *     required=false,
     *     @OA\Schema(type="string", format="date-time")
     *   ),
     *   @OA\Parameter(
     *     name="search",
     *     in="query",
     *     description="Search by name or email",
     *     required=false,
     *     @OA\Schema(type="string")
     *   ),
     *   @OA\Parameter(
     *     name="sort_by",
     *     in="query",
     *     description="Field to sort by",
     *     required=false,
     *     @OA\Schema(type="string")
     *   ),
     *   @OA\Parameter(
     *     name="sort_order",
     *     in="query",
     *     description="Sort order: asc or desc",
     *     required=false,
     *     @OA\Schema(type="string", enum={"asc", "desc"})
     *   ),
     *   @OA\Parameter(
     *     name="per_page",
     *     in="query",
     *     description="Number of results per page (max: 100)",
     *     required=false,
     *     @OA\Schema(type="integer", minimum=1, maximum=100)
     *   ),
     *
     *   @OA\Response(
     *     response=200,
     *     description="Users retrieved successfully",
     *     @OA\JsonContent(
     *       @OA\Property(property="success", type="boolean", example=true),
     *       @OA\Property(property="data", type="array", @OA\Items(ref="#/components/schemas/User")),
     *       @OA\Property(property="meta", type="object",
     *         @OA\Property(property="current_page", type="integer"),
     *         @OA\Property(property="per_page", type="integer"),
     *         @OA\Property(property="total", type="integer"),
     *         @OA\Property(property="last_page", type="integer")
     *       )
     *     )
     *   ),
     *   @OA\Response(
     *     response=403,
     *     description="User is not an admin",
     *     @OA\JsonContent(ref="#/components/schemas/ErrorResponse")
     *   )
     * )
     */
    public function index(Request $request): JsonResponse
    {
        $query = User::query();

        // Filter by role
        if ($request->has('role')) {
            $query->where('role', $request->role);
        }

        // Filter by status (active vs suspended)
        if ($request->has('status')) {
            if ($request->status === 'suspended') {
                $query->whereNotNull('suspended_at');
            } elseif ($request->status === 'active') {
                $query->whereNull('suspended_at');
            }
        }

        // Filter by created_at range
        if ($request->has('created_at_from')) {
            $query->where('created_at', '>=', $request->created_at_from);
        }

        if ($request->has('created_at_to')) {
            $query->where('created_at', '<=', $request->created_at_to);
        }

        // Search by name or email (minimum 3 characters for performance)
        if ($request->has('search') && strlen($request->search) >= 3) {
            $search = $request->search;
            $query->where(function ($q) use ($search) {
                $q->where('name', 'like', "%{$search}%")
                  ->orWhere('email', 'like', "%{$search}%");
            });
        } elseif ($request->has('search') && strlen($request->search) < 3) {
            // Return empty result if search term is too short
            return $this->error(
                code: 'VALIDATION_ERROR',
                message: 'Search term must be at least 3 characters.',
                status: 422,
            );
        }

        // Sort - whitelist allowed fields to prevent SQL injection
        $allowedSortFields = ['name', 'email', 'role', 'created_at', 'suspended_at'];
        $sortBy = $request->get('sort_by', 'created_at');
        $sortOrder = strtolower($request->get('sort_order', 'desc'));
        
        // Validate sort field
        if (!in_array($sortBy, $allowedSortFields)) {
            $sortBy = 'created_at';
        }
        
        // Validate sort order
        if (!in_array($sortOrder, ['asc', 'desc'])) {
            $sortOrder = 'desc';
        }
        
        $query->orderBy($sortBy, $sortOrder);

        $perPage = min((int) $request->get('per_page', 20), 100);
        $users = $query->paginate($perPage);

        return $this->paginated($users);
    }

    /**
     * @OA\Get(
     *   path="/api/v1/admin/users/{id}",
     *   summary="Get a specific user",
     *   description="Retrieves detailed information about a specific user. Admins use this for user management.",
     *   tags={"Admin"},
     *   security={{"bearerAuth":{}}},
     *
     *   @OA\Parameter(
     *     name="id",
     *     in="path",
     *     required=true,
     *     description="User UUID",
     *     @OA\Schema(type="string", format="uuid")
     *   ),
     *
     *   @OA\Response(
     *     response=200,
     *     description="User retrieved successfully",
     *     @OA\JsonContent(
     *       @OA\Property(property="success", type="boolean", example=true),
     *       @OA\Property(property="user", ref="#/components/schemas/User")
     *     )
     *   ),
     *   @OA\Response(
     *     response=404,
     *     description="User not found",
     *     @OA\JsonContent(ref="#/components/schemas/ErrorResponse")
     *   )
     * )
     */
    public function show(User $user): JsonResponse
    {
        $this->authorize('view', $user);

        $user->load(['employee', 'employee.position']);

        return $this->success(
            data: ['user' => $user],
            message: 'User retrieved successfully',
        );
    }

    /**
     * @OA\Post(
     *   path="/api/v1/admin/users/{id}/suspend",
     *   summary="Suspend a user",
     *   description="
     *   ⚠️ TRUST GATE ACTION: Suspends a user account, preventing them from logging in and using the platform.
     *   
     *   When suspended:
     *   - suspended_at timestamp is set
     *   - User cannot login (JWT tokens are rejected)
     *   - User cannot login
     *   
     *   Admins cannot suspend themselves. Suspension reason is optional but recommended for audit compliance.
     *   All suspension actions are logged in the admin audit trail.
     *   ",
     *   tags={"Admin"},
     *   security={{"bearerAuth":{}}},
     *
     *   @OA\Parameter(
     *     name="id",
     *     in="path",
     *     required=true,
     *     description="User UUID to suspend",
     *     @OA\Schema(type="string", format="uuid")
     *   ),
     *
     *   @OA\RequestBody(
     *     required=false,
     *     @OA\JsonContent(
     *       @OA\Property(property="reason", type="string", description="Optional reason for suspension")
     *     )
     *   ),
     *
     *   @OA\Response(
     *     response=200,
     *     description="User suspended successfully",
     *     @OA\JsonContent(
     *       @OA\Property(property="success", type="boolean", example=true),
     *       @OA\Property(property="user", ref="#/components/schemas/User")
     *     )
     *   ),
     *   @OA\Response(
     *     response=400,
     *     description="User is already suspended",
     *     @OA\JsonContent(ref="#/components/schemas/ErrorResponse")
     *   ),
     *   @OA\Response(
     *     response=403,
     *     description="User is not an admin or attempting to suspend self",
     *     @OA\JsonContent(ref="#/components/schemas/ErrorResponse")
     *   )
     * )
     */
    public function suspend(SuspendUserRequest $request, User $user): JsonResponse
    {
        $this->authorize('suspend', $user);

        // Cannot suspend self
        if ($user->id === auth()->id()) {
            return $this->error(
                code: 'CANNOT_SUSPEND_SELF',
                message: 'You cannot suspend yourself.',
                status: 403,
            );
        }

        // Check if already suspended
        if ($user->suspended_at !== null) {
            return $this->error(
                code: 'ALREADY_SUSPENDED',
                message: 'User is already suspended.',
                details: ['suspended_at' => $user->suspended_at],
                status: 400,
            );
        }

        $oldSuspendedAt = $user->suspended_at;
        $reason = $request->input('reason');

        $user->update([
            'suspended_at' => now(),
        ]);

        // Audit log
        $description = "User '{$user->name}' (ID: {$user->id}) suspended";
        if ($reason) {
            $description .= ". Reason: {$reason}";
        }

        AdminAuditLog::log(
            'user.suspend',
            'User',
            $user->id,
            ['suspended_at' => $oldSuspendedAt],
            ['suspended_at' => $user->suspended_at->toIso8601String(), 'reason' => $reason],
            $description
        );

        return $this->success(
            data: ['user' => $user->fresh()],
            message: 'User suspended successfully',
        );
    }

    /**
     * @OA\Post(
     *   path="/api/v1/admin/users/{id}/unsuspend",
     *   summary="Unsuspend (reactivate) a user",
     *   description="
     *   ⚠️ TRUST GATE ACTION: Reactivates a suspended user account, restoring their access to the platform.
     *   
     *   When reactivated:
     *   - suspended_at timestamp is cleared
     *   - User can login again
     *   - User can login again
     *   
     *   Admins cannot unsuspend themselves. All reactivation actions are logged in the admin audit trail.
     *   ",
     *   tags={"Admin"},
     *   security={{"bearerAuth":{}}},
     *
     *   @OA\Parameter(
     *     name="id",
     *     in="path",
     *     required=true,
     *     description="User UUID to reactivate",
     *     @OA\Schema(type="string", format="uuid")
     *   ),
     *
     *   @OA\Response(
     *     response=200,
     *     description="User reactivated successfully",
     *     @OA\JsonContent(
     *       @OA\Property(property="success", type="boolean", example=true),
     *       @OA\Property(property="user", ref="#/components/schemas/User")
     *     )
     *   ),
     *   @OA\Response(
     *     response=400,
     *     description="User is not suspended",
     *     @OA\JsonContent(ref="#/components/schemas/ErrorResponse")
     *   ),
     *   @OA\Response(
     *     response=403,
     *     description="User is not an admin or attempting to unsuspend self",
     *     @OA\JsonContent(ref="#/components/schemas/ErrorResponse")
     *   )
     * )
     */
    public function unsuspend(User $user): JsonResponse
    {
        $this->authorize('unsuspend', $user);

        // Cannot unsuspend self (though less critical, still prevent)
        if ($user->id === auth()->id()) {
            return $this->error(
                code: 'CANNOT_UNSUSPEND_SELF',
                message: 'You cannot unsuspend yourself.',
                status: 403,
            );
        }

        // Check if not suspended
        if ($user->suspended_at === null) {
            return $this->error(
                code: 'NOT_SUSPENDED',
                message: 'User is not suspended.',
                status: 400,
            );
        }

        $oldSuspendedAt = $user->suspended_at;

        $user->update([
            'suspended_at' => null,
        ]);

        // Audit log
        AdminAuditLog::log(
            'user.unsuspend',
            'User',
            $user->id,
            ['suspended_at' => $oldSuspendedAt?->toIso8601String()],
            ['suspended_at' => null],
            "User '{$user->name}' (ID: {$user->id}) reactivated"
        );

        return $this->success(
            data: ['user' => $user->fresh()],
            message: 'User reactivated successfully',
        );
    }

    /**
     * @OA\Post(
     *   path="/api/v1/admin/users/{id}/reset-password",
     *   summary="Reset user password",
     *   description="
     *   ⚠️ SECURITY ACTION: Resets a user's password and generates a temporary password.
     *   
     *   This action:
     *   - Generates a secure 12-character temporary password
     *   - Updates the user's password in the database
     *   - Returns the temporary password (must be shared securely with the user)
     *   - Logs the action in the admin audit trail (password value is never logged)
     *   
     *   Admins cannot reset their own password. The temporary password should be shared via a secure channel (not email or chat).
     *   ",
     *   tags={"Admin"},
     *   security={{"bearerAuth":{}}},
     *
     *   @OA\Parameter(
     *     name="id",
     *     in="path",
     *     required=true,
     *     description="User UUID",
     *     @OA\Schema(type="string", format="uuid")
     *   ),
     *
     *   @OA\Response(
     *     response=200,
     *     description="Password reset successfully",
     *     @OA\JsonContent(
     *       @OA\Property(property="success", type="boolean", example=true),
     *       @OA\Property(property="user", ref="#/components/schemas/User"),
     *       @OA\Property(property="temporary_password", type="string", description="Temporary password (share securely with user)")
     *     )
     *   ),
     *   @OA\Response(
     *     response=403,
     *     description="User is not an admin or attempting to reset own password",
     *     @OA\JsonContent(ref="#/components/schemas/ErrorResponse")
     *   )
     * )
     */
    public function resetPassword(ResetUserPasswordRequest $request, User $user): JsonResponse
    {
        $this->authorize('resetPassword', $user);

        // Cannot reset own password
        if ($user->id === auth()->id()) {
            return $this->error(
                code: 'CANNOT_RESET_OWN_PASSWORD',
                message: 'You cannot reset your own password.',
                status: 403,
            );
        }

        $temporaryPassword = $this->generateTemporaryPassword();

        $user->update([
            'password' => Hash::make($temporaryPassword),
        ]);

        $sentViaEmail = false;

        // Send temporary password via email (secure channel)
        try {
            Mail::to($user->email)->send(new TemporaryPasswordMail($temporaryPassword, $user->name));
            $sentViaEmail = true;
            Log::info('Temporary password email sent to user: ' . $user->email);
        } catch (\Exception $e) {
            Log::error('Failed to send temporary password email', [
                'email' => $user->email,
                'error' => $e->getMessage(),
            ]);
            // Continue anyway - admin can share password via other secure means
        }

        // Audit log
        AdminAuditLog::log(
            'user.reset_password',
            'User',
            $user->id,
            ['password' => '***'], // Never log actual passwords
            ['password_reset' => true, 'reset_at' => now()->toIso8601String(), 'sent_via_email' => $sentViaEmail],
            "Password reset for user '{$user->name}' (ID: {$user->id})"
        );

        return $this->success(
            data: [
                'user' => $user->fresh(),
                'temporary_password' => $temporaryPassword,
            ],
            message: 'Password reset successfully. Share the temporary password with the user via a secure channel.',
        );
    }

    private function generateTemporaryPassword(): string
    {
        $groups = [
            'ABCDEFGHJKLMNPQRSTUVWXYZ',
            'abcdefghijkmnopqrstuvwxyz',
            '23456789',
            '!@#$%^&*',
        ];

        $characters = [];
        foreach ($groups as $group) {
            $characters[] = $group[random_int(0, strlen($group) - 1)];
        }

        $pool = implode('', $groups);
        while (count($characters) < 14) {
            $characters[] = $pool[random_int(0, strlen($pool) - 1)];
        }

        for ($i = count($characters) - 1; $i > 0; $i--) {
            $j = random_int(0, $i);
            [$characters[$i], $characters[$j]] = [$characters[$j], $characters[$i]];
        }

        return implode('', $characters);
    }

    /**
     * @OA\Post(
     *   path="/api/v1/admin/users",
     *   summary="Create a new user",
     *   description="Creates a new user account with the specified role (user, manager, or admin). Admin-created users are pre-verified (email_verified_at is set). All user creation actions are logged in the admin audit trail.",
     *   tags={"Admin"},
     *   security={{"bearerAuth":{}}},
     *
     *   @OA\RequestBody(
     *     required=true,
     *     @OA\JsonContent(
     *       required={"name", "email", "password", "role"},
     *       @OA\Property(property="name", type="string", description="User's full name"),
     *       @OA\Property(property="email", type="string", format="email", description="User's email (must be unique)"),
     *       @OA\Property(property="password", type="string", format="password", description="User's password (min 6 characters)"),
     *       @OA\Property(property="phone", type="string", description="User's phone number", nullable=true),
     *       @OA\Property(property="role", type="string", enum={"user", "manager", "admin"}, description="User role")
     *     )
     *   ),
     *
     *   @OA\Response(
     *     response=201,
     *     description="User created successfully",
     *     @OA\JsonContent(
     *       @OA\Property(property="success", type="boolean", example=true),
     *       @OA\Property(property="user", ref="#/components/schemas/User")
     *     )
     *   ),
     *   @OA\Response(
     *     response=422,
     *     description="Validation error (email already exists, weak password, etc.)",
     *     @OA\JsonContent(ref="#/components/schemas/ErrorResponse")
     *   )
     * )
     */
    public function store(CreateUserRequest $request): JsonResponse
    {
        $data = $request->validated();

        // Optional "also create an employee record" block. Accountants have
        // no employee record by design, so the block is ignored for them
        // even if the client sends it.
        $employeeData = ($data['role'] !== 'accountant') ? ($data['employee'] ?? null) : null;

        // User + employee create together (or not at all).
        $user = DB::transaction(function () use ($data, $employeeData): User {
            $user = User::create([
                'id' => Str::uuid()->toString(),
                'name' => $data['name'],
                'email' => $data['email'],
                'password' => Hash::make($data['password']),
                'role' => $data['role'],
                'phone' => $data['phone'] ?? null,
                'email_verified_at' => now(), // Admin-created users are pre-verified
            ]);

            if ($employeeData !== null) {
                $this->employees->createForUser($user, $employeeData);
            }

            return $user;
        });

        // Audit log
        AdminAuditLog::log(
            'user.create',
            'User',
            $user->id,
            null,
            [
                'name' => $user->name,
                'email' => $user->email,
                'role' => $user->role,
                'employee_created' => $employeeData !== null,
            ],
            "User '{$user->name}' created by admin"
        );

        return $this->created(
            data: ['user' => $user->fresh(['employee'])],
            message: 'User created successfully',
        );
    }

    /**
     * @OA\Put(
     *   path="/api/v1/admin/users/{user}",
     *   summary="Update a user",
     *   description="Updates user information (name, email, phone). Admins cannot change their own role or suspend themselves. Email must be unique (excluding the current user). All updates are logged in the admin audit trail.",
     *   tags={"Admin"},
     *   security={{"bearerAuth":{}}},
     *
     *   @OA\Parameter(
     *     name="user",
     *     in="path",
     *     required=true,
     *     description="User UUID",
     *     @OA\Schema(type="string", format="uuid")
     *   ),
     *
     *   @OA\RequestBody(
     *     required=true,
     *     @OA\JsonContent(
     *       @OA\Property(property="name", type="string", description="User's full name"),
     *       @OA\Property(property="email", type="string", format="email", description="User's email (must be unique)"),
     *       @OA\Property(property="phone", type="string", description="User's phone number", nullable=true)
     *     )
     *   ),
     *
     *   @OA\Response(
     *     response=200,
     *     description="User updated successfully",
     *     @OA\JsonContent(
     *       @OA\Property(property="success", type="boolean", example=true),
     *       @OA\Property(property="user", ref="#/components/schemas/User")
     *     )
     *   ),
     *   @OA\Response(
     *     response=422,
     *     description="Validation error (email already exists)",
     *     @OA\JsonContent(ref="#/components/schemas/ErrorResponse")
     *   )
     * )
     */
    public function update(UpdateUserRequest $request, User $user): JsonResponse
    {
        $this->authorize('update', $user);

        $oldValues = [
            'name' => $user->name,
            'email' => $user->email,
            'phone' => $user->phone,
            'role' => $user->role,
        ];

        $validated = $request->validated();

        if ($user->is_primary && array_key_exists('role', $validated) && $validated['role'] !== 'admin') {
            return $this->error(
                code: 'PRIMARY_ADMIN_LOCKED',
                message: 'The primary admin cannot have their role changed.',
                status: 422,
            );
        }

        $user->update($validated);

        // Sync linked employee name/phone when those fields change.
        $employee = $user->employee;
        if ($employee) {
            $syncData = [];
            if (isset($validated['name'])) {
                $syncData['full_name_en'] = $validated['name'];
            }
            if (array_key_exists('phone', $validated)) {
                $syncData['phone'] = $validated['phone'];
            }
            if (! empty($syncData)) {
                $employee->update($syncData);
            }
        }

        // Audit log
        AdminAuditLog::log(
            'user.update',
            'User',
            $user->id,
            $oldValues,
            $validated,
            "User '{$user->name}' updated by admin"
        );

        return $this->success(
            data: ['user' => $user->fresh(['employee', 'employee.position'])],
            message: 'User updated successfully',
        );
    }

    /**
     * @OA\Delete(
     *   path="/api/v1/admin/users/{user}",
     *   summary="Delete a user (soft delete)",
     *   description="Soft deletes a user account by setting the deleted_at timestamp. The user is hidden from normal queries but data is preserved for audit and compliance. Admins cannot delete themselves. All deletion actions are logged in the admin audit trail.",
     *   tags={"Admin"},
     *   security={{"bearerAuth":{}}},
     *
     *   @OA\Parameter(
     *     name="user",
     *     in="path",
     *     required=true,
     *     description="User UUID to delete",
     *     @OA\Schema(type="string", format="uuid")
     *   ),
     *
     *   @OA\Response(
     *     response=200,
     *     description="User deleted successfully",
     *     @OA\JsonContent(
     *       @OA\Property(property="success", type="boolean", example=true),
     *       @OA\Property(property="data", type="null"),
     *       @OA\Property(property="message", type="string", example="User deleted successfully")
     *     )
     *   ),
     *   @OA\Response(
     *     response=403,
     *     description="User is not an admin or attempting to delete self",
     *     @OA\JsonContent(ref="#/components/schemas/ErrorResponse")
     *   )
     * )
     */
    public function destroy(User $user): JsonResponse
    {
        $this->authorize('delete', $user);

        // Cannot delete self
        if ($user->id === auth()->id()) {
            return $this->error(
                code: 'CANNOT_DELETE_SELF',
                message: 'You cannot delete yourself.',
                status: 403,
            );
        }

        $userName = $user->name;
        $userId = $user->id;

        DB::transaction(function () use ($user): void {
            // Detach any linked employee first. Deleting the user is a SOFT
            // delete, so the FK's nullOnDelete never fires — without this the
            // employee keeps pointing at the deleted user, and because
            // `employees.user_id` is UNIQUE that stale link blocks ever
            // giving the employee a new login. Unlinking keeps the HR record
            // in the directory while freeing it to be re-provisioned.
            $employee = $user->employee;
            if ($employee) {
                $employee->update(['user_id' => null]);
            }

            $user->delete();
        });

        // Audit log
        AdminAuditLog::log(
            'user.delete',
            'User',
            $userId,
            [
                'name' => $userName,
                'email' => $user->email,
                'role' => $user->role,
            ],
            ['deleted_at' => now()->toIso8601String()],
            "User '{$userName}' deleted by admin"
        );

        return $this->success(
            data: null,
            message: 'User deleted successfully',
        );
    }

    /**
     * POST /api/v1/admin/users/{user}/impersonate
     *
     * Issue a JWT for the target user so the admin can browse the app
     * as them. The frontend stores the admin's original token before
     * switching and shows a banner with a "back to admin" link.
     *
     * Cannot impersonate yourself (pointless) or a suspended user.
     */
    public function impersonate(User $user): JsonResponse
    {
        // Only admins can impersonate.
        if (! auth()->user()->isAdmin()) {
            return $this->error(
                code: 'FORBIDDEN',
                message: 'Only admins can impersonate other users.',
                status: 403,
            );
        }

        // Cannot impersonate self.
        if ($user->id === auth()->id()) {
            return $this->error(
                code: 'CANNOT_IMPERSONATE_SELF',
                message: 'You cannot impersonate yourself.',
                status: 422,
            );
        }

        // Cannot impersonate a suspended user.
        if ($user->suspended_at !== null) {
            return $this->error(
                code: 'USER_SUSPENDED',
                message: 'Cannot impersonate a suspended user.',
                status: 422,
            );
        }

        // Issue a token for the target user.
        $token = JWTAuth::fromUser($user);

        // Audit log — wrapped in try/catch because the admin_audit_logs
        // table has a schema mismatch (integer PK vs UUID model) that
        // predates the impersonation feature. Impersonation should not
        // fail because of an unrelated audit log issue.
        try {
            AdminAuditLog::log(
                'user.impersonate',
                'User',
                $user->id,
                ['admin_id' => auth()->id(), 'admin_name' => auth()->user()->name],
                ['target_name' => $user->name, 'target_role' => $user->role],
                "Admin '" . auth()->user()->name . "' started impersonating '{$user->name}'"
            );
        } catch (\Throwable $e) {
            Log::warning('Impersonation audit log failed: ' . $e->getMessage());
        }

        return $this->success(
            data: [
                'token' => $token,
                'expires_in' => config('jwt.ttl') * 60,
                'user' => [
                    'id' => $user->id,
                    'name' => $user->name,
                    'email' => $user->email,
                    'role' => $user->role,
                ],
            ],
            message: "Now impersonating {$user->name}.",
        );
    }
}
