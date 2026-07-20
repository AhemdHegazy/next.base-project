<?php

namespace App\Http\Controllers\Api\Student;

use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponse;
use App\Jobs\CheckPassportEligibility;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rules\Password as PasswordRule;
use Illuminate\Support\Facades\Hash;

class ProfileController extends Controller
{
    use ApiResponse;

    private function serialize(\App\Models\User $user): array
    {
        return [
            'id'            => $user->id,
            'name'          => $user->name,
            'email'         => $user->email,
            'phone'         => $user->phone,
            'area_id'       => $user->area_id,
            'district_id'   => $user->district_id,
            'department_id' => $user->department_id,
            'school_id'     => $user->school_id,
            'school_name'   => $user->school?->name_ar,
            'role'          => $user->role,
        ];
    }

    public function show(Request $request): JsonResponse
    {
        return $this->successResponse($this->serialize($request->user()));
    }

    public function update(Request $request): JsonResponse
    {
        $user = $request->user();

        $data = $request->validate([
            'name'             => 'sometimes|string|max:255',
            'phone'            => 'sometimes|nullable|string|max:20',
            'area_id'          => 'sometimes|nullable|integer|exists:areas,id',
            'district_id'      => 'sometimes|nullable|integer|exists:districts,id',
            'department_id'    => 'sometimes|nullable|integer|exists:departments,id',
            'school_id'        => 'sometimes|nullable|integer|exists:schools,id',
            'current_password' => 'required_with:password|string',
            'password'         => ['sometimes', 'confirmed', PasswordRule::min(8)],
        ]);

        if (isset($data['password'])) {
            if (! Hash::check($data['current_password'], $user->password)) {
                return $this->errorResponse('كلمة المرور الحالية غير صحيحة', 'INVALID_PASSWORD', null, 422);
            }
            $data['password'] = Hash::make($data['password']);
        }

        unset($data['current_password'], $data['password_confirmation']);

        $user->update($data);

        // Completing/changing the location may fill the passport's school/city — a
        // passport is regenerated with the corrected fields (or issued now that the
        // profile is complete). Cheap: the job no-ops if not yet eligible.
        if ($user->role === 'student' && $user->wasChanged(['school_id', 'department_id', 'area_id'])) {
            CheckPassportEligibility::dispatch($user->id);
        }

        return $this->successResponse($this->serialize($user->fresh()), 'تم تحديث الملف الشخصي بنجاح');
    }
}
