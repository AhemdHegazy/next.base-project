<?php

namespace Database\Factories;

use App\Models\ProjectStatus;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<ProjectStatus>
 */
class ProjectStatusFactory extends Factory
{
    protected $model = ProjectStatus::class;

    public function definition(): array
    {
        return [
            'name'        => fake()->unique()->randomElement(['Active', 'On Hold', 'Completed', 'Archived', 'Draft']),
            'color'       => '#6b7280',
            'order'       => fake()->numberBetween(1, 10),
            'is_default'  => false,
            'is_terminal' => false,
        ];
    }

    public function default(): static
    {
        return $this->state(['is_default' => true]);
    }

    public function terminal(): static
    {
        return $this->state(['is_terminal' => true]);
    }
}
