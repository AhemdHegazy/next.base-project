<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;

class RolesPermissionsSeeder extends Seeder
{
    public function run(): void
    {
        app()[\Spatie\Permission\PermissionRegistrar::class]->forgetCachedPermissions();

        $permissions = [
            'manage-areas',
            'manage-districts',
            'manage-departments',
            'manage-schools',
            'manage-teachers',
            'manage-students',
            'manage-managers',
            'manage-admins',
            'manage-assignments',
            'manage-activities',
            'manage-roles',
            'manage-assessments',
            'manage-journeys',
            'manage-tasks',
            'manage-settings',
            'view-logs',
            'view-reports',
            'view-own-profile',
            'grade-students',
            'view-students',
            'view-own-grades',
        ];

        foreach ($permissions as $permission) {
            Permission::firstOrCreate(['name' => $permission, 'guard_name' => 'sanctum']);
        }

        $adminRole = Role::firstOrCreate(['name' => 'admin', 'guard_name' => 'sanctum']);
        $adminRole->syncPermissions($permissions);

        $managerRole = Role::firstOrCreate(['name' => 'manager', 'guard_name' => 'sanctum']);
        $managerRole->syncPermissions([
            'manage-departments',
            'manage-schools',
            'manage-teachers',
            'manage-students',
            'view-reports',
            'view-own-profile',
        ]);

        $teacherRole = Role::firstOrCreate(['name' => 'teacher', 'guard_name' => 'sanctum']);
        $teacherRole->syncPermissions([
            'grade-students',
            'view-students',
            'view-own-profile',
        ]);

        $studentRole = Role::firstOrCreate(['name' => 'student', 'guard_name' => 'sanctum']);
        $studentRole->syncPermissions([
            'view-own-grades',
            'view-own-profile',
        ]);
    }
}
