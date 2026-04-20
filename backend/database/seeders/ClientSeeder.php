<?php

namespace Database\Seeders;

use App\Models\Client;
use Illuminate\Database\Seeder;

/**
 * Seeds the clients the customer already does business with, pulled
 * from their existing Excel files. Idempotent — re-seeding doesn't
 * duplicate rows.
 */
class ClientSeeder extends Seeder
{
    public function run(): void
    {
        $clients = [
            ['name_en' => 'AlDAU', 'type' => 'Owner'],
            ['name_en' => 'Verde', 'type' => 'Developer'],
            ['name_en' => 'CIB', 'type' => 'Owner'],
            ['name_en' => 'SBG', 'type' => 'Contractor'],
            ['name_en' => 'TAP', 'type' => 'Owner'],
        ];

        foreach ($clients as $client) {
            Client::firstOrCreate(
                ['name_en' => $client['name_en']],
                array_merge($client, ['status' => 'active']),
            );
        }
    }
}
