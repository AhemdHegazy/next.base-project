<?php

namespace App\Services;

use App\Models\Employee;
use App\Models\Project;
use App\Models\Task;
use App\Models\TaskAssignment;
use App\Models\TaskStatus;
use App\Models\User;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\ValidationException;

class TaskService
{
    public function __construct(
        private readonly TaskRaciChainService $chain,
    ) {}

    public function list(User $user, array $filters = []): LengthAwarePaginator
    {
        $perPage = min((int) ($filters['per_page'] ?? 25), 100);

        $query = Task::query()
            // `assignments.employee.user` (not just `.employee`): the chain
            // needs to know which holders can actually log in, and the
            // per-viewer status fields on TaskResource would otherwise go
            // N+1 across every card on the board.
            ->with(['status', 'reporter', 'assignments.employee.user', 'project.client', 'project.projectManager', 'project.managers'])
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

        // Status filtering stays on the task's REAL status. The per-viewer
        // status (TaskResource::viewer_status) is a render-time concern only —
        // making it filterable would mean every list query had to know who is
        // asking, and "status" would stop meaning one thing server-side.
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

        // Due-date range filtering against the single `due_date` column.
        if (!empty($filters['due_from'])) {
            $query->whereDate('due_date', '>=', $filters['due_from']);
        }

        if (!empty($filters['due_to'])) {
            $query->whereDate('due_date', '<=', $filters['due_to']);
        }

        if (!empty($filters['overdue'])) {
            $today = now()->toDateString();

            if ($filters['overdue'] === 'only') {
                $query->whereNotNull('due_date')
                    ->whereDate('due_date', '<=', $today)
                    ->whereHas('status', fn ($q) => $q->where('shows_overdue_badge', true));
            } elseif ($filters['overdue'] === 'exclude') {
                $query->where(function ($q) use ($today): void {
                    $q->whereNull('due_date')
                        ->orWhereDate('due_date', '>', $today)
                        ->orWhereHas('status', fn ($s) => $s->where('shows_overdue_badge', false));
                });
            }
        }

        $allowedSorts = ['title', 'created_at', 'due_date', 'order'];
        $sort         = in_array($filters['sort'] ?? null, $allowedSorts, true) ? $filters['sort'] : 'due_date';
        $direction    = array_key_exists('direction', $filters)
            ? (($filters['direction'] ?? 'asc') === 'desc' ? 'desc' : 'asc')
            : ($sort === 'created_at' ? 'desc' : 'asc');

        if ($sort === 'due_date') {
            // Soonest first; undated tasks sink to the bottom. `order` is the
            // kanban drag rank and only breaks ties (same / missing due date).
            $query->orderByRaw('due_date IS NULL')
                ->orderBy('due_date', $direction)
                ->orderBy('order')
                ->orderBy('id');
        } else {
            $query->orderBy($sort, $direction);
        }

        return $query->paginate($perPage, ['*'], 'page', $filters['page'] ?? 1);
    }

    public function listByProject(User $user, string $projectId, array $filters = []): LengthAwarePaginator
    {
        $filters['project_id'] = $projectId;

        return $this->list($user, $filters);
    }

