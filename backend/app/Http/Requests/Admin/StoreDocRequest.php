<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;

/**
 * Extends FormRequest directly, not BaseFormRequest — the latter emits a
 * `{success:false, error:{details}}` body on 422, which the frontend's
 * extractFieldErrors() cannot read.
 *
 * `blocks` is deliberately validated only as an array here; its contents go
 * through App\Domain\Docs\DocBlocksValidator, which reports per-block paths.
 */
class StoreDocRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'section_id' => 'nullable|integer|exists:doc_sections,id',
            'slug' => 'nullable|string|max:160',
            'title_ar' => 'required|string|max:255',
            'summary_ar' => 'nullable|string|max:2000',
            'blocks' => 'nullable|array',
            'order' => 'sometimes|integer|min:0',
            'is_published' => 'sometimes|boolean',
            'visible_to_public' => 'sometimes|boolean',
            'visible_to_students' => 'sometimes|boolean',
            'visible_to_teachers' => 'sometimes|boolean',
            'visible_to_managers' => 'sometimes|boolean',
            'tag_ids' => 'sometimes|array',
            'tag_ids.*' => 'integer|exists:doc_tags,id',
        ];
    }

    public function attributes(): array
    {
        return [
            'title_ar' => 'العنوان',
            'summary_ar' => 'الملخص',
            'section_id' => 'القسم',
            'blocks' => 'المحتوى',
            'tag_ids' => 'الوسوم',
        ];
    }
}
