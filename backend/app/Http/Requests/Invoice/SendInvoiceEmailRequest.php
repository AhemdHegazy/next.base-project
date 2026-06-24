<?php

namespace App\Http\Requests\Invoice;

use Illuminate\Foundation\Http\FormRequest;

class SendInvoiceEmailRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('email', $this->route('invoice')) ?? false;
    }

    public function rules(): array
    {
        return [
            'to' => ['required', 'email:rfc'],
            'cc' => ['nullable', 'array', 'max:10'],
            'cc.*' => ['email:rfc'],
            'subject' => ['required', 'string', 'max:255'],
            'body' => ['required', 'string', 'max:10000'],
        ];
    }
}
