<?php

namespace Database\Factories;

use App\Models\Area;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends \Illuminate\Database\Eloquent\Factories\Factory<\App\Models\Department>
 */
class DepartmentFactory extends Factory
{
    public function definition(): array
    {
        return [
            'area_id' => Area::factory(),
            'name_ar' => 'إدارة ' . fake()->company(),
            'name_en' => fake()->company() . ' Department',
        ];
    }
}
