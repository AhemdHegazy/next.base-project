<?php

namespace Database\Factories;

use App\Models\TaskStatus;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<TaskStatus>
 */
class TaskStatusFactory extends Factory
{
    protected $model = TaskStatus::class;

    public function definition(): array
    {
        return [
            'name'                  => fake()->unique()->randomElement(['To Do', 'In Progress', 'Review', 'Submitted', 'Done']),
            'color'                 => '#6b7280',
            'order'                 => fake()->numberBetween(1, 10),
            'is_default'            => false,
            'is_terminal'           => false,
            'shows_overdue_badge'   => true,
            'requires_responsible'  => true,
            'requires_accountable'  => false,
            'requires_consulted'    => false,
            'requires_informed'     => false,
            'requires_due_date'     => false,
        ];
    }

    public function default(): static
    {
        return $this->state(['is_default' => true]);
    }

    public function terminal(): static
    {
        return $this->state([
            'is_terminal'         => true,
            'shows_overdue_badge' => false,
        ]);
    }
}
