<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        $this->call([
            RolesPermissionsSeeder::class,
            AreaSeeder::class,
            DistrictSeeder::class,
            DepartmentSeeder::class,
            ManagerSeeder::class,
            SchoolSeeder::class,
            ProductionSchoolsSeeder::class,
            ActivitySeeder::class,
            AdminSeeder::class,
            TestUsersSeeder::class,
            AssessmentSeeder::class,
            AssessmentCategoriesSeeder::class,
            CareerPathSeeder::class,
            AssessmentSkillsSeeder::class,
            AssessmentLevelsSeeder::class,
            AssessmentOptionsSeeder::class,
            AssessmentQuestionsSeeder::class,
            AssessmentRecommendationsSeeder::class,
            JourneySeeder::class,
            FaqSeeder::class,
        ]);
    }
}
