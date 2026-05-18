<?php

namespace Database\Factories;

use App\Models\Activity;
use Illuminate\Database\Eloquent\Factories\Factory;

class ActivityFactory extends Factory
{
    protected $model = Activity::class;

    public function definition(): array
    {
        static $order = 1;
        $station = $this->faker->numberBetween(1, 3);

        return [
            'station'          => $station,
            'title_ar'         => 'نشاط ' . $this->faker->word(),
            'title_en'         => 'Activity ' . $this->faker->word(),
            'type'             => $this->faker->randomElement(['individual', 'group']),
            'modality'         => $this->faker->randomElement(['in-person', 'online']),
            'duration_hours'   => $this->faker->numberBetween(1, 4),
            'duration_minutes' => $this->faker->randomElement([0, 30]),
            'min_score'        => 8,
            'max_score'        => 10,
            'rubric_json'      => [
                '8'  => ['label_ar' => 'جيد', 'label_en' => 'Good', 'desc_ar' => '', 'desc_en' => ''],
                '9'  => ['label_ar' => 'جيد جداً', 'label_en' => 'Above Average', 'desc_ar' => '', 'desc_en' => ''],
                '10' => ['label_ar' => 'ممتاز', 'label_en' => 'Excellent', 'desc_ar' => '', 'desc_en' => ''],
            ],
            'order' => $order++,
        ];
    }
}
