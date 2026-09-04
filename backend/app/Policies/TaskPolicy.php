<?php

namespace App\Policies;

use App\Enums\TaskRaciRole;
use App\Models\Task;
use App\Models\User;

/**
 * Cycle Craft ERP role matrix for the Task model.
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

    public function changeStatus(User $user, Task $task): bool
    {
        if ($user->hasExactRole('admin')) {
            return true;
        }

        if ($user->isManager()) {
            return $this->managesProject($user, $task);
        }

        // Engineer: tasks they created OR any task they actively work on.
        // "Actively" excludes the Informed role — an Informed assignee is only
        // kept in the loop and must not be able to advance the task's status
        // (Responsible / Accountable / Consulted may).
        if ($this->isCreator($user, $task)) {
            return true;
        }

        $employeeId = $user->employee?->id;
        if ($employeeId === null) {
            return false;
        }

        return $task->assignments()
            ->where('employee_id', $employeeId)
            ->where('raci_role', '!=', TaskRaciRole::Informed->value)
            ->exists();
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
