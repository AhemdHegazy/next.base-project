<?php

namespace Database\Seeders;

use App\Models\Currency;
use Illuminate\Database\Seeder;

/**
 * Seeds the four currencies Cycle Craft is most likely to bill in. Idempotent
 * via `firstOrCreate` keyed on the ISO-4217 code, so re-seeding never
 * wipes admin-edited names/symbols/defaults.
 */
class CurrencySeeder extends Seeder
{
    public function run(): void
    {
        $rows = [
            ['code' => 'EGP', 'name' => 'Egyptian Pound', 'symbol' => 'EGP', 'decimals' => 2, 'is_default' => true],
            ['code' => 'USD', 'name' => 'US Dollar',      'symbol' => '$',   'decimals' => 2, 'is_default' => false],
            ['code' => 'EUR', 'name' => 'Euro',           'symbol' => '€',   'decimals' => 2, 'is_default' => false],
            ['code' => 'SAR', 'name' => 'Saudi Riyal',    'symbol' => 'SAR', 'decimals' => 2, 'is_default' => false],
        ];

        foreach ($rows as $row) {
            Currency::firstOrCreate(
                ['code' => $row['code']],
                array_merge($row, ['is_active' => true]),
            );
        }
    }
}
