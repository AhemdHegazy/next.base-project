<?php

namespace App\Http\Requests\Admin;

use App\Http\Requests\BaseFormRequest;

class UploadActivityVisualBackgroundRequest extends BaseFormRequest
{
    public function rules(): array
    {
        return [
            'page_key' => ['nullable', 'string', 'max:80', 'regex:/^[A-Za-z0-9_-]+$/'],
            'background_image' => [
                'required',
                'file',
                'image',
                'mimes:jpg,jpeg,png,webp',
                'max:6144',
                'dimensions:min_width=800,min_height=450,max_width=6000,max_height=4000',
            ],
        ];
    }

    public function messages(): array
    {
        return [
            'background_image.image' => 'The background must be a valid image file.',
            'background_image.mimes' => 'The background must be a WebP, PNG, or JPEG image.',
            'background_image.max' => 'The background image must not exceed 6 MB.',
            'background_image.dimensions' => 'The background image dimensions must be between 800x450 and 6000x4000.',
        ];
    }
}
