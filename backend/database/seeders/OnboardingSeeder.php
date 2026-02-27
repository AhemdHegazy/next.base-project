<?php

namespace Database\Seeders;

use App\Models\Onboarding;
use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use Illuminate\Database\Seeder;

class OnboardingSeeder extends Seeder
{
    /**
     * Run the database seeds.
     * 
     * Seeds the current onboarding welcome slides data.
     */
    public function run(): void
    {
        // Current welcomeSlides data from Onboarding.tsx
        $onboardingItems = [
            [
                'title' => 'Discover amazing experiences',
                'description' => 'Find events and consultations that help you grow personally and professionally.',
                'gradient_from' => 'primary',
                'gradient_to' => 'primary-glow',
                'icon_name' => 'Sparkles',
                'order' => 0,
            ],
            [
                'title' => 'Verified providers',
                'description' => 'All our providers are verified for quality. Book with confidence.',
                'gradient_from' => 'accent',
                'gradient_to' => 'warning',
                'icon_name' => 'Target',
                'order' => 1,
            ],
            [
                'title' => 'Exclusive discounts',
                'description' => 'Get access to special rates on development experiences in Cairo & Giza.',
                'gradient_from' => 'success',
                'gradient_to' => 'primary',
                'icon_name' => 'Users',
                'order' => 2,
            ],
        ];

        foreach ($onboardingItems as $item) {
            Onboarding::firstOrCreate(
                ['title' => $item['title']],
                $item
            );
        }
    }
}
