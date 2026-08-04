<?php

namespace App\Http\Requests\Auth;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rules\Password;

/**
 * Student self-registration through a teacher's invite link.
 *
 * Extends the plain FormRequest — not BaseFormRequest — so failures render through
 * bootstrap/app.php as {message, errors}, which is the shape the SPA's
 * extractFieldErrors() reads. BaseFormRequest emits error.details instead and would
 * leave every inline field error blank.
 *
 * Area, department and school are deliberately absent: they are inherited from the
 * teacher who owns the code, which is what keeps the same-area assignment rule true.
 */
class RegisterStudentRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'invite_code' => 'required|string|max:12',
            'name'        => 'required|string|max:200',
            'email'       => 'required|email|max:255|unique:users,email',
            'password'    => ['required', 'confirmed', Password::min(8)],
        ];
    }

    public function attributes(): array
    {
        return [
            'invite_code' => 'رابط الدعوة',
            'name'        => 'الاسم',
            'email'       => 'البريد الإلكتروني',
            'password'    => 'كلمة المرور',
        ];
    }

    public function messages(): array
    {
        return [
            'required'           => 'حقل :attribute مطلوب.',
            'email.email'        => 'يرجى إدخال بريد إلكتروني صحيح.',
            'email.unique'       => 'هذا البريد الإلكتروني مسجّل بالفعل. إذا كان لديك حساب، سجّل الدخول — ونقلك إلى ميسر آخر يتم من خلال الإدارة.',
            'password.min'       => 'يجب أن تكون كلمة المرور 8 أحرف على الأقل.',
            'password.confirmed' => 'كلمتا المرور غير متطابقتين.',
            'max'                => 'حقل :attribute أطول من الحد المسموح.',
        ];
    }
}
