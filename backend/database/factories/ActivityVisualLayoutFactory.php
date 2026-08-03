<?php

namespace Database\Factories;

use App\Models\Activity;
use App\Models\ActivityVisualLayout;
use Illuminate\Database\Eloquent\Factories\Factory;

class ActivityVisualLayoutFactory extends Factory
{
    protected $model = ActivityVisualLayout::class;

    public function definition(): array
    {
        return [
            'activity_id' => Activity::factory(),
            'schema_version' => ActivityVisualLayout::SCHEMA_VERSION,
            'aspect_ratio' => 1.7778,
            'image_fit' => 'contain',
            'pending_effect' => 'none',
            'overlay_opacity' => 0,
            'elements_json' => [],
            'settings_json' => [],
        ];
    }
}
