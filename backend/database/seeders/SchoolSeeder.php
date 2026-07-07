<?php

namespace Database\Seeders;

use App\Models\Area;
use App\Models\Department;
use App\Models\School;
use Illuminate\Database\Seeder;

class SchoolSeeder extends Seeder
{
    public function run(): void
    {
        // Schools indexed by department name_en
        $data = [
            'Riyadh Education Directorate' => [
                ['name_ar' => 'مدرسة الرياض النموذجية',        'name_en' => 'Riyadh Model School'],
                ['name_ar' => 'مدرسة الفيصلية',               'name_en' => 'Al-Faysaliyah School'],
                ['name_ar' => 'مدرسة الملك عبدالعزيز',        'name_en' => 'King Abdulaziz School'],
                ['name_ar' => 'مدرسة الرواد',                 'name_en' => 'Al-Ruwad School'],
            ],
            'North Riyadh Education Directorate' => [
                ['name_ar' => 'مدرسة النخيل',                 'name_en' => 'An-Nakheel School'],
                ['name_ar' => 'مدرسة الياسمين',               'name_en' => 'Al-Yasmin School'],
                ['name_ar' => 'مدرسة الملقا',                 'name_en' => 'Al-Malqa School'],
            ],
            'South Riyadh Education Directorate' => [
                ['name_ar' => 'مدرسة العزيزية',               'name_en' => 'Al-Aziziyah School'],
                ['name_ar' => 'مدرسة البديعة',                'name_en' => 'Al-Buday\'ah School'],
                ['name_ar' => 'مدرسة دار الأيتام',            'name_en' => 'Dar Al-Aytam School'],
            ],
            'East Riyadh Education Directorate' => [
                ['name_ar' => 'مدرسة الروضة',                 'name_en' => 'Ar-Rawdah School'],
                ['name_ar' => 'مدرسة الشفا',                  'name_en' => 'Ash-Shifa School'],
            ],
            'West Riyadh Education Directorate' => [
                ['name_ar' => 'مدرسة العليا',                 'name_en' => 'Al-Ulya School'],
                ['name_ar' => 'مدرسة النموذجية الغربية',      'name_en' => 'West Model School'],
            ],
            'Al-Kharj Education Directorate' => [
                ['name_ar' => 'مدرسة الخرج الثانوية',         'name_en' => 'Al-Kharj Secondary School'],
                ['name_ar' => 'مدرسة الأمير سلطان',           'name_en' => 'Prince Sultan School'],
            ],
            'Jeddah Education Directorate' => [
                ['name_ar' => 'مدرسة الأندلس',                'name_en' => 'Al-Andalus School'],
                ['name_ar' => 'مدرسة البحر',                  'name_en' => 'Al-Bahr School'],
                ['name_ar' => 'مدرسة الزهراء',                'name_en' => 'Az-Zahrah School'],
                ['name_ar' => 'مدرسة النور',                  'name_en' => 'An-Nour School'],
            ],
            'Makkah Education Directorate' => [
                ['name_ar' => 'مدرسة أم القرى',               'name_en' => 'Umm Al-Qura School'],
                ['name_ar' => 'مدرسة الحرم',                  'name_en' => 'Al-Haram School'],
            ],
            'Taif Education Directorate' => [
                ['name_ar' => 'مدرسة الطائف الأولى',          'name_en' => 'Taif First School'],
                ['name_ar' => 'مدرسة الهدى',                  'name_en' => 'Al-Huda School'],
            ],
            'Madinah Education Directorate' => [
                ['name_ar' => 'مدرسة النبوية',                'name_en' => 'An-Nabawiyyah School'],
                ['name_ar' => 'مدرسة قباء',                   'name_en' => 'Quba School'],
                ['name_ar' => 'مدرسة الأنصار',                'name_en' => 'Al-Ansar School'],
            ],
            'Yanbu Education Directorate' => [
                ['name_ar' => 'مدرسة ينبع الصناعية',          'name_en' => 'Yanbu Industrial School'],
                ['name_ar' => 'مدرسة البحر الأحمر',           'name_en' => 'Red Sea School'],
            ],
            'Buraydah Education Directorate' => [
                ['name_ar' => 'مدرسة بريدة المركزية',         'name_en' => 'Buraydah Central School'],
                ['name_ar' => 'مدرسة الفيصل',                 'name_en' => 'Al-Faisal School'],
            ],
            'Unayzah Education Directorate' => [
                ['name_ar' => 'مدرسة عنيزة النموذجية',        'name_en' => 'Unayzah Model School'],
            ],
            'Dammam Education Directorate' => [
                ['name_ar' => 'مدرسة الدمام الأولى',          'name_en' => 'Dammam First School'],
                ['name_ar' => 'مدرسة الأمير نايف',            'name_en' => 'Prince Naif School'],
                ['name_ar' => 'مدرسة الجلوية',                'name_en' => 'Al-Jiluwiyah School'],
            ],
            'Al-Ahsa Education Directorate' => [
                ['name_ar' => 'مدرسة الأحساء المركزية',       'name_en' => 'Al-Ahsa Central School'],
                ['name_ar' => 'مدرسة الهفوف',                 'name_en' => 'Al-Hofuf School'],
            ],
            'Al-Qatif Education Directorate' => [
                ['name_ar' => 'مدرسة القطيف الأولى',          'name_en' => 'Al-Qatif First School'],
            ],
            'Abha Education Directorate' => [
                ['name_ar' => 'مدرسة أبها المركزية',          'name_en' => 'Abha Central School'],
                ['name_ar' => 'مدرسة السروات',                'name_en' => 'As-Sarwat School'],
            ],
            'Khamis Mushait Education Directorate' => [
                ['name_ar' => 'مدرسة خميس مشيط الأولى',      'name_en' => 'Khamis Mushait First School'],
                ['name_ar' => 'مدرسة الملك خالد',             'name_en' => 'King Khalid School'],
            ],
            'Tabuk Education Directorate' => [
                ['name_ar' => 'مدرسة تبوك المركزية',          'name_en' => 'Tabuk Central School'],
                ['name_ar' => 'مدرسة الأمير فهد',             'name_en' => 'Prince Fahd School'],
            ],
            'Hail Education Directorate' => [
                ['name_ar' => 'مدرسة حائل المركزية',          'name_en' => 'Hail Central School'],
                ['name_ar' => 'مدرسة الحائل النموذجية',       'name_en' => 'Hail Model School'],
            ],
            'Arar Education Directorate' => [
                ['name_ar' => 'مدرسة عرعر المركزية',          'name_en' => 'Arar Central School'],
            ],
            'Jazan Education Directorate' => [
                ['name_ar' => 'مدرسة جازان المركزية',         'name_en' => 'Jazan Central School'],
                ['name_ar' => 'مدرسة الميناء',                'name_en' => 'Al-Mina School'],
            ],
            'Najran Education Directorate' => [
                ['name_ar' => 'مدرسة نجران المركزية',         'name_en' => 'Najran Central School'],
                ['name_ar' => 'مدرسة الفيصل بنجران',         'name_en' => 'Al-Faisal Najran School'],
            ],
            'Al-Bahah Education Directorate' => [
                ['name_ar' => 'مدرسة الباحة المركزية',        'name_en' => 'Al-Bahah Central School'],
            ],
            'Sakaka Education Directorate' => [
                ['name_ar' => 'مدرسة سكاكا المركزية',         'name_en' => 'Sakaka Central School'],
                ['name_ar' => 'مدرسة الجوف',                  'name_en' => 'Al-Jouf School'],
            ],
        ];

        foreach ($data as $deptEn => $schools) {
            $dept = Department::where('name_en', $deptEn)->first();
            if (! $dept) continue;

            foreach ($schools as $school) {
                School::firstOrCreate(
                    ['department_id' => $dept->id, 'name_en' => $school['name_en']],
                    array_merge($school, [
                        'department_id' => $dept->id,
                        'area_id'       => $dept->area_id,
                    ])
                );
            }
        }
    }
}
