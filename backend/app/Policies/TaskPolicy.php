<?php

namespace App\Policies;

use App\Enums\TaskRaciRole;
use App\Models\Task;
use App\Models\User;
use App\Services\TaskRaciChainService;
use Illuminate\Support\Collection;

/**
 * Rigid ERP role matrix for the Task model.
 *
 *               | viewAny | view (scoped)         | create | update / changeStatus / editAssignments (scoped) | delete (scoped)                 | comment (scoped)
 *  -------------|---------|-----------------------|--------|----------------------------------------------------|----------------------------------|--------------------
 *  admin        | ✅      | ✅ (any)              | ✅     | ✅ (any)                                            | ✅ (any)                        | ✅ (any)
 *  manager      | ✅      | ✅ if they lead it    | ✅     | ✅ if they lead it                                  | ✅ if led AND (own/engineer-made) | ✅ if they lead it
 *  user (eng.)  | ✅ scoped | own-created / RACI  | ✅     | own-created only                                   | own-created only                | own-created / assigned
 *
 * Manager admin-equivalence has been revoked here: every ability keys off
 * `hasExactRole('admin')` for the admin branch, with an explicit
 * `isManager()` branch. Every one of these `isManager()` branches was
 * already written this way — they were simply dormant, since `isAdmin()`
 * (true for managers under the now-revoked grant) always short-circuited
 * above them.
 *
 * `managesProject()` — used by update/delete/changeStatus/editAssignments
 * AND comment() — scopes to "leads this project" via the `project_manager`
 * pivot (NOT the legacy `project_manager_id` mirror column). `comment()`'s
 * manager branch used to be scoped to plain project TEAM membership
 * (`project->employees()`) instead, which is broader than PM-only and did
 * not nest inside `managesProject()`: a PM who wasn't staffed on their own
 * project's roster could delete its tasks but not comment on them. Fixed
 * to use the same `managesProject()` check as its siblings.
 *
 * `create()` stays `isAdmin() || isManager() || isUser()` unconverted on
 * purpose: it's already unconditional for every role, so the expression is
 * identical whether `isAdmin()` is grant-inclusive or literal. Project-scope
 * constraints for create are enforced downstream in the service (assignee
 * must be a project member), not here.
 *
 * `viewAny` is `true` for everyone — `Task::scopeForUser` narrows the list
 * query per role. That scope checks `$user->isAdmin()` inline and picked up
 * the narrower manager behaviour automatically once the (now-revoked)
 * admin-equivalence grant was removed from `User::hasRole()`.
 *
 * `changeStatus` is the one ability the RACI chain narrows (see
 * TaskRaciChainService). On a task with assignments, an engineer may move it
 * only while their own RACI role is the *active* stage — before then it is
 * not their turn, after then their part is already signed off. Two knock-on
 * effects worth knowing about:
 *
 *  - The Informed exclusion **moved**. It used to be absolute ("Informed may
 *    never advance a task"); it is now positional. Informed can close the
 *    chain when Informed is the active stage, because on an R→I task there is
 *    nobody else left to close it — but cannot act while Responsible is live.
 *
 *  - The engineer-**creator** shortcut does not apply to a chained task. Its
 *    author must not be able to jump their own hand-off order. It still
 *    applies to chain-inert tasks, which behave exactly as they always did.
 *
 * Everything else — `view`, `update`, `delete`, `editAssignments`, `comment`,
 * and `Task::scopeForUser` — is deliberately UNCHANGED by the chain. Every
 * person in the chain must keep seeing the task at every stage, including
 * after their own stage is done; that is how they see it as "Completed".
 */
class TaskPolicy
{
    public function viewAny(User $user): bool
    {
        // Visibility is scoped per-record by Task::scopeForUser on the query.
        return true;
    }

    public function view(User $user, Task $task): bool
    {
        if ($user->hasExactRole('admin')) {
            return true;
        }

        if ($user->isManager()) {
            // Lead OR roster member — same reach as ProjectPolicy::view so
            // the timesheet task picker / ticket detail work on projects
            // the manager logs time on without being the PM. Write
            // abilities below stay lead-only.
            return $this->managesProject($user, $task)
                || $this->isProjectMember($user, $task);
        }

        // Engineer: any task where they hold any RACI role OR that they created.
        $employeeId = $user->employee?->id;

        return $this->isCreator($user, $task)
            || ($employeeId !== null && $task->assignments()->where('employee_id', $employeeId)->exists());
    }

    public function create(User $user): bool
    {
        // Admin, manager and engineer may all create tasks. Project-scope
        // constraints (managed project / membership) are enforced in the
        // service when the target project is known.
        return $user->isAdmin() || $user->isManager() || $user->isUser();
    }

    public function update(User $user, Task $task): bool
    {
        if ($user->hasExactRole('admin')) {
            return true;
        }

        if ($user->isManager()) {
            return $this->managesProject($user, $task);
        }

        // Engineer: only tasks they created themselves.
        return $this->isCreator($user, $task);
    }

