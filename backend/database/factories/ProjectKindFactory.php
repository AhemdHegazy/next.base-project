<?php

namespace Database\Factories;

use App\Models\ProjectKind;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<ProjectKind>
 */
class ProjectKindFactory extends Factory
{
    protected $model = ProjectKind::class;

    public function definition(): array
    {
        return [
            'code' => fake()->unique()->regexify('[A-Z]{1,3}'),
            'name' => fake()->randomElement(['Concrete', 'Technical', 'Steel', 'MEP', 'Geotechnical']),
            'is_active' => true,
            'sort_order' => fake()->numberBetween(1, 20),
        ];
    }
}
