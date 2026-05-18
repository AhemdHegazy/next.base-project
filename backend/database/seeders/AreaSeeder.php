<?php

namespace Database\Seeders;

use App\Models\Area;
use Illuminate\Database\Seeder;

class AreaSeeder extends Seeder
{
    public function run(): void
    {
        $areas = [
            ['name_ar' => 'منطقة الرياض',           'name_en' => 'Riyadh Region'],
            ['name_ar' => 'منطقة مكة المكرمة',       'name_en' => 'Makkah Region'],
            ['name_ar' => 'منطقة المدينة المنورة',   'name_en' => 'Madinah Region'],
            ['name_ar' => 'منطقة القصيم',            'name_en' => 'Qassim Region'],
            ['name_ar' => 'المنطقة الشرقية',         'name_en' => 'Eastern Region'],
            ['name_ar' => 'منطقة عسير',              'name_en' => 'Asir Region'],
            ['name_ar' => 'منطقة تبوك',              'name_en' => 'Tabuk Region'],
            ['name_ar' => 'منطقة حائل',              'name_en' => 'Hail Region'],
            ['name_ar' => 'منطقة الحدود الشمالية',  'name_en' => 'Northern Borders Region'],
            ['name_ar' => 'منطقة جازان',             'name_en' => 'Jazan Region'],
            ['name_ar' => 'منطقة نجران',             'name_en' => 'Najran Region'],
            ['name_ar' => 'منطقة الباحة',            'name_en' => 'Al-Bahah Region'],
            ['name_ar' => 'منطقة الجوف',             'name_en' => 'Al-Jouf Region'],
        ];

        foreach ($areas as $area) {
            Area::firstOrCreate(['name_en' => $area['name_en']], $area);
        }
    }
}
