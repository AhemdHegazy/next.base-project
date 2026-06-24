<?php

namespace App\Http\Requests\ProjectAttachment;

use Illuminate\Foundation\Http\FormRequest;

class RequestAttachmentDeletionRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'reason' => ['required', 'string', 'max:1000'],
        ];
    }

    public function messages(): array
    {
        return [
            'reason.required' => 'A reason for the deletion request is required.',
            'reason.max' => 'The reason may not be longer than 1000 characters.',
        ];
    }
}
