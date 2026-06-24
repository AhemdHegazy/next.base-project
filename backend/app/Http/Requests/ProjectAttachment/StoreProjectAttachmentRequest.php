<?php

namespace App\Http\Requests\ProjectAttachment;

use App\Enums\ProjectAttachmentType;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rules\Enum;

class StoreProjectAttachmentRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'file' => [
                'required',
                'file',
                'max:25600',
                'mimes:pdf,png,jpg,jpeg,webp,doc,docx,xls,xlsx,dwg,zip',
            ],
            'file_type' => [
                'required',
                new Enum(ProjectAttachmentType::class),
            ],
        ];
    }

    public function messages(): array
    {
        return [
            'file.required' => 'A file is required.',
            'file.max' => 'The file may not be larger than 25 MB.',
            'file.mimes' => 'The file must be a PDF, image, Office document, DWG, or ZIP.',
            'file_type.required' => 'A file type is required.',
        ];
    }
}
