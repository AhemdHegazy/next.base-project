<?php

namespace Database\Seeders;

use App\Models\Area;
use App\Models\Department;
use Illuminate\Database\Seeder;

class DepartmentSeeder extends Seeder
{
    public function run(): void
    {
        $data = [
            'Riyadh Region' => [
                ['name_ar' => 'إدارة تعليم الرياض',          'name_en' => 'Riyadh Education Directorate'],
                ['name_ar' => 'إدارة تعليم شمال الرياض',     'name_en' => 'North Riyadh Education Directorate'],
                ['name_ar' => 'إدارة تعليم جنوب الرياض',     'name_en' => 'South Riyadh Education Directorate'],
                ['name_ar' => 'إدارة تعليم شرق الرياض',      'name_en' => 'East Riyadh Education Directorate'],
                ['name_ar' => 'إدارة تعليم غرب الرياض',      'name_en' => 'West Riyadh Education Directorate'],
                ['name_ar' => 'إدارة تعليم الخرج',           'name_en' => 'Al-Kharj Education Directorate'],
                ['name_ar' => 'إدارة تعليم الزلفي',          'name_en' => 'Az-Zulfi Education Directorate'],
                ['name_ar' => 'إدارة تعليم الدوادمي',        'name_en' => 'Ad-Dawadimi Education Directorate'],
            ],
            'Makkah Region' => [
                ['name_ar' => 'إدارة تعليم مكة المكرمة',     'name_en' => 'Makkah Education Directorate'],
                ['name_ar' => 'إدارة تعليم جدة',             'name_en' => 'Jeddah Education Directorate'],
                ['name_ar' => 'إدارة تعليم الطائف',          'name_en' => 'Taif Education Directorate'],
                ['name_ar' => 'إدارة تعليم القنفذة',         'name_en' => 'Al-Qunfudhah Education Directorate'],
                ['name_ar' => 'إدارة تعليم رابغ',            'name_en' => 'Rabigh Education Directorate'],
            ],
            'Madinah Region' => [
                ['name_ar' => 'إدارة تعليم المدينة المنورة', 'name_en' => 'Madinah Education Directorate'],
                ['name_ar' => 'إدارة تعليم ينبع',            'name_en' => 'Yanbu Education Directorate'],
                ['name_ar' => 'إدارة تعليم العلا',           'name_en' => 'Al-Ula Education Directorate'],
            ],
            'Qassim Region' => [
                ['name_ar' => 'إدارة تعليم بريدة',           'name_en' => 'Buraydah Education Directorate'],
                ['name_ar' => 'إدارة تعليم عنيزة',           'name_en' => 'Unayzah Education Directorate'],
                ['name_ar' => 'إدارة تعليم الرس',            'name_en' => 'Ar-Rass Education Directorate'],
            ],
            'Eastern Region' => [
                ['name_ar' => 'إدارة تعليم الدمام',          'name_en' => 'Dammam Education Directorate'],
                ['name_ar' => 'إدارة تعليم الأحساء',         'name_en' => 'Al-Ahsa Education Directorate'],
                ['name_ar' => 'إدارة تعليم القطيف',          'name_en' => 'Al-Qatif Education Directorate'],
                ['name_ar' => 'إدارة تعليم الجبيل',          'name_en' => 'Jubail Education Directorate'],
                ['name_ar' => 'إدارة تعليم حفر الباطن',     'name_en' => 'Hafar Al-Batin Education Directorate'],
            ],
            'Asir Region' => [
                ['name_ar' => 'إدارة تعليم أبها',            'name_en' => 'Abha Education Directorate'],
                ['name_ar' => 'إدارة تعليم خميس مشيط',      'name_en' => 'Khamis Mushait Education Directorate'],
                ['name_ar' => 'إدارة تعليم بيشة',            'name_en' => 'Bisha Education Directorate'],
                ['name_ar' => 'إدارة تعليم النماص',          'name_en' => 'An-Namas Education Directorate'],
            ],
            'Tabuk Region' => [
                ['name_ar' => 'إدارة تعليم تبوك',            'name_en' => 'Tabuk Education Directorate'],
                ['name_ar' => 'إدارة تعليم الوجه',           'name_en' => 'Al-Wajh Education Directorate'],
            ],
            'Hail Region' => [
                ['name_ar' => 'إدارة تعليم حائل',            'name_en' => 'Hail Education Directorate'],
            ],
            'Northern Borders Region' => [
                ['name_ar' => 'إدارة تعليم عرعر',            'name_en' => 'Arar Education Directorate'],
                ['name_ar' => 'إدارة تعليم رفحاء',           'name_en' => 'Rafha Education Directorate'],
            ],
            'Jazan Region' => [
                ['name_ar' => 'إدارة تعليم جازان',           'name_en' => 'Jazan Education Directorate'],
                ['name_ar' => 'إدارة تعليم صبيا',            'name_en' => 'Sabya Education Directorate'],
                ['name_ar' => 'إدارة تعليم أبو عريش',        'name_en' => 'Abu Arish Education Directorate'],
            ],
            'Najran Region' => [
                ['name_ar' => 'إدارة تعليم نجران',           'name_en' => 'Najran Education Directorate'],
                ['name_ar' => 'إدارة تعليم شرورة',           'name_en' => 'Sharurah Education Directorate'],
            ],
            'Al-Bahah Region' => [
                ['name_ar' => 'إدارة تعليم الباحة',          'name_en' => 'Al-Bahah Education Directorate'],
                ['name_ar' => 'إدارة تعليم بلجرشي',          'name_en' => 'Baljurashi Education Directorate'],
            ],
            'Al-Jouf Region' => [
                ['name_ar' => 'إدارة تعليم سكاكا',           'name_en' => 'Sakaka Education Directorate'],
                ['name_ar' => 'إدارة تعليم القريات',         'name_en' => 'Al-Qurayyat Education Directorate'],
            ],
        ];

        foreach ($data as $areaEn => $departments) {
            $area = Area::where('name_en', $areaEn)->first();
            if (! $area) continue;

            foreach ($departments as $dept) {
                Department::firstOrCreate(
                    ['area_id' => $area->id, 'name_en' => $dept['name_en']],
                    array_merge($dept, ['area_id' => $area->id])
                );
            }
        }

        // Guarantee every area has at least one department by default.
        Area::doesntHave('departments')->get()->each(function (Area $area) {
            Department::firstOrCreate(
                ['area_id' => $area->id, 'name_en' => $area->name_en . ' Education Directorate'],
                [
                    'area_id' => $area->id,
                    'name_ar' => 'إدارة تعليم ' . $area->name_ar,
                    'name_en' => $area->name_en . ' Education Directorate',
                    'is_active' => true,
                ]
            );
        });
    }
}
