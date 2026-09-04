<?php

namespace Database\Factories;

use App\Enums\EmployeeStatus;
use App\Enums\EmploymentType;
use App\Models\Employee;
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

        return [
            'employee_code' => 'CCT-'.str_pad((string) $sequence, 4, '0', STR_PAD_LEFT),
            'full_name_en' => fake()->name(),
            'full_name_ar' => fake()->name(),
            'department' => fake()->randomElement(['Engineering', 'Administration', 'Accounting', 'Management']),
            // Position is now a FK — pick a random existing one from
            // the seeded PositionSeeder rows. Falls back to creating
            // one on the fly if the table is empty (tests etc).
            'position_id' => Position::query()->inRandomOrder()->value('id')
                ?? Position::factory()->create()->id,
            'employment_type' => fake()->randomElement(EmploymentType::cases())->value,
            'hire_date' => fake()->dateTimeBetween('-5 years', '-1 month')->format('Y-m-d'),
            // Salary range 8,000–25,000 EGP, stored as piasters.
            'basic_salary' => fake()->numberBetween(800_000, 2_500_000),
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
