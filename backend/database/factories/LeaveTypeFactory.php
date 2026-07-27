<?php

namespace Database\Factories;

use App\Models\LeaveType;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<LeaveType>
 */
class LeaveTypeFactory extends Factory
{
    protected $model = LeaveType::class;

    public function definition(): array
    {
        return [
            'code' => fake()->unique()->lexify('type-????'),
            'name_en' => ucfirst(fake()->unique()->words(2, true)).' Leave',
            'name_ar' => null,
            'description' => fake()->sentence(),
            'is_paid' => true,
            'requires_attachment' => false,
            'allow_half_day' => true,
            'allow_negative_balance' => false,
            'deduct_from_balance' => true,
            'default_days_per_year' => 21,
            'color' => '#2563eb',
            'is_active' => true,
            'sort_order' => 0,
        ];
    }

    public function inactive(): static
    {
        return $this->state(fn () => ['is_active' => false]);
    }

    public function requiresAttachment(): static
    {
        return $this->state(fn () => ['requires_attachment' => true]);
    }

    public function nonDeducting(): static
    {
        return $this->state(fn () => [
            'is_paid' => false,
            'deduct_from_balance' => false,
            'default_days_per_year' => null,
        ]);
    }

    public function allowsNegative(): static
    {
        return $this->state(fn () => ['allow_negative_balance' => true]);
    }
}
