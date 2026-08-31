<?php

namespace App\Http\Requests\ProjectAttachment;

use App\Models\Project;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

class UpdateAttachmentViewersRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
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
}
