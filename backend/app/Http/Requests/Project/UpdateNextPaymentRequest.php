<?php

namespace App\Http\Requests\Project;

use Illuminate\Foundation\Http\FormRequest;

/**
 * PATCH /api/v1/projects/{project}/next-payment
 *
 * Both fields are nullable but must be set or cleared together — a
 * project can't have a date without a value or vice versa. Changing
 * only the value (without the date) does NOT clear `alert_sent_at`
 * so the daily command won't re-send; only a date change resets it.
 */
class UpdateNextPaymentRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'next_payment_date' => ['nullable', 'date', 'after_or_equal:today'],
            'next_payment_value_piasters' => ['nullable', 'integer', 'min:1'],
        ];
    }

    public function withValidator($validator): void
    {
        $validator->after(function ($validator) {
            $date = $this->input('next_payment_date');
            $value = $this->input('next_payment_value_piasters');

            $dateSet = filled($date);
            $valueSet = filled($value);

            if ($dateSet !== $valueSet) {
                $validator->errors()->add(
                    'next_payment_date',
                    'Both next payment date and value must be set together, or both cleared.'
                );
            }
        });
    }

    public function messages(): array
    {
        return [
            'next_payment_date.after_or_equal' => 'The next payment date must be today or later.',
            'next_payment_value_piasters.min' => 'The next payment value must be at least 1 piaster.',
        ];
    }
}
