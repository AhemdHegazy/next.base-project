<?php

namespace Database\Factories;

use App\Enums\ProjectStatus;
use App\Models\Client;
use App\Models\Project;
use App\Models\ProjectKind;
use App\Models\Service;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Project>
 */
class ProjectFactory extends Factory
{
    protected $model = Project::class;

    public function definition(): array
    {
        // Match the customer's existing code convention: YY-LET+##
        // e.g. 25-BLD7, 24-R12, 23-M03
        $year = (int) date('y');
        $prefix = fake()->randomElement(['BLD', 'R', 'M', 'ST', 'CW']);
        $num = fake()->numberBetween(1, 99);

        return [
            'code' => sprintf('%02d-%s%d', $year, $prefix, $num),
            'name' => fake()->company().' — '.fake()->catchPhrase(),
            // The factory creates related rows on demand — callers can
            // override any of these with `->for($client, 'client')` etc.
            'client_id' => Client::factory(),
            'service_id' => Service::factory(),
            'project_kind_id' => ProjectKind::factory(),
            'status' => ProjectStatus::Active->value,
        ];
    }

    public function archived(): static
    {
        return $this->state(['status' => ProjectStatus::Archived->value]);
    }
}
