<?php

namespace Database\Factories;

use App\Models\Project;
use App\Models\Task;
use App\Models\TaskStatus;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Task>
 */
class TaskFactory extends Factory
{
    protected $model = Task::class;

    public function definition(): array
    {
        return [
            'project_id'     => Project::factory(),
            'title'          => fake()->sentence(4),
            'description'    => fake()->paragraph(),
            'task_status_id' => TaskStatus::factory(),
            'order'          => 0,
        ];
    }
}
