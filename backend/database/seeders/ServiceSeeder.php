<?php

namespace Database\Seeders;

use App\Models\Service;
use Illuminate\Database\Seeder;

/**
 * Seeds the customer's existing service vocabulary. Matches the
 * original `PROJECT_SERVICE_OPTIONS` constant the frontend used to
 * carry as a hard-coded list — admins can now edit these from the
 * admin UI without a deploy.
 */
class ServiceSeeder extends Seeder
{
    public function run(): void
    {
        $services = [
            'Concrete Design',
            'Steel Design',
            'Technical Report',
            'Site Inspection',
            'Site Supervision',
            'Shop Drawings',
            'Meetings & Coordination',
            'Concrete Review & Validation',
            'Invoice Revision',
            'Tender Preparation',
            'Other',
        ];

        foreach ($services as $index => $name) {
            Service::firstOrCreate(
                ['name_en' => $name],
                [
                    'is_active' => true,
                    'sort_order' => $index + 1,
                ],
            );
        }
    }
}
