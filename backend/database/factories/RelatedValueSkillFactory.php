<?php

namespace Database\Factories;

use Illuminate\Database\Eloquent\Factories\Factory;

class RelatedValueSkillFactory extends Factory
{
    public function definition(): array
    {
        // category_id must be supplied by the caller — categories are global and have no
        // factory; seed AssessmentSeeder + AssessmentCategoriesSeeder and pass a real id.
        // skill_id defaults to null (optional link); pass one explicitly to test the link.
        return [
            'skill_id' => null,
            'title'    => fake()->words(2, true),
            'icon'     => null,
            'type'     => fake()->randomElement(['قيمة', 'مهارة']), // free-text filler
            'order'    => 0,
        ];
    }
}