    public function delete(User $user, Task $task): bool
    {
        if ($user->hasExactRole('admin')) {
            return true;
        }

        if ($user->isManager()) {
            // Within a managed project, a manager may delete tasks they
            // created or tasks created by an engineer — never admin-created.
            return $this->managesProject($user, $task)
                && ($this->isCreator($user, $task) || $this->creatorIsEngineer($task));
        }

        // Engineer: only tasks they created themselves.
        return $this->isCreator($user, $task);
    }

    /**
     * Who may move a task through its statuses.
     *
     * Once a task has RACI assignments it is walking the sequential chain
     * (see TaskRaciChainService), and only the holders of the *currently
     * active* stage may act on it — plus admins and the project's PM, who can
     * always override. Engineers whose stage has not arrived yet, or has
     * already finished, get a disabled dropdown and an undraggable card.
     *
     * A task with no assignments at all is chain-inert and keeps the old
     * rule verbatim, so nothing about the pre-chain behaviour changes there.
     */
    public function changeStatus(User $user, Task $task): bool
    {
        if ($user->hasExactRole('admin')) {
            return true;
        }

        if ($user->isManager()) {
            return $this->managesProject($user, $task);
        }

        $employeeId = $user->employee?->id;
        if ($employeeId === null) {
            return $this->isCreator($user, $task);
        }

        $chain  = app(TaskRaciChainService::class);
        $active = $chain->activeRole($task);

        // --- Chain-inert task: the pre-chain rule, unchanged. ---
        // "Actively" excludes Informed — an Informed assignee on a task with
        // no real chain is only kept in the loop.
        if ($active === null && ! $task->chainIsFinished()) {
            return $this->isCreator($user, $task)
                || $this->assignmentsOf($task)->contains(
                    fn ($a) => $a->employee_id === $employeeId
                            && $a->raci_role !== TaskRaciRole::Informed,
                );
        }

        // --- Chain finished: reopening is an admin / PM decision. ---
        if ($task->chainIsFinished()) {
            return false;
        }

        // --- Chain active: the current stage's holders, and nobody else. ---
        // Note the creator branch is deliberately absent here: an engineer who
        // raises a task and hands the RACI to other people must not be able to
        // short-circuit their own chain. Note also that Informed CAN act when
        // Informed is the active stage — otherwise an R→I task could only ever
        // be closed by an admin.
        return $this->assignmentsOf($task)->contains(
            fn ($a) => $a->employee_id === $employeeId && $a->raci_role === $active,
        );
    }

    /**
     * Prefer the eager-loaded relation. TaskResource calls `can('changeStatus')`
     * once per row, so a fresh `->exists()` query here was a 100-query N+1 on
     * the kanban board; TaskService::list already loads `assignments.employee.user`.
     *
     * @return \Illuminate\Support\Collection<int, \App\Models\TaskAssignment>
     */
    private function assignmentsOf(Task $task): Collection
    {
        return $task->relationLoaded('assignments')
            ? $task->assignments
            : $task->assignments()->get();
    }

    /**
     * Whether the user may edit the RACI assignments of a task.
     */
    public function editAssignments(User $user, Task $task): bool
    {
        if ($user->hasExactRole('admin')) {
            return true;
        }

        if ($user->isManager()) {
            return $this->managesProject($user, $task);
        }

        // Engineer: only on tasks they created themselves.
        return $this->isCreator($user, $task);
    }

    public function comment(User $user, Task $task): bool
    {
        if ($user->hasExactRole('admin')) {
            return true;
        }

        if ($user->isManager()) {
            return $this->managesProject($user, $task);
        }

        // Engineer: tasks they created OR any task they are assigned to.
        $employeeId = $user->employee?->id;

        return $this->isCreator($user, $task)
            || ($employeeId !== null && $task->assignments()->where('employee_id', $employeeId)->exists());
    }

    /**
     * The acting user is the task's creator (reporter).
     */
    private function isCreator(User $user, Task $task): bool
    {
        return $task->reporter_user_id !== null
            && $task->reporter_user_id === $user->id;
    }

    /**
     * The manager leads the task's project (PM pivot).
     */
    private function managesProject(User $user, Task $task): bool
    {
        $employeeId = $user->employee?->id;

        return $employeeId !== null
            && ($task->project?->managers()
                ->where('employees.id', $employeeId)
                ->exists() ?? false);
    }

    /** The user is on the project's employee roster (timesheet assignment). */
    private function isProjectMember(User $user, Task $task): bool
    {
        $employeeId = $user->employee?->id;

        return $employeeId !== null
            && ($task->project?->employees()
                ->where('employees.id', $employeeId)
                ->exists() ?? false);
    }

    /**
     * The task was created by an engineer (role `user`). A null reporter is
     * treated as admin-owned/locked for safety, so this returns false.
     */
    private function creatorIsEngineer(Task $task): bool
    {
        return $task->reporter?->isUser() ?? false;
    }
}
