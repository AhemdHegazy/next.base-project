<?php

namespace Database\Factories;

use App\Models\Doc;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

class DocFactory extends Factory
{
    public function definition(): array
    {
        return [
            'section_id' => null,
            'slug' => 'doc-'.Str::lower(Str::random(8)),
            'title_ar' => 'مستند '.fake()->word(),
            'summary_ar' => 'ملخص قصير للمستند',
            'blocks_json' => [
                ['id' => 'b1', 'type' => 'rich_text', 'markdown' => 'محتوى تجريبي'],
            ],
            'schema_version' => Doc::SCHEMA_VERSION,
            'search_text' => 'محتوى تجريبي',
            'order' => 0,
            'is_published' => true,
            'visible_to_public' => false,
            'visible_to_students' => false,
            'visible_to_teachers' => false,
            'visible_to_managers' => false,
        ];
    }

    public function forPublic(): static
    {
        return $this->state(fn () => ['visible_to_public' => true]);
    }

    public function forStudents(): static
    {
        return $this->state(fn () => ['visible_to_students' => true]);
    }

    public function forTeachers(): static
    {
        return $this->state(fn () => ['visible_to_teachers' => true]);
    }

    public function forManagers(): static
    {
        return $this->state(fn () => ['visible_to_managers' => true]);
    }

    public function unpublished(): static
    {
        return $this->state(fn () => ['is_published' => false]);
    }
}
