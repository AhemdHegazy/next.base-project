<?php

namespace Database\Factories;

use Illuminate\Database\Eloquent\Factories\Factory;

class CareerPathFactory extends Factory
{
    public function definition(): array
    {
        // category_id must be supplied by the caller — categories require an
        // assessment, so seed AssessmentSeeder + AssessmentCategoriesSeeder and
        // pass a real category id explicitly.
        return [
            'name'  => fake()->jobTitle(),
            'icon'  => null,
            'type'  => fake()->randomElement(['path', 'role']),
            'order' => 0,
        ];
    }
}
