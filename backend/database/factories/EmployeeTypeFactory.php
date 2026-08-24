<?php

namespace Database\Factories;

use App\Enums\PayScheme;
use App\Models\EmployeeType;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<EmployeeType>
 */
class EmployeeTypeFactory extends Factory
{
    protected $model = EmployeeType::class;

    public function definition(): array
    {
        static $counter = 0;
        $counter++;

        return [
            'code' => 'type_'.$counter,
            'name' => 'Type '.$counter,
            'pay_scheme' => PayScheme::FullTime->value,
            'is_active' => true,
            'sort_order' => $counter,
        ];
    }
}
