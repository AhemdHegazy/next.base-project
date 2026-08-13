<?php

namespace App\Http\Requests\Teacher;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rules\Password;

/**
 * Teachers create students with credentials they hand off manually.
 * Area / department / school / role are forced from the teacher — never from the client.
 */
class StoreTeacherStudentRequest extends FormRequest
{
    public function authorize(): bool
    {
        $user = $this->user();

        return $user?->role === 'teacher'
            && (bool) $user->school_id
            && (bool) $user->area_id;
    }

    public function rules(): array
    {
        return [
            'name'                  => 'required|string|max:200',
            'email'                 => 'required|email|max:255|unique:users,email',
            'password'              => ['required', 'confirmed', Password::min(8)],
            'phone'                 => 'nullable|string|max:20',
        ];
    }

    public function attributes(): array
    {
        return [
            'name'                  => 'الاسم',
            'email'                 => 'البريد الإلكتروني',
            'password'              => 'كلمة المرور',
            'password_confirmation' => 'تأكيد كلمة المرور',
            'phone'                 => 'رقم الهاتف',
        ];
    }

    public function messages(): array
    {
        return [
            'required'           => 'حقل :attribute مطلوب.',
            'email.email'        => 'يرجى إدخال بريد إلكتروني صحيح.',
            'email.unique'       => 'هذا البريد الإلكتروني مسجّل بالفعل.',
            'password.min'       => 'يجب أن تكون كلمة المرور 8 أحرف على الأقل.',
            'password.confirmed' => 'كلمتا المرور غير متطابقتين.',
        ];
    }
}
