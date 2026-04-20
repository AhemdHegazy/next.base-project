<?php

namespace Database\Factories;

use App\Models\Service;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Service>
 */
class ServiceFactory extends Factory
{
    protected $model = Service::class;

    public function definition(): array
    {
        return [
            'name_en' => fake()->unique()->randomElement([
                'Concrete Design',
                'Steel Design',
                'Technical Report',
                'Site Supervision',
                'Shop Drawings',
            ]),
            'name_ar' => null,
            'is_active' => true,
            'sort_order' => fake()->numberBetween(1, 20),
        ];
    }
}