    /**
     * Distinct engineers + managers who appear on RACI assignments for
     * tasks the caller can see — powers the assignee filter for engineers
     * who cannot reach `/employees/options`.
     */
    public function assigneeFilterOptions(User $user): Collection
    {
        $visibleTaskIds = Task::query()->forUser($user)->select('tasks.id');

        return Employee::query()
            ->with('user')
            ->where('status', 'active')
            ->whereHas(
                'user',
                fn ($q) => $q->whereIn('role', ['user', 'manager']),
            )
            ->whereIn('id', function ($sub) use ($visibleTaskIds): void {
                $sub->select('employee_id')
                    ->from('task_assignments')
                    ->whereIn('task_id', $visibleTaskIds);
            })
            ->orderBy('full_name_en')
            ->get();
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

            // Admins and managers may create on any project (the task-form
            // picker is unscoped by client). Engineers stay membership-gated.
            if ($reporter->isUser()) {
                $this->assertProjectMembership($reporter, $data['project_id']);
            }

            $task = Task::create(array_merge(
                collect($data)->except(['assignments', 'client_id'])->toArray(),
                ['reporter_user_id' => $reporter->id],
            ));

            if (!empty($data['assignments'])) {
                $this->syncAssignments($task, $data['assignments'], $reporter);
            }

            // Start the chain at the first populated RACI role. Only those
            // holders are told — everybody further down the chain hears about
            // it when the task actually reaches them.
            $task->load('assignments.employee.user', 'project');
            $this->chain->start($task, $reporter);

            return $task->load(['status', 'assignments.employee.user', 'reporter', 'project.client', 'project.projectManager', 'project.managers']);
        });
    }

    public function updateTask(Task $task, array $data, User $actor): Task
    {
        return DB::transaction(function () use ($task, $data, $actor): Task {
            if (
                isset($data['project_id'])
                && $data['project_id'] !== $task->project_id
            ) {
                if ($actor->isAdmin() || $actor->isManager()) {
                    // unrestricted — picker lists every project for the client
                } elseif ($actor->isUser()) {
                    $this->assertProjectMembership($actor, $data['project_id']);
                }
            }

            $task->update(collect($data)->except(['assignments', 'client_id'])->toArray());

            if (array_key_exists('assignments', $data)) {
                $diff = $this->syncAssignments($task, $data['assignments'] ?? [], $actor);

                // Re-derive chain state and notify only the people the edit
                // actually moved. This replaces the old blanket "notify every
                // assignee on every save", which would have fired a full round
                // of bells every time somebody fixed a typo in the title.
                $this->chain->reconcile($task, $diff, $actor);
            }

            return $task->fresh(['status', 'assignments.employee.user', 'reporter', 'project.client', 'project.projectManager', 'project.managers', 'attachments', 'comments.user']);
        });
    }

    /**
     * Move a task to a new status.
     *
     * A terminal status means "my part is done", not necessarily "the task is
     * done": the chain only advances once every holder of the active RACI role
     * has said so. Anything non-terminal un-marks the actor's completion.
     * Tasks with no RACI assignments at all are chain-inert and just get the
     * plain status write they always got.
     */
    public function changeStatus(Task $task, string $statusId, User $actor): Task
    {
        return DB::transaction(function () use ($task, $statusId, $actor): Task {
            $task->load('assignments.employee.user', 'project', 'reporter');

            $target = TaskStatus::find($statusId);
            $active = $this->chain->activeRole($task);

            // Chain-inert task (no RACI at all), or a status we can't resolve:
            // the plain status write this endpoint has always done.
            if ($target === null || ($active === null && ! $task->chainIsFinished())) {
                $task->update(['task_status_id' => $statusId]);

                return $task->fresh(['status', 'assignments.employee.user', 'reporter', 'project.client', 'project.projectManager', 'project.managers']);
            }

            if ($target->is_terminal && $active !== null) {
                // Deliberately do NOT write the status first. On a stage with
                // two holders, the first one to finish must not flip the task
                // to Completed for the other — completeStage() writes the
                // status itself, and only once the whole stage is done.
                $this->chain->completeStage($task, $target, $actor);
            } else {
                $task->update(['task_status_id' => $statusId]);
                $this->chain->reopenStage($task, $actor);
            }

            return $task->fresh(['status', 'assignments.employee.user', 'reporter', 'project.client', 'project.projectManager', 'project.managers']);
        });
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
     * Reconcile a task's RACI rows against the submitted set.
     *
     * This is an upsert keyed on (employee_id, raci_role) — the natural key
     * the table already enforces a unique index on — NOT the delete-all /
     * recreate it used to be. Rows present in both sets are left completely
     * untouched, which is what lets per-assignment `completed_at` (and stable
     * assignment ids) survive an unrelated edit to the task.
     *
     * @return array{added: list<TaskAssignment>, removed: list<TaskAssignment>}
     */
    private function syncAssignments(Task $task, array $assignments, User $actor): array
    {
        // Create already passed TaskPolicy::create. editAssignments is
        // lead-scoped and would 403 a manager creating a task on a
        // client project they don't lead — the New Task picker lists
        // every project for the chosen client.
        if (! $task->wasRecentlyCreated) {
            Gate::forUser($actor)->authorize('editAssignments', $task);
        }

        $projectMemberIds = $task->project->employees()->pluck('employees.id')->toArray();

        $invalidIds = [];
        foreach ($assignments as $a) {
            if (!in_array($a['employee_id'], $projectMemberIds)) {
                $invalidIds[] = $a['employee_id'];
            }
        }

        if (!empty($invalidIds)) {
            throw ValidationException::withMessages([
                'assignments' => ['Every RACI employee must be assigned to the selected project.'],
            ]);
        }

        // Snapshot which roles the chain has already walked past BEFORE any
        // rows move — asking mid-mutation would measure a half-written set.
        $passedRoles = array_values(array_filter(
            \App\Enums\TaskRaciRole::chain(),
            fn (\App\Enums\TaskRaciRole $r) => $this->chain->rolePassed($task, $r),
        ));

        $key = fn (string $employeeId, string $role): string => $employeeId . ':' . $role;

        $desired = [];
        foreach ($assignments as $a) {
            $role = $a['raci_role'] instanceof \BackedEnum ? $a['raci_role']->value : (string) $a['raci_role'];
            $desired[$key($a['employee_id'], $role)] = ['employee_id' => $a['employee_id'], 'raci_role' => $role];
        }

        $existing = $task->assignments()->get()
            ->keyBy(fn (TaskAssignment $a) => $key($a->employee_id, $a->raci_role->value));

        $removed = $existing->reject(fn ($a, string $k) => array_key_exists($k, $desired))->values();

        if ($removed->isNotEmpty()) {
            $task->assignments()->whereIn('id', $removed->pluck('id')->all())->delete();
        }

        $added = [];
        foreach ($desired as $k => $row) {
            if ($existing->has($k)) {
                continue;
            }

            $role = \App\Enums\TaskRaciRole::from($row['raci_role']);

            $added[] = TaskAssignment::create([
                'task_id'     => $task->id,
                'employee_id' => $row['employee_id'],
                'raci_role'   => $role,
                // Someone dropped into a role the chain has ALREADY walked
                // past is born complete. Otherwise a later reopen would
                // deadlock waiting on a stage that finished before they existed.
                'completed_at' => in_array($role, $passedRoles, true) ? now() : null,
            ]);
        }

        $task->unsetRelation('assignments');

        return ['added' => $added, 'removed' => $removed->all()];
    }
}
