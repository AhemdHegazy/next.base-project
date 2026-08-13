<?php

namespace Database\Factories;

use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

class DocTagFactory extends Factory
{
    public function definition(): array
    {
        return [
            'name_ar' => 'وسم '.fake()->word(),
            'slug' => 'tag-'.Str::lower(Str::random(8)),
            'color' => '#38a093',
            'order' => 0,
        ];
    }
}
