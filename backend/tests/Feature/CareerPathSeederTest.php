<?php

use App\Models\CareerPath;
use App\Models\Category;
use Database\Seeders\AssessmentCategoriesSeeder;
use Database\Seeders\AssessmentSeeder;
use Database\Seeders\CareerPathSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

beforeEach(function () {
    $this->seed(AssessmentSeeder::class);
    $this->seed(AssessmentCategoriesSeeder::class);
    $this->seed(CareerPathSeeder::class);
});

function countFor(string $nameAr, string $type): int
{
    $category = Category::where('name_ar', $nameAr)->first();

    return CareerPath::where('category_id', $category->id)->where('type', $type)->count();
}

test('seeder fills every skill domain with paths and roles', function () {
    expect(countFor('المهارات الذهنية', 'path'))->toBe(25)
        ->and(countFor('المهارات الذهنية', 'role'))->toBe(10)
        ->and(countFor('المهارات الرقمية', 'path'))->toBe(29)
        ->and(countFor('المهارات الرقمية', 'role'))->toBe(10)
        ->and(countFor('المهارات الشخصية', 'path'))->toBe(30)
        ->and(countFor('المهارات الشخصية', 'role'))->toBe(10)
        ->and(countFor('المهارات الاجتماعية', 'path'))->toBe(30)
        ->and(countFor('المهارات الاجتماعية', 'role'))->toBe(15);

    expect(CareerPath::count())->toBe(159);
});

test('seeder assigns a sequential order within each domain and type', function () {
    $category = Category::where('name_ar', 'المهارات الذهنية')->first();

    $orders = CareerPath::where('category_id', $category->id)
        ->where('type', 'role')
        ->orderBy('order')
        ->pluck('order')
        ->all();

    expect($orders)->toBe(range(1, 10));
});

test('re-running the seeder does not duplicate rows', function () {
    $this->seed(CareerPathSeeder::class);

    expect(CareerPath::count())->toBe(159);
});
