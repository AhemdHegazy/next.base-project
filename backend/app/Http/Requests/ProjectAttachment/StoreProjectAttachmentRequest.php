<?php

namespace App\Http\Requests\ProjectAttachment;

use App\Enums\ProjectAttachmentType;
use App\Models\Project;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rules\Enum;
use Illuminate\Validation\Validator;

class StoreProjectAttachmentRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        if (! $this->exists('visible_to_user_ids')) {
            $project = $this->route('project');
            if ($project instanceof Project) {
                $this->merge(['visible_to_user_ids' => $project->eligibleFileViewerUserIds()]);
            }

            return;
        }

        $raw = $this->input('visible_to_user_ids');
        if (! is_array($raw)) {
            $raw = ($raw === null || $raw === '') ? [] : [$raw];
        }

        $ids = [];
        foreach ($raw as $id) {
            if (is_string($id) && $id !== '') {
                $ids[] = $id;
            }
        }

        $this->merge(['visible_to_user_ids' => array_values(array_unique($ids))]);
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
            'visible_to_user_ids' => ['present', 'array'],
            'visible_to_user_ids.*' => ['required', 'uuid', 'distinct'],
        ];
    }

    public function withValidator(Validator $validator): void
    {
        $validator->after(function (Validator $v): void {
            $project = $this->route('project');
            if (! $project instanceof Project) {
                return;
            }

            $ids = $this->input('visible_to_user_ids', []);
            if (! is_array($ids)) {
                return;
            }

            $allowed = $project->eligibleFileViewerUserIds();
            $unknown = array_diff($ids, $allowed);
            if ($unknown !== []) {
                $v->errors()->add(
                    'visible_to_user_ids',
                    'Each person must be a manager or accountant assigned to this project.',
                );
            }
        });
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
