<?php

namespace Database\Seeders;

use App\Models\Client;
use Illuminate\Database\Seeder;

/**
 * Seeds a demo client roster.
 *
 * Every name here is invented for the demo dataset — they are not the
 * customer's real clients and are not intended to resemble any real
 * company. Keep it that way: this seeder ships in the public repo.
 *
 * Idempotent — re-seeding doesn't duplicate rows.
 */
class ClientSeeder extends Seeder
{
    public function run(): void
    {
        $clients = [
            ['name_en' => 'Nilebridge Developments', 'name_ar' => 'نايل بريدج للتطوير', 'type' => 'Developer'],
            ['name_en' => 'Helios Bay Properties',   'name_ar' => 'هيليوس باي العقارية',  'type' => 'Owner'],
            ['name_en' => 'Qasr Aloun Group',        'name_ar' => 'مجموعة قصر علون',      'type' => 'Owner'],
            ['name_en' => 'Delta Ridge Contracting', 'name_ar' => 'دلتا ريدج للمقاولات',  'type' => 'Contractor'],
            ['name_en' => 'Sirius Consult Partners', 'name_ar' => 'شركاء سيريوس الاستشارية', 'type' => 'Consultant'],
            ['name_en' => 'Amaranth Realty',         'name_ar' => 'أمارانث العقارية',     'type' => 'Owner'],
            ['name_en' => 'Northgate Industrial',    'name_ar' => 'نورثجيت الصناعية',     'type' => 'Contractor'],
        ];

        foreach ($clients as $client) {
            Client::firstOrCreate(
                ['name_en' => $client['name_en']],
                array_merge($client, ['status' => 'active']),
            );
        }
    }
}
