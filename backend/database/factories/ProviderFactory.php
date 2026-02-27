<?php

namespace Database\Factories;

use App\Models\Provider;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends \Illuminate\Database\Eloquent\Factories\Factory<\App\Models\Provider>
 */
class ProviderFactory extends Factory
{
    protected $model = Provider::class;

    public function definition(): array
    {
        return [
            'user_id' => User::factory(),
            'display_name' => fake()->name(),
            'bio' => fake()->paragraph(),
            'avatar_url' => fake()->imageUrl(),
            'cover_image_url' => fake()->imageUrl(),
            'expertise_areas' => ['career', 'tech'],
            'area' => 'maadi',
            'phone' => fake()->phoneNumber(),
            'email' => fake()->email(),
            'verification_status' => 'verified',
            'is_active' => true,
            'is_verified' => true,
            'rating_average' => fake()->randomFloat(2, 3.5, 5.0),
            'rating_count' => fake()->numberBetween(0, 100),
        ];
    }
}
