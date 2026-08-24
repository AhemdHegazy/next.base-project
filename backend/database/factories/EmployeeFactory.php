<?php

namespace Database\Factories;

use App\Enums\EmployeeStatus;
use App\Enums\EmploymentType;
use App\Models\Employee;
use App\Models\EmployeeType;
use App\Models\Position;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Employee>
 */
class EmployeeFactory extends Factory
{
    protected $model = Employee::class;

    public function definition(): array
    {
        static $sequence = 100;
        $sequence++;

        $fullTimeType = EmployeeType::query()->firstOrCreate(
            ['code' => 'full_time'],
            ['name' => 'Full Time', 'pay_scheme' => 'full_time', 'is_active' => true, 'sort_order' => 1],
        );

        return [
            'employee_code' => 'RGD-'.str_pad((string) $sequence, 4, '0', STR_PAD_LEFT),
            'full_name_en' => fake()->name(),
            'full_name_ar' => fake()->name(),
            'department' => fake()->randomElement(['Engineering', 'Administration', 'Accounting', 'Management']),
            'position_id' => Position::query()->inRandomOrder()->value('id')
                ?? Position::factory()->create()->id,
            'employee_type_id' => $fullTimeType->id,
            'employment_type' => EmploymentType::FullTime->value,
            'hire_date' => fake()->dateTimeBetween('-5 years', '-1 month')->format('Y-m-d'),
            'basic_salary' => fake()->numberBetween(800_000, 2_500_000),
            'hourly_rate_piasters' => 0,
            'phone' => fake()->phoneNumber(),
            'national_id' => fake()->unique()->numerify('##############'),
            'status' => EmployeeStatus::Active->value,
        ];
    }

    public function inactive(): static
    {
        return $this->state(['status' => EmployeeStatus::Inactive->value]);
    }

    public function inDepartment(string $department): static
    {
        return $this->state(['department' => $department]);
    }
}
