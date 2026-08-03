<?php

namespace App\Http\Controllers\Api\Teacher;

use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rules\Password as PasswordRule;

class ProfileController extends Controller
{
    use ApiResponse;

    private function serialize(\App\Models\User $user): array
    {
        return [
            'id'         => $user->id,
            'name'       => $user->name,
            'email'      => $user->email,
            'phone'      => $user->phone,
            // Collected here rather than at registration, which only asks for what an
            // account needs to exist.
            'address'    => $user->address,
            'role'       => $user->role,
            'area_id'    => $user->area_id,
            'area'       => $user->area ? ['id' => $user->area->id, 'name_ar' => $user->area->name_ar] : null,
            'department_id' => $user->department_id,
            'department' => $user->department ? ['id' => $user->department->id, 'name_ar' => $user->department->name_ar] : null,
            'school_id'  => $user->school_id,
            'school'     => $user->school ? ['id' => $user->school->id, 'name_ar' => $user->school->name_ar] : null,
        ];
    }

    public function show(Request $request): JsonResponse
    {
        $user = $request->user()->load('area', 'department', 'school');
        return $this->successResponse($this->serialize($user));
    }

    public function update(Request $request): JsonResponse
    {
        $user = $request->user();

        $data = $request->validate([
            'name'             => 'sometimes|string|max:255',
            'phone'            => 'sometimes|nullable|string|max:20',
            // Same cap as RegisterStaffRequest so the two cannot disagree.
            'address'          => 'sometimes|nullable|string|max:500',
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

        return $this->successResponse($this->serialize($user->fresh()->load('area', 'department', 'school')), 'تم تحديث الملف الشخصي بنجاح');
    }
}
