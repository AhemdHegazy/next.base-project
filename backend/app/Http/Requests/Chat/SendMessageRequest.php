<?php

namespace App\Http\Requests\Chat;

use Illuminate\Contracts\Validation\Validator;
use Illuminate\Foundation\Http\FormRequest;

/**
 * Extends the plain FormRequest on purpose: the frontend's `extractFieldErrors`
 * reads Laravel's stock 422 body (`{message, errors}`), not the envelope that
 * BaseFormRequest emits.
 */
class SendMessageRequest extends FormRequest
{
    /** The controller does the real check — ChatService::conversationFor() aborts 403 on an unassigned pair. */
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'type' => ['required', 'in:text,image,file,voice'],
            'body' => ['nullable', 'string', 'max:5000', 'required_without:attachment'],
            'attachment' => ['nullable', 'file', 'max:25600', 'required_without:body'], // 25 MB ceiling
            'duration_seconds' => ['nullable', 'integer', 'min:1', 'max:600'],          // voice ≤ 10 min
        ];
    }

    public function withValidator(Validator $validator): void
    {
        // Type-specific attachment rules so an "image" can't smuggle an executable.
        $validator->sometimes('attachment', ['image', 'max:8192'], fn ($i) => $i->type === 'image');
        // `mimetypes` matches the *sniffed* type, not the browser's Content-Type. An
        // audio-only WebM/MP4 from MediaRecorder is byte-identical at the container
        // level to a video one, so finfo reports video/webm (Chrome) and video/mp4
        // (Safari, isom brand). Both must be allowed or no voice note ever validates.
        $validator->sometimes(
            'attachment',
            [
                'mimetypes:audio/webm,audio/ogg,audio/mpeg,audio/mp4,audio/x-m4a,audio/wav,'
                    .'audio/x-wav,video/webm,video/ogg,video/mp4',
                'max:25600',
            ],
            fn ($i) => $i->type === 'voice'
        );
    }

    public function messages(): array
    {
        return [
            'body.required_without' => 'اكتب رسالة أو أرفق ملفًا',
            'attachment.required_without' => 'اكتب رسالة أو أرفق ملفًا',
            'attachment.max' => 'حجم الملف يتجاوز الحد المسموح به',
            'attachment.image' => 'الملف ليس صورة صالحة',
            'attachment.mimetypes' => 'صيغة التسجيل الصوتي غير مدعومة',
        ];
    }
}
