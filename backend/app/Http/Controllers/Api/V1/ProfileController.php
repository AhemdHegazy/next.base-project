<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Profile\ChangePasswordRequest;
use App\Http\Requests\Profile\UpdateProfileRequest;
use App\Http\Resources\EmployeeResource;
use App\Http\Resources\UserResource;
use App\Services\ProfileService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Self-service profile — the authenticated user editing their OWN
 * account. Distinct from Admin\UserController (which manages OTHER users,
 * admin-only) and AuthController's OTP reset (unauthenticated).
 *
 * Every role (admin, manager, user, accountant) may call these. The
 * "resource" is always `$request->user()`, so there is no policy — a user
 * is inherently authorized to edit itself. WHAT they may change is pinned
 * down by the FormRequest whitelist (never role / salary / status), so a
 * thin controller is safe here.
 */
class ProfileController extends Controller
{
    public function __construct(
        private readonly ProfileService $profiles,
    ) {
    }

    /**
     * PATCH /api/v1/auth/profile
     *
     * Returns the refreshed user in the same `{ user: {...} }` envelope as
     * GET /auth/me so the frontend can reuse its session-reload path.
     */
    public function update(UpdateProfileRequest $request): JsonResponse
    {
        $user = $this->profiles->updateProfile($request->user(), $request->validated());

        return $this->success(
            data: ['user' => new UserResource($user)],
            message: 'Profile updated successfully.',
        );
    }

    /**
     * POST /api/v1/auth/profile/avatar — multipart body, single `image`
     * field. Mirrors EmployeeController::uploadAvatar's validation.
     */
    public function uploadAvatar(Request $request): JsonResponse
    {
        $request->validate([
            'image' => ['required', 'image', 'mimes:jpg,jpeg,png,webp', 'max:4096'],
        ]);

        $user = $this->profiles->updateAvatar($request->user(), $request->file('image'));

        return $this->success(
            data: ['user' => new UserResource($user)],
            message: 'Avatar updated successfully.',
        );
    }

    /**
     * DELETE /api/v1/auth/profile/avatar
     */
    public function deleteAvatar(Request $request): JsonResponse
    {
        $user = $this->profiles->deleteAvatar($request->user());

        return $this->success(
            data: ['user' => new UserResource($user)],
            message: 'Avatar removed.',
        );
    }

    /**
     * POST /api/v1/auth/profile/id-image — upload or replace the caller's
     * own national-ID card image (front or back). Requires a linked employee
     * record; mirrors EmployeeController::uploadIdImage storage rules.
     */
    public function uploadIdImage(Request $request): JsonResponse
    {
        $employee = $request->user()?->employee;

        if (! $employee) {
            return $this->error(
                code: 'EMPLOYEE_NOT_PROVISIONED',
                message: 'Your user account is not linked to an employee record. Ask HR to provision one.',
                status: 404,
            );
        }

        $validated = $request->validate([
            'side' => ['required', 'in:front,back'],
            'image' => ['required', 'image', 'mimes:jpg,jpeg,png,webp', 'max:4096'],
        ]);

        $employee = $this->profiles->updateIdImage(
            $request->user(),
            $request->file('image'),
            $validated['side'],
        );

        return $this->success(
            data: ['employee' => new EmployeeResource($employee)],
            message: 'ID image uploaded successfully.',
        );
    }

    /**
     * DELETE /api/v1/auth/profile/id-image?side=front|back
     */
    public function deleteIdImage(Request $request): JsonResponse
    {
        $employee = $request->user()?->employee;

        if (! $employee) {
            return $this->error(
                code: 'EMPLOYEE_NOT_PROVISIONED',
                message: 'Your user account is not linked to an employee record. Ask HR to provision one.',
                status: 404,
            );
        }

        $side = $request->validate(['side' => ['required', 'in:front,back']])['side'];

        $employee = $this->profiles->deleteIdImage($request->user(), $side);

        return $this->success(
            data: ['employee' => new EmployeeResource($employee)],
            message: 'ID image removed.',
        );
    }

    /**
     * POST /api/v1/auth/change-password
     */
    public function changePassword(ChangePasswordRequest $request): JsonResponse
    {
        $ok = $this->profiles->changePassword(
            $request->user(),
            $request->input('current_password'),
            $request->input('password'),
        );

        if (! $ok) {
            return $this->error(
                code: 'INVALID_CURRENT_PASSWORD',
                message: 'The current password you entered is incorrect.',
                details: ['current_password' => ['The current password is incorrect.']],
                status: 422,
            );
        }

        return $this->success(
            data: null,
            message: 'Password changed successfully.',
        );
    }
}
