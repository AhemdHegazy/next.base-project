<?php

namespace Database\Seeders;

use App\Enums\TaskRaciRole;
use App\Models\Employee;
use App\Models\Project;
use App\Models\Task;
use App\Models\TaskAssignment;
use App\Models\TaskComment;
use App\Models\TaskStatus;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

/**
 * Demo tasks spanning every task status, each with the full RACI set
 * (responsible / accountable / consulted / informed) across distinct
 * employees, reporters drawn from admin / manager / engineer, a mix of
 * on-time and overdue due dates, and a few comments.
 *
 * Idempotent: tasks keyed on (project_id, title); assignments via the
 * unique (task_id, employee_id, raci_role) constraint; comments guarded by
 * an existence check so re-runs don't pile up.
 */
class DemoTasksSeeder extends Seeder
{
    public function run(): void
    {
        DB::transaction(function (): void {
            foreach ($this->taskSpecs() as $spec) {
                $project = Project::where('code', $spec['project'])->first();
                if ($project === null) {
                    continue;
                }

                $task = Task::firstOrCreate(
                    ['project_id' => $project->id, 'title' => $spec['title']],
                    [
                        'description' => $spec['description'],
                        'task_status_id' => $this->statusId($spec['status']),
                        'reporter_user_id' => $this->userId($spec['reporter']),
                        // FEAT-005: single due date — admin date wins, else engineer.
                        'due_date' => $spec['admin_due'] ?? $spec['engineer_due'],
                        'order' => $spec['order'],
                    ],
                );

                $this->assignRaci($task, $spec['raci']);
                $this->seedComments($task, $spec['comments']);
            }
        });
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    private function taskSpecs(): array
    {
        // Today (seed reference) is 2026-06-14: due dates < that are overdue.
        return [
            [
                'project' => 'DEMO-HL1', 'title' => 'Kick-off & scope freeze',
                'status' => 'Completed', 'reporter' => 'admin@cyclecraft.local',
                'admin_due' => '2026-03-01', 'engineer_due' => '2026-03-05', 'order' => 1,
                'description' => 'Agree scope and deliverables with the client.',
                'raci' => [
                    'responsible' => 'DEMO-E05', 'accountable' => 'CCT-0002',
                    'consulted' => 'DEMO-E06', 'informed' => 'CCT-0003',
                ],
                'comments' => [
                    ['manager@cyclecraft.local', 'Scope signed off by the client.'],
                    ['admin@cyclecraft.local', 'Archived the signed scope document.'],
                ],
            ],
            [
                'project' => 'DEMO-HL1', 'title' => 'Foundation analysis model',
                'status' => 'In Progress', 'reporter' => 'manager@cyclecraft.local',
                'admin_due' => '2026-06-20', 'engineer_due' => '2026-06-18', 'order' => 2,
                'description' => 'Build and verify the foundation analysis model.',
                'raci' => [
                    'responsible' => 'DEMO-E06', 'accountable' => 'CCT-0002',
                    'consulted' => 'DEMO-E05', 'informed' => 'DEMO-E01',
                ],
                'comments' => [
                    ['engineer@cyclecraft.local', 'Mesh refined around the core walls.'],
                ],
            ],
            [
                'project' => 'DEMO-HL1', 'title' => 'Peer review of calculations',
                'status' => 'Submitted', 'reporter' => 'engineer@cyclecraft.local',
                'admin_due' => '2026-06-12', 'engineer_due' => '2026-06-10', 'order' => 3,
                'description' => 'Independent check of the structural calculations.',
                'raci' => [
                    'responsible' => 'DEMO-E01', 'accountable' => 'CCT-0002',
                    'consulted' => 'DEMO-E05', 'informed' => 'DEMO-E06',
                ],
                'comments' => [],
            ],
            [
                'project' => 'DEMO-HL1', 'title' => 'Issue drawing package',
                'status' => 'To Do', 'reporter' => 'admin@cyclecraft.local',
                'admin_due' => '2026-07-01', 'engineer_due' => '2026-06-28', 'order' => 4,
                'description' => 'Compile and issue the final drawing package.',
                'raci' => [
                    'responsible' => 'DEMO-E05', 'accountable' => 'CCT-0002',
                    'consulted' => 'DEMO-E01', 'informed' => 'DEMO-E04',
                ],
                'comments' => [],
            ],

            // Tasks on the over-hours project — DemoTimesheetsSeeder allocates
            // some of DEMO-E02's logged hours to these so task logged-hours > 0.
            [
                'project' => 'DEMO-OH1', 'title' => 'Steel connection detailing',
                'status' => 'In Progress', 'reporter' => 'manager@cyclecraft.local',
                'admin_due' => '2026-05-30', 'engineer_due' => '2026-05-28', 'order' => 1,
                'description' => 'Detail all moment and shear connections.',
                'raci' => [
                    'responsible' => 'DEMO-E02', 'accountable' => 'CCT-0002',
                    'consulted' => 'DEMO-E03', 'informed' => 'CCT-0003',
                ],
                'comments' => [
                    ['engineer@cyclecraft.local', 'Running long — connection count higher than estimated.'],
                ],
            ],
            [
                'project' => 'DEMO-OH1', 'title' => 'Bolt schedule',
                'status' => 'To Do', 'reporter' => 'engineer@cyclecraft.local',
                'admin_due' => '2026-06-25', 'engineer_due' => '2026-06-22', 'order' => 2,
                'description' => 'Produce the project bolt schedule.',
                'raci' => [
                    'responsible' => 'DEMO-E02', 'accountable' => 'CCT-0002',
                    'consulted' => 'DEMO-E01', 'informed' => 'DEMO-E03',
                ],
                'comments' => [],
            ],

            // A completed-project task to round out the terminal status.
            [
                'project' => 'DEMO-CP1', 'title' => 'Final as-built handover',
                'status' => 'Completed', 'reporter' => 'admin@cyclecraft.local',
                'admin_due' => '2026-04-15', 'engineer_due' => '2026-04-12', 'order' => 1,
                'description' => 'Hand over the as-built set and close the project.',
                'raci' => [
                    'responsible' => 'DEMO-E06', 'accountable' => 'CCT-0002',
                    'consulted' => 'DEMO-E10', 'informed' => 'CCT-0003',
                ],
                'comments' => [
                    ['manager@cyclecraft.local', 'Client confirmed receipt — project closed.'],
                ],
            ],
        ];
    }

    /**
     * @param  array<string, string>  $raci  role => employee_code
     */
    private function assignRaci(Task $task, array $raci): void
    {
        foreach ($raci as $role => $code) {
            $employeeId = Employee::where('employee_code', $code)->value('id');
            if ($employeeId === null) {
                continue;
            }

            TaskAssignment::firstOrCreate([
                'task_id' => $task->id,
                'employee_id' => $employeeId,
                'raci_role' => TaskRaciRole::from($role)->value,
            ]);
        }
    }

    /**
     * @param  array<int, array{0:string,1:string}>  $comments  [user_email, body]
     */
    private function seedComments(Task $task, array $comments): void
    {
        foreach ($comments as [$email, $body]) {
            $userId = $this->userId($email);

            $exists = TaskComment::where('task_id', $task->id)
                ->where('comment', $body)
                ->exists();

            if (! $exists) {
                TaskComment::create([
                    'task_id' => $task->id,
                    'user_id' => $userId,
                    'comment' => $body,
                ]);
            }
        }
    }

    private function statusId(string $name): ?string
    {
        return TaskStatus::where('name', $name)->value('id');
    }

    private function userId(string $email): ?string
    {
        return User::where('email', $email)->value('id');
    }
}
