<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;

class UpdateSiteSettingsRequest extends FormRequest
{
    public function authorize(): bool { return true; }

    public function rules(): array
    {
        return [
            'english_fields_enabled'              => 'sometimes|boolean',
            'teacher_registration_auto_approve'   => 'sometimes|boolean',
            'manager_registration_auto_approve'   => 'sometimes|boolean',

            'contact_email'            => 'nullable|email|max:255',
            'contact_email_visible'    => 'sometimes|boolean',

            'contact_location_ar'      => 'nullable|string|max:255',
            'contact_location_en'      => 'nullable|string|max:255',
            // Any map provider works — the footer just opens it in a new tab.
            'contact_location_url'     => 'nullable|url|max:2048',
            'contact_location_visible' => 'sometimes|boolean',

            // Kept loose on purpose: admins paste numbers with spaces, dashes
            // and a leading +. The frontend strips separators for the tel: link.
            'contact_phone'            => 'nullable|string|max:32|regex:/^[0-9+\-\s()]+$/',
            'contact_phone_visible'    => 'sometimes|boolean',

            // wa.me only accepts digits, so store it that way.
            'contact_whatsapp'         => 'nullable|string|max:20|regex:/^[0-9]+$/',
            'contact_whatsapp_visible' => 'sometimes|boolean',

            'social_x_url'             => 'nullable|url|max:255',
            'social_x_visible'         => 'sometimes|boolean',
            'social_instagram_url'     => 'nullable|url|max:255',
            'social_instagram_visible' => 'sometimes|boolean',
            'social_linkedin_url'      => 'nullable|url|max:255',
            'social_linkedin_visible'  => 'sometimes|boolean',
            'social_youtube_url'       => 'nullable|url|max:255',
            'social_youtube_visible'   => 'sometimes|boolean',
        ];
    }

    public function attributes(): array
    {
        return [
            'contact_email'        => 'البريد الإلكتروني',
            'contact_location_ar'  => 'الموقع',
            'contact_location_url' => 'رابط الموقع على الخريطة',
            'contact_phone'        => 'رقم الهاتف',
            'contact_whatsapp'     => 'رقم الواتساب',
            'social_x_url'         => 'رابط X',
            'social_instagram_url' => 'رابط إنستغرام',
            'social_linkedin_url'  => 'رابط لينكدإن',
            'social_youtube_url'   => 'رابط يوتيوب',
        ];
    }

    public function messages(): array
    {
        return [
            'contact_whatsapp.regex' => 'رقم الواتساب يجب أن يحتوي على أرقام فقط بصيغة دولية (مثال: 966500000000).',
            'contact_phone.regex'    => 'رقم الهاتف يحتوي على رموز غير مسموح بها.',
        ];
    }
}
