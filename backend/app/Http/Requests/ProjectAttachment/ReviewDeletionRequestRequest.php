<?php

namespace App\Http\Requests\ProjectAttachment;

use Illuminate\Foundation\Http\FormRequest;

class ReviewDeletionRequestRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'review_note' => ['nullable', 'string', 'max:1000'],
        ];
    }

    public function messages(): array
    {
        return [
            'review_note.max' => 'The review note may not be longer than 1000 characters.',
        ];
    }
}
