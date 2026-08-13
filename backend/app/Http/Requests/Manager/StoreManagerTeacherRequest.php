<?php

namespace App\Http\Requests\Manager;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password;

/**
 * Managers may create teachers only inside their own department.
 * area_id / department_id / role are forced in the controller — never trusted from the client.
 */
class StoreManagerTeacherRequest extends FormRequest
{
    public function authorize(): bool
    {
        $user = $this->user();

        return $user?->role === 'manager' && (bool) $user->department_id;
    }

    public function rules(): array
    {
        $deptId = $this->user()->department_id;

        return [
            'name'      => 'required|string|max:200',
            'email'     => 'required|email|unique:users,email',
            'password'  => ['required', Password::min(8)],
            'phone'     => 'nullable|string|max:20',
            'address'   => 'required|string|max:500',
            'school_id' => [
                'required',
                'integer',
                Rule::exists('schools', 'id')->where(fn ($q) => $q->where('department_id', $deptId)),
            ],
        ];
    }

    public function attributes(): array
    {
        return [
            'name'      => 'الاسم',
            'email'     => 'البريد الإلكتروني',
            'password'  => 'كلمة المرور',
            'phone'     => 'الهاتف',
            'address'   => 'العنوان',
            'school_id' => 'المدرسة',
        ];
    }
}
