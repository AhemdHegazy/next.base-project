<?php

namespace App\Http\Requests\Auth;

use App\Models\Department;
use App\Models\School;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rules\Password;
use Illuminate\Validation\Validator;

/**
 * Public self-registration for staff (ميسر / منسق).
 *
 * Extends the plain FormRequest — not BaseFormRequest — so failures render through
 * bootstrap/app.php as {message, errors}, which is the shape the SPA's
 * extractFieldErrors() reads. BaseFormRequest emits error.details instead and would
 * leave every inline field error blank.
 *
 * Students and admins are deliberately not registerable here: students are enrolled
 * by an admin/import, and admin accounts must never be self-created.
 */
class RegisterStaffRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'name'     => 'required|string|max:200',
            'email'    => 'required|email|max:255|unique:users,email',
            'password' => ['required', 'confirmed', Password::min(8)],
            'phone'    => 'nullable|string|max:20',
            'role'     => 'required|in:teacher,manager',

            'area_id' => 'required|integer|exists:areas,id',

            // Required for BOTH roles. A manager without department_id is silently
            // non-functional: every manager-scoped controller keys off
            // request()->user()->department_id and returns an empty payload when null.
            'department_id' => 'required|integer|exists:departments,id',

            // A teacher is surfaced to their manager via the school's department, so a
            // teacher with no school is invisible to their manager even with a
            // department set. Managers are not attached to a single school.
            'school_id' => 'required_if:role,teacher|nullable|integer|exists:schools,id',

            // Optional at sign-up: the registration form no longer asks for it, and a
            // teacher sets it later from their profile. The rule is kept so a caller
            // that does supply one is still validated.
            'address'   => 'nullable|string|max:500',
        ];
    }

    /**
     * Reject combinations that pass the per-field `exists` checks but would place the
     * user in an inconsistent branch of the Area → Department → School hierarchy.
     */
    public function withValidator(Validator $validator): void
    {
        $validator->after(function (Validator $validator) {
            if ($validator->errors()->isNotEmpty()) {
                return;
            }

            $department = Department::find($this->input('department_id'));

            if ($department && (int) $department->area_id !== (int) $this->input('area_id')) {
                $validator->errors()->add('department_id', 'الإدارة التعليمية المختارة لا تتبع المنطقة المحددة.');

                return;
            }

            if ($this->input('role') !== 'teacher' || ! $this->filled('school_id')) {
                return;
            }

            $school = School::find($this->input('school_id'));

            if ($school && (int) $school->department_id !== (int) $this->input('department_id')) {
                $validator->errors()->add('school_id', 'المدرسة المختارة لا تتبع الإدارة التعليمية المحددة.');
            }
        });
    }

    public function attributes(): array
    {
        return [
            'name'          => 'الاسم',
            'email'         => 'البريد الإلكتروني',
            'password'      => 'كلمة المرور',
            'phone'         => 'رقم الهاتف',
            'role'          => 'نوع الحساب',
            'area_id'       => 'المنطقة',
            'department_id' => 'الإدارة التعليمية',
            'school_id'     => 'المدرسة',
            'address'       => 'العنوان',
        ];
    }

    public function messages(): array
    {
        return [
            'required'          => 'حقل :attribute مطلوب.',
            'required_if'       => 'حقل :attribute مطلوب.',
            'email.email'       => 'يرجى إدخال بريد إلكتروني صحيح.',
            'email.unique'      => 'هذا البريد الإلكتروني مسجّل بالفعل.',
            'password.min'      => 'يجب أن تكون كلمة المرور 8 أحرف على الأقل.',
            'password.confirmed' => 'كلمتا المرور غير متطابقتين.',
            'role.in'           => 'نوع الحساب غير صالح.',
            'exists'            => 'القيمة المختارة في حقل :attribute غير صالحة.',
            'max'               => 'حقل :attribute أطول من الحد المسموح.',
        ];
    }
}
