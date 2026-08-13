<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;

class UpdateDocRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'section_id' => 'sometimes|nullable|integer|exists:doc_sections,id',
            'slug' => 'sometimes|nullable|string|max:160',
            'title_ar' => 'sometimes|required|string|max:255',
            'summary_ar' => 'sometimes|nullable|string|max:2000',
            'blocks' => 'sometimes|nullable|array',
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
