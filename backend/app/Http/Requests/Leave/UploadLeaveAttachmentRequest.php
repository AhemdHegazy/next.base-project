<?php

namespace App\Http\Requests\Leave;

use App\Http\Requests\BaseFormRequest;
use App\Models\LeaveRequest;

/**
 * Upload / replace the supporting document while the request is still
 * editable. Same size + mime policy as the initial submission.
 */
class UploadLeaveAttachmentRequest extends BaseFormRequest
{
    public function authorize(): bool
    {
        $leaveRequest = $this->route('leaveRequest');

        return $leaveRequest instanceof LeaveRequest
            && ($this->user()?->can('manageAttachment', $leaveRequest) ?? false);
    }

    public function rules(): array
    {
        return [
            'attachment' => ['required', 'file', 'max:10240', 'mimes:pdf,png,jpg,jpeg,webp'],
        ];
    }

    public function messages(): array
    {
        return [
            'attachment.max' => 'The attachment may not be larger than 10 MB.',
            'attachment.mimes' => 'Allowed file types: pdf, png, jpg, jpeg, webp.',
        ];
    }
}
