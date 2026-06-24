<?php

namespace Database\Seeders;

use App\Models\Client;
use App\Models\Employee;
use App\Models\Project;
use App\Models\ProjectKind;
use App\Models\ProjectStatus;
use App\Models\Service;
use Illuminate\Database\Seeder;

/**
 * Phase 2 — seeds a handful of real-looking projects from the
 * customer's existing data. Must run AFTER `ClientSeeder`,
 * `ServiceSeeder`, and `ProjectKindSeeder` — the project rows need
 * valid FKs for client / service / project_kind.
 */
class ProjectSeeder extends Seeder
{
    public function run(): void
    {
        // Resolve the reference rows once so the per-project lookups
        // don't fan out into N extra queries. firstOrCreate guarantees
        // the rows exist even if the seeders were run out of order.
        $concrete = ProjectKind::firstOrCreate(['code' => 'C'], ['name' => 'Concrete']);
        $technical = ProjectKind::firstOrCreate(['code' => 'T'], ['name' => 'Technical']);

        // Default project status — created by ProjectStatusSeeder, but
        // firstOrCreate guards against out-of-order seeding.
        $activeStatus = ProjectStatus::firstOrCreate(
            ['name' => 'Active'],
            ['color' => '#2563eb', 'order' => 1, 'is_default' => true, 'is_terminal' => false],
        );

        $clients = [
            'AlDAU' => Client::firstOrCreate(['name_en' => 'AlDAU'], ['status' => 'active']),
            'Verde' => Client::firstOrCreate(['name_en' => 'Verde'], ['status' => 'active']),
            'CIB' => Client::firstOrCreate(['name_en' => 'CIB'], ['status' => 'active']),
            'SBG' => Client::firstOrCreate(['name_en' => 'SBG'], ['status' => 'active']),
            'TAP' => Client::firstOrCreate(['name_en' => 'TAP'], ['status' => 'active']),
        ];

        $services = [
            'Concrete Design' => Service::firstOrCreate(['name_en' => 'Concrete Design'], ['is_active' => true]),
            'Technical Report' => Service::firstOrCreate(['name_en' => 'Technical Report'], ['is_active' => true]),
            'Steel Design' => Service::firstOrCreate(['name_en' => 'Steel Design'], ['is_active' => true]),
            'Site Supervision' => Service::firstOrCreate(['name_en' => 'Site Supervision'], ['is_active' => true]),
        ];

        $projects = [
            [
                'code' => '25-BLD3',
                'name' => 'BLD03 - ALDAU',
                'client_id' => $clients['AlDAU']->id,
                'service_id' => $services['Concrete Design']->id,
                'project_kind_id' => $concrete->id,
            ],
            [
                'code' => '23-M01',
                'name' => 'VERDE — Mega Mall',
                'client_id' => $clients['Verde']->id,
                'service_id' => $services['Concrete Design']->id,
                'project_kind_id' => $concrete->id,
            ],
            [
                'code' => '24-R24',
                'name' => 'CIB — Merryland',
                'client_id' => $clients['CIB']->id,
                'service_id' => $services['Technical Report']->id,
                'project_kind_id' => $technical->id,
            ],
            [
                'code' => '25-ST71',
                'name' => 'SBG Steel-to-Concrete',
                'client_id' => $clients['SBG']->id,
                'service_id' => $services['Steel Design']->id,
                'project_kind_id' => $technical->id,
            ],
            [
                'code' => '25-BLD4',
                'name' => 'Villa Sahrawy',
                'client_id' => $clients['TAP']->id,
                'service_id' => $services['Site Supervision']->id,
                'project_kind_id' => $concrete->id,
            ],
        ];

        $created = collect($projects)->map(
            fn (array $row) => Project::firstOrCreate(
                ['code' => $row['code']],
                array_merge($row, ['project_status_id' => $activeStatus->id]),
            ),
        );

        // Assign every active employee to the first 3 projects so the
        // timesheet grid has rows to render. The seeded engineer will
        // be on all of them.
        $assignedAt = now()->toDateString();
        $assignableEmployees = Employee::active()->get();

        foreach ($created->take(3) as $project) {
            foreach ($assignableEmployees as $employee) {
                $project->employees()->syncWithoutDetaching([
                    $employee->id => [
                        'role' => 'member',
                        'assigned_at' => $assignedAt,
                    ],
                ]);
            }
        }
    }
}
