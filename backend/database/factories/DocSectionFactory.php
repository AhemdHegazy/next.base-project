<?php

namespace Database\Factories;

use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

class DocSectionFactory extends Factory
{
    public function definition(): array
    {
        return [
            'title_ar' => 'قسم '.fake()->word(),
            'slug' => 'section-'.Str::lower(Str::random(8)),
            'icon' => 'BookOpen',
            'order' => 0,
            'is_published' => true,
        ];
    }

    public function unpublished(): static
    {
        return $this->state(fn () => ['is_published' => false]);
    }
}
