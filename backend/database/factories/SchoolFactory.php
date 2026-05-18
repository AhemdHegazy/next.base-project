<?php

namespace Database\Factories;

use App\Models\Area;
use App\Models\Department;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends \Illuminate\Database\Eloquent\Factories\Factory<\App\Models\School>
 */
class SchoolFactory extends Factory
{
    public function definition(): array
    {
        $area = Area::factory()->create();
        return [
            'area_id'       => $area->id,
            'department_id' => Department::factory()->create(['area_id' => $area->id])->id,
            'name_ar'       => 'مدرسة ' . fake()->lastName(),
            'name_en'       => fake()->lastName() . ' School',
            'address'       => fake()->address(),
        ];
    }
}
