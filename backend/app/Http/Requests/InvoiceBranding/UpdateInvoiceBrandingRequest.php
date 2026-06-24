<?php

namespace App\Http\Requests\InvoiceBranding;

use Illuminate\Foundation\Http\FormRequest;

class UpdateInvoiceBrandingRequest extends FormRequest
{
    public function authorize(): bool
    {
        $user = $this->user();

        return $user !== null && ($user->isAdmin() || $user->isAccountant());
    }

    public function rules(): array
    {
        return [
            'signature_html' => ['nullable', 'string', 'max:5000'],
            'footer_html' => ['nullable', 'string', 'max:5000'],
        ];
    }
}
