<?php

namespace App\Policies;

use App\Enums\TaskRaciRole;
use App\Models\Task;
use App\Models\User;

class TaskPolicy
{
    public function viewAny(User $user): bool
    {
        // Visibility is scoped per-record by Task::scopeForUser on the query.
        return true;
    }

    public function view(User $user, Task $task): bool
    {
        if ($user->isAdmin()) {
            return true;
        }

        if ($user->isManager()) {
            return $this->managesProject($user, $task);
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
        if ($user->isAdmin()) {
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
        if ($user->isAdmin()) {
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
        if ($user->isAdmin()) {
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
        if ($user->isAdmin()) {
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
        if ($user->isAdmin()) {
            return true;
        }

        $employeeId = $user->employee?->id;

        if ($user->isManager()) {
            return $employeeId !== null
                && $task->project->employees()->where('employees.id', $employeeId)->exists();
        }

        // Engineer: tasks they created OR any task they are assigned to.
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
     * The manager is assigned to the task's project.
     */
    private function managesProject(User $user, Task $task): bool
    {
        $employeeId = $user->employee?->id;

        return $employeeId !== null
            && ($task->project?->managers()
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
