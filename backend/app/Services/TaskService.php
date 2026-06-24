<?php

namespace App\Services;

use App\Models\Project;
use App\Models\Task;
use App\Models\TaskAssignment;
use App\Models\TaskStatus;
use App\Models\User;
use App\Notifications\TaskAssignedNotification;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\ValidationException;

class TaskService
{
    public function list(User $user, array $filters = []): LengthAwarePaginator
    {
        $perPage = min((int) ($filters['per_page'] ?? 25), 100);

        $query = Task::query()
            ->with(['status', 'reporter', 'assignments.employee', 'project.client', 'project.projectManager'])
            ->withCount(['attachments', 'comments'])
            ->withSum('timeAllocations as logged_hours', 'hours');

        // Role scoping
        $query->forUser($user);

        // Filters. Project + client accept either a single id (legacy /
        // project-scoped callers) or an array (`*_ids` from the multi-select
        // filter bar); both are merged into one IN clause.
        $projectIds = array_filter((array) ($filters['project_ids'] ?? []));
        if (!empty($filters['project_id'])) {
            $projectIds[] = $filters['project_id'];
        }
        if (!empty($projectIds)) {
            $query->whereIn('project_id', array_values(array_unique($projectIds)));
        }

        $clientIds = array_filter((array) ($filters['client_ids'] ?? []));
        if (!empty($filters['client_id'])) {
            $clientIds[] = $filters['client_id'];
        }
        if (!empty($clientIds)) {
            $clientIds = array_values(array_unique($clientIds));
            $query->whereHas('project', fn ($q) => $q->whereIn('client_id', $clientIds));
        }

        if (!empty($filters['status_id'])) {
            $query->where('task_status_id', $filters['status_id']);
        }

        $assigneeIds = array_filter((array) ($filters['assignee_employee_ids'] ?? []));
        if (!empty($filters['assignee_employee_id'])) {
            $assigneeIds[] = $filters['assignee_employee_id'];
        }
        if (!empty($assigneeIds)) {
            $assigneeIds = array_values(array_unique($assigneeIds));
            $query->whereHas('assignments', fn ($q) => $q->whereIn('employee_id', $assigneeIds));
        }

        if (!empty($filters['raci_role'])) {
            $query->whereHas('assignments', fn ($q) => $q->where('raci_role', $filters['raci_role']));
        }

        if (!empty($filters['reporter_user_id'])) {
            $query->where('reporter_user_id', $filters['reporter_user_id']);
        }

        if (!empty($filters['search'])) {
            $term = '%' . $filters['search'] . '%';
            $query->where(function ($q) use ($term): void {
                $q->where('title', 'like', $term)
                    ->orWhere('description', 'like', $term);
            });
        }

        // Due-date range filtering. Defaults to the engineer due date —
        // the date engineers actually work to — unless `due_date_field`
        // explicitly selects `admin_due_date`.
        $dueField = ($filters['due_date_field'] ?? null) === 'admin_due_date'
            ? 'admin_due_date'
            : 'engineer_due_date';

        if (!empty($filters['due_from'])) {
            $query->whereDate($dueField, '>=', $filters['due_from']);
        }

        if (!empty($filters['due_to'])) {
            $query->whereDate($dueField, '<=', $filters['due_to']);
        }

        $allowedSorts = ['title', 'created_at', 'admin_due_date', 'engineer_due_date', 'order'];
        $sort         = in_array($filters['sort'] ?? null, $allowedSorts) ? $filters['sort'] : 'created_at';
        $direction    = ($filters['direction'] ?? 'desc') === 'asc' ? 'asc' : 'desc';

        $query->orderBy($sort, $direction);

        return $query->paginate($perPage, ['*'], 'page', $filters['page'] ?? 1);
    }

    public function listByProject(User $user, string $projectId, array $filters = []): LengthAwarePaginator
    {
        $filters['project_id'] = $projectId;

        return $this->list($user, $filters);
    }

    /**
     * Paginated rollup of every timesheet hour-slice logged against a
     * task, newest cell-date first, with the owning employee + timesheet
     * status so Task Detail can show a per-day / per-employee breakdown.
     * Authorization is the caller's responsibility (TaskPolicy@view).
     */
    public function timeAllocations(Task $task, array $filters = []): LengthAwarePaginator
    {
        $perPage = min((int) ($filters['per_page'] ?? 25), 100);

        $query = $task->timeAllocations()
            ->with(['entry.timesheet.employee'])
            ->join('timesheet_entries as te', 'te.id', '=', 'timesheet_entry_task_allocations.timesheet_entry_id')
            ->select('timesheet_entry_task_allocations.*')
            ->orderByDesc('te.work_date');

        if (!empty($filters['employee_id'])) {
            $employeeId = $filters['employee_id'];
            $query->whereHas('entry.timesheet', fn ($q) => $q->where('employee_id', $employeeId));
        }

        return $query->paginate($perPage, ['*'], 'page', $filters['page'] ?? 1);
    }

