<?php

namespace Database\Factories;

use App\Enums\ProjectAttachmentType;
use App\Models\Project;
use App\Models\ProjectAttachment;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

class ProjectAttachmentFactory extends Factory
{
    protected $model = ProjectAttachment::class;

    public function definition(): array
    {
        return [
            'project_id' => Project::factory(),
            'file_path' => 'project-attachments/'.$this->faker->uuid.'/'.$this->faker->uuid.'.pdf',
            'file_name' => $this->faker->word.'.pdf',
            'file_type' => $this->faker->randomElement(ProjectAttachmentType::cases())->value,
            'mime_type' => 'application/pdf',
            'file_size_bytes' => $this->faker->numberBetween(1000, 10000000),
            'uploaded_by_user_id' => User::factory(),
        ];
    }
}
