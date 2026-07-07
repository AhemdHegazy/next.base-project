<?php

namespace Database\Seeders;

use App\Models\Department;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class ManagerSeeder extends Seeder
{
    public function run(): void
    {
        $password = Hash::make(env('MANAGER_PASSWORD', 'Manager@12345'));

        Department::with('area')->get()->each(function (Department $department) use ($password) {
            User::firstOrCreate(
                ['email' => "manager.dept{$department->id}@bis-futureskill.sa"],
                [
                    'name'          => 'منسق ' . ($department->name_ar ?: $department->name_en),
                    'password'      => $password,
                    'role'          => 'manager',
                    'area_id'       => $department->area_id,
                    'department_id' => $department->id,
                    'is_active'     => true,
                ],
            );
        });
    }
}