    public function createTask(array $data, User $reporter): Task
    {
        return DB::transaction(function () use ($data, $reporter): Task {
            if (empty($data['task_status_id'])) {
                $data['task_status_id'] = TaskStatus::where('is_default', true)->value('id');
            }

            // Managers may only create tasks in projects they manage; engineers
            // only on projects they belong to. Admins are unrestricted.
            if ($reporter->isManager()) {
                $this->assertManagesProject($reporter, $data['project_id']);
            } elseif ($reporter->isUser()) {
                $this->assertProjectMembership($reporter, $data['project_id']);
            }

            $task = Task::create(array_merge(
                collect($data)->except(['assignments'])->toArray(),
                ['reporter_user_id' => $reporter->id],
            ));

            if (!empty($data['assignments'])) {
                $this->syncAssignments($task, $data['assignments'], $reporter);
            }

            $this->notifyAssignees($task);

            return $task->load(['status', 'assignments.employee', 'reporter', 'project.client', 'project.projectManager']);
        });
    }

    public function updateTask(Task $task, array $data, User $actor): Task
    {
        return DB::transaction(function () use ($task, $data, $actor): Task {
            $task->update(collect($data)->except(['assignments'])->toArray());

            if (array_key_exists('assignments', $data)) {
                $assignments = $data['assignments'] ?? [];
                $this->syncAssignments($task, $assignments, $actor);
                $this->notifyAssignees($task);
            }

            return $task->fresh(['status', 'assignments.employee', 'reporter', 'project.client', 'project.projectManager', 'attachments', 'comments.user']);
        });
    }

    public function changeStatus(Task $task, string $statusId): Task
    {
        $task->update(['task_status_id' => $statusId]);

        return $task->fresh(['status']);
    }

    public function reorder(Task $task, int $order): Task
    {
        $task->update(['order' => $order]);

        return $task->fresh();
    }

    /**
     * Ensure the given user is a member of the target project. Used to gate
     * engineer-created tasks to projects they actually belong to.
     */
    private function assertProjectMembership(User $user, string $projectId): void
    {
        $employeeId = $user->employee?->id;

        $isMember = $employeeId !== null
            && Project::query()
                ->whereKey($projectId)
                ->whereHas('employees', fn ($q) => $q->where('employees.id', $employeeId))
                ->exists();

        if (!$isMember) {
            throw ValidationException::withMessages([
                'project_id' => ['You can only create tasks on projects you are a member of.'],
            ]);
        }
    }

    /**
     * Ensure the given manager leads the target project.
     */
    private function assertManagesProject(User $user, string $projectId): void
    {
        $employeeId = $user->employee?->id;

        $manages = $employeeId !== null
            && Project::query()
                ->whereKey($projectId)
                ->where('project_manager_id', $employeeId)
                ->exists();

        if (!$manages) {
            throw ValidationException::withMessages([
                'project_id' => ['You can only create tasks in projects you manage.'],
            ]);
        }
    }

    private function syncAssignments(Task $task, array $assignments, User $actor): void
    {
        // The actor must be allowed to edit this task's RACI assignments.
        Gate::forUser($actor)->authorize('editAssignments', $task);

        $projectMemberIds = $task->project->employees()->pluck('employees.id')->toArray();

        $invalidIds = [];
        foreach ($assignments as $a) {
            if (!in_array($a['employee_id'], $projectMemberIds)) {
                $invalidIds[] = $a['employee_id'];
            }
        }

        if (!empty($invalidIds)) {
            throw ValidationException::withMessages([
                'assignments' => ['The following employees are not assigned to this project: ' . implode(', ', $invalidIds)],
            ]);
        }

        $task->assignments()->delete();

        foreach ($assignments as $a) {
            TaskAssignment::create([
                'task_id'     => $task->id,
                'employee_id' => $a['employee_id'],
                'raci_role'   => $a['raci_role'],
            ]);
        }
    }

    private function notifyAssignees(Task $task): void
    {
        $task->load('assignments.employee.user', 'project');

        foreach ($task->assignments as $assignment) {
            $user = $assignment->employee->user ?? null;
            if ($user) {
                $user->notify(new TaskAssignedNotification($task, $assignment->raci_role));
            }
        }
    }
}
