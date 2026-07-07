<?php

namespace Database\Seeders;

use App\Models\Area;
use App\Models\District;
use Illuminate\Database\Seeder;

class DistrictSeeder extends Seeder
{
    public function run(): void
    {
        $data = [
            'Riyadh Region' => [
                ['name_ar' => 'الرياض',          'name_en' => 'Riyadh'],
                ['name_ar' => 'الخرج',           'name_en' => 'Al-Kharj'],
                ['name_ar' => 'الدرعية',         'name_en' => 'Diriyah'],
                ['name_ar' => 'المجمعة',         'name_en' => 'Al-Majmaah'],
                ['name_ar' => 'القويعية',        'name_en' => 'Al-Quwayiyah'],
                ['name_ar' => 'وادي الدواسر',   'name_en' => 'Wadi Ad-Dawasir'],
                ['name_ar' => 'الأفلاج',         'name_en' => 'Al-Aflaj'],
                ['name_ar' => 'الزلفي',          'name_en' => 'Az-Zulfi'],
                ['name_ar' => 'عفيف',            'name_en' => 'Afif'],
                ['name_ar' => 'الدوادمي',        'name_en' => 'Ad-Dawadimi'],
            ],
            'Makkah Region' => [
                ['name_ar' => 'مكة المكرمة',    'name_en' => 'Makkah'],
                ['name_ar' => 'جدة',             'name_en' => 'Jeddah'],
                ['name_ar' => 'الطائف',          'name_en' => 'Taif'],
                ['name_ar' => 'رابغ',            'name_en' => 'Rabigh'],
                ['name_ar' => 'القنفذة',         'name_en' => 'Al-Qunfudhah'],
                ['name_ar' => 'الليث',           'name_en' => 'Al-Lith'],
                ['name_ar' => 'خليص',            'name_en' => 'Khulays'],
            ],
            'Madinah Region' => [
                ['name_ar' => 'المدينة المنورة', 'name_en' => 'Madinah'],
                ['name_ar' => 'ينبع',            'name_en' => 'Yanbu'],
                ['name_ar' => 'العلا',           'name_en' => 'Al-Ula'],
                ['name_ar' => 'المهد',           'name_en' => 'Al-Mahd'],
                ['name_ar' => 'بدر',             'name_en' => 'Badr'],
                ['name_ar' => 'الحناكية',        'name_en' => 'Al-Hanakyah'],
            ],
            'Qassim Region' => [
                ['name_ar' => 'بريدة',           'name_en' => 'Buraydah'],
                ['name_ar' => 'عنيزة',           'name_en' => 'Unayzah'],
                ['name_ar' => 'الرس',            'name_en' => 'Ar-Rass'],
                ['name_ar' => 'المذنب',          'name_en' => 'Al-Midhnab'],
                ['name_ar' => 'البكيرية',        'name_en' => 'Al-Bukayriyah'],
                ['name_ar' => 'الأسياح',        'name_en' => 'Al-Asyah'],
            ],
            'Eastern Region' => [
                ['name_ar' => 'الدمام',          'name_en' => 'Dammam'],
                ['name_ar' => 'الخبر',           'name_en' => 'Khobar'],
                ['name_ar' => 'الأحساء',         'name_en' => 'Al-Ahsa'],
                ['name_ar' => 'القطيف',          'name_en' => 'Al-Qatif'],
                ['name_ar' => 'الجبيل',          'name_en' => 'Jubail'],
                ['name_ar' => 'حفر الباطن',     'name_en' => 'Hafar Al-Batin'],
                ['name_ar' => 'الخفجي',          'name_en' => 'Khafji'],
                ['name_ar' => 'بقيق',            'name_en' => 'Buqayq'],
            ],
            'Asir Region' => [
                ['name_ar' => 'أبها',            'name_en' => 'Abha'],
                ['name_ar' => 'خميس مشيط',      'name_en' => 'Khamis Mushait'],
                ['name_ar' => 'بيشة',            'name_en' => 'Bisha'],
                ['name_ar' => 'النماص',          'name_en' => 'An-Namas'],
                ['name_ar' => 'محايل عسير',      'name_en' => 'Muhayil Asir'],
                ['name_ar' => 'سراة عبيدة',     'name_en' => 'Sarat Abidah'],
            ],
            'Tabuk Region' => [
                ['name_ar' => 'تبوك',            'name_en' => 'Tabuk'],
                ['name_ar' => 'تيماء',           'name_en' => 'Tayma'],
                ['name_ar' => 'الوجه',           'name_en' => 'Al-Wajh'],
                ['name_ar' => 'أملج',            'name_en' => 'Umluj'],
                ['name_ar' => 'ضباء',            'name_en' => 'Duba'],
            ],
            'Hail Region' => [
                ['name_ar' => 'حائل',            'name_en' => 'Hail'],
                ['name_ar' => 'بقعاء',           'name_en' => 'Baq\'a'],
                ['name_ar' => 'الغزالة',         'name_en' => 'Al-Ghazalah'],
                ['name_ar' => 'موقق',            'name_en' => 'Mawqaq'],
            ],
            'Northern Borders Region' => [
                ['name_ar' => 'عرعر',            'name_en' => 'Arar'],
                ['name_ar' => 'رفحاء',           'name_en' => 'Rafha'],
                ['name_ar' => 'طريف',            'name_en' => 'Turaif'],
            ],
            'Jazan Region' => [
                ['name_ar' => 'جازان',           'name_en' => 'Jazan'],
                ['name_ar' => 'صبيا',            'name_en' => 'Sabya'],
                ['name_ar' => 'أبو عريش',        'name_en' => 'Abu Arish'],
                ['name_ar' => 'صامطة',           'name_en' => 'Samtah'],
                ['name_ar' => 'بيش',             'name_en' => 'Baish'],
            ],
            'Najran Region' => [
                ['name_ar' => 'نجران',           'name_en' => 'Najran'],
                ['name_ar' => 'شرورة',           'name_en' => 'Sharurah'],
                ['name_ar' => 'حبونا',           'name_en' => 'Habuna'],
                ['name_ar' => 'يدمه',            'name_en' => 'Yadamah'],
            ],
            'Al-Bahah Region' => [
                ['name_ar' => 'الباحة',          'name_en' => 'Al-Bahah'],
                ['name_ar' => 'بلجرشي',          'name_en' => 'Baljurashi'],
                ['name_ar' => 'المخواة',         'name_en' => 'Al-Makhwah'],
                ['name_ar' => 'غامد الزناد',     'name_en' => 'Ghamid Az-Zinad'],
            ],
            'Al-Jouf Region' => [
                ['name_ar' => 'سكاكا',           'name_en' => 'Sakaka'],
                ['name_ar' => 'القريات',         'name_en' => 'Al-Qurayyat'],
                ['name_ar' => 'دومة الجندل',     'name_en' => 'Dawmat Al-Jandal'],
            ],
        ];

        foreach ($data as $areaEn => $districts) {
            $area = Area::where('name_en', $areaEn)->first();
            if (! $area) continue;

            foreach ($districts as $district) {
                District::firstOrCreate(
                    ['area_id' => $area->id, 'name_en' => $district['name_en']],
                    $district
                );
            }
        }
    }
}
