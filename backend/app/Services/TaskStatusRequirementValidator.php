<?php

namespace App\Services;

use App\Enums\TaskRaciRole;
use App\Models\Task;
use App\Models\TaskStatus;
use Illuminate\Validation\Validator;

/**
 * Per-status gates for RACI roles and due date. Used by store / update /
 * change-status so a task cannot enter a status that needs a person or a
 * date it does not have.
 */
class TaskStatusRequirementValidator
{
    public function statusFor(?string $statusId): ?TaskStatus
    {
        if ($statusId) {
            return TaskStatus::query()->find($statusId);
        }

        return TaskStatus::query()->where('is_default', true)->first();
    }

    /**
     * @param  list<array{employee_id?: mixed, raci_role?: mixed}>  $assignments
     */
    public function validate(
        Validator $validator,
        ?TaskStatus $status,
        array $assignments,
        mixed $dueDate,
    ): void {
        if ($status === null) {
            return;
        }

        $presentRoles = [];
        foreach ($assignments as $assignment) {
            $role = $assignment['raci_role'] ?? null;
            if ($role instanceof TaskRaciRole) {
                $role = $role->value;
            }
            if (is_string($role) && $role !== '') {
                $presentRoles[$role] = true;
            }
        }

        foreach (TaskRaciRole::cases() as $role) {
            if (! $status->requiresRole($role)) {
                continue;
            }
            if (! isset($presentRoles[$role->value])) {
                $validator->errors()->add(
                    'assignments',
                    "At least one {$role->label()} employee is required for this status.",
                );
            }
        }

        if ($status->requires_due_date && $this->dueDateMissing($dueDate)) {
            $validator->errors()->add('due_date', 'A due date is required for this status.');
        }
    }

    /**
     * Duplicate-employee-per-role is always illegal, independent of status.
     *
     * @param  list<array{employee_id?: mixed, raci_role?: mixed}>  $assignments
     */
    public function validateUniquePairs(Validator $validator, array $assignments): void
    {
        $seen = [];

        foreach ($assignments as $assignment) {
            $role = $assignment['raci_role'] ?? null;
            if ($role instanceof TaskRaciRole) {
                $role = $role->value;
            }
            $employeeId = $assignment['employee_id'] ?? null;
            $key = "{$role}:{$employeeId}";
            if (isset($seen[$key])) {
                $validator->errors()->add('assignments', 'The same employee cannot be selected twice for the same RACI role.');

                return;
            }
            $seen[$key] = true;
        }
    }

    /**
     * @return list<array{employee_id: string, raci_role: string}>
     */
    public function assignmentSnapshot(Task $task): array
    {
        return $task->assignments->map(function ($assignment): array {
            $role = $assignment->raci_role;

            return [
                'employee_id' => (string) $assignment->employee_id,
                'raci_role' => $role instanceof TaskRaciRole ? $role->value : (string) $role,
            ];
        })->all();
    }

    private function dueDateMissing(mixed $dueDate): bool
    {
        if ($dueDate === null || $dueDate === '') {
            return true;
        }

        if ($dueDate instanceof \DateTimeInterface) {
            return false;
        }

        return false;
    }
}
