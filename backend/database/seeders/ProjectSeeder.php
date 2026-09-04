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

        // Keys match ClientSeeder — invented names, not real companies.
        $clients = [
            'Helios' => Client::firstOrCreate(['name_en' => 'Helios Bay Properties'], ['status' => 'active']),
            'Nilebridge' => Client::firstOrCreate(['name_en' => 'Nilebridge Developments'], ['status' => 'active']),
            'QasrAloun' => Client::firstOrCreate(['name_en' => 'Qasr Aloun Group'], ['status' => 'active']),
            'DeltaRidge' => Client::firstOrCreate(['name_en' => 'Delta Ridge Contracting'], ['status' => 'active']),
            'Sirius' => Client::firstOrCreate(['name_en' => 'Sirius Consult Partners'], ['status' => 'active']),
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
                'name' => 'BLD03 — Helios Bay',
                'client_id' => $clients['Helios']->id,
                'service_id' => $services['Concrete Design']->id,
                'project_kind_id' => $concrete->id,
            ],
            [
                'code' => '23-M01',
                'name' => 'Nilebridge — Riverside Mall',
                'client_id' => $clients['Nilebridge']->id,
                'service_id' => $services['Concrete Design']->id,
                'project_kind_id' => $concrete->id,
            ],
            [
                'code' => '24-R24',
                'name' => 'Qasr Aloun — Garden Quarter',
                'client_id' => $clients['QasrAloun']->id,
                'service_id' => $services['Technical Report']->id,
                'project_kind_id' => $technical->id,
            ],
            [
                'code' => '25-ST71',
                'name' => 'Delta Ridge Steel-to-Concrete',
                'client_id' => $clients['DeltaRidge']->id,
                'service_id' => $services['Steel Design']->id,
                'project_kind_id' => $technical->id,
            ],
            [
                'code' => '25-BLD4',
                'name' => 'Villa Sirius',
                'client_id' => $clients['Sirius']->id,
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
