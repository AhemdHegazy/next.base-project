<?php

namespace App\Policies;

use App\Enums\TimesheetStatus;
use App\Models\Employee;
use App\Models\Timesheet;
use App\Models\User;

/**
 * RegD ERP role matrix for the Timesheet model.
 *
 *               | viewAny | view              | update              | submit | approve / reject | salary
 *  -------------|---------|-------------------|---------------------|--------|------------------|--------
 *  admin        | ✅      | ✅                | ✅ (any if editable) | own    | ✅ (never own)   | ✅
 *  manager      | ✅      | ✅                | ✅ (any if editable) | own    | ✅ (never own)   | ❌
 *  user (eng.)  | ✅ own  | own               | own (if editable)   | own    | ❌ (can't approve own) | ❌
 *
 * Managers are admin-equivalent — `User::hasRole('admin')` accepts them, so
 * every admin branch below grants them too. The two non-role guards still
 * bind managers exactly as they bind admins: a timesheet must be editable to
 * change, a draft to delete, and nobody ever approves their own.
 *
 * The salary column is the one deliberate exception to that equivalence: pay
 * figures never appear anywhere in Time Tracking for a manager or an
 * engineer, so those two abilities key off the *literal* stored role.
 */
class TimesheetPolicy
{
    public function viewAny(User $user): bool
    {
        // Every authenticated role gets a list — the controller scopes
        // it differently per role.
        return true;
    }

    public function view(User $user, Timesheet $timesheet): bool
    {
        if ($user->isAdmin()) {
            return true;
        }

        if ($this->ownsTimesheet($user, $timesheet)) {
            return true;
        }

        if ($user->isManager()) {
            return $this->isInReportingTree($timesheet, $user);
        }

        return false;
    }

    /**
     * Weekly pay preview for a single timesheet.
     *
     * Exact-role check on purpose. Managers are admin-equivalent everywhere
     * else in this policy, but Time Tracking shows hours only — the money
     * lives in Payroll. An engineer is denied their own preview for the same
     * reason: the grid is not where anyone reads salary.
     */
    public function viewSalary(User $user, Timesheet $timesheet): bool
    {
        return $user->hasExactRole('admin');
    }

    /**
     * Per-employee monthly pay preview (the Monthly Summary tab).
     * Literal admins only — see {@see viewSalary()}.
     */
    public function viewAnySalary(User $user): bool
    {
        return $user->hasExactRole('admin');
    }

    public function create(User $user): bool
    {
        // Engineers create their own; admins can create on anyone's behalf.
        return $user->isUser() || $user->isAdmin() || $user->isManager();
    }

    public function update(User $user, Timesheet $timesheet): bool
    {
        if (! $timesheet->isEditable()) {
            return false;
        }

        if ($user->isAdmin()) {
            return true;
        }

        return $this->ownsTimesheet($user, $timesheet);
    }

    public function delete(User $user, Timesheet $timesheet): bool
    {
        // Only drafts owned by the engineer can be deleted. Admins can
        // delete any draft for cleanup.
        if ($timesheet->status !== TimesheetStatus::Draft) {
            return false;
        }

        return $user->isAdmin() || $this->ownsTimesheet($user, $timesheet);
    }

    public function submit(User $user, Timesheet $timesheet): bool
    {
        // Only the engineer themselves submits — managers don't push
        // someone else's timesheet through.
        return $this->ownsTimesheet($user, $timesheet);
    }

    public function approve(User $user, Timesheet $timesheet): bool
    {
        // No self-approval, ever — even for admins. The customer's
        // existing process requires a second pair of eyes.
        if ($this->ownsTimesheet($user, $timesheet)) {
            return false;
        }

        if ($user->isAdmin()) {
            return true;
        }

        if ($user->isManager()) {
            return $this->isInReportingTree($timesheet, $user);
        }

        return false;
    }

    // ----------------------------------------------------------------
    // Helpers
    // ----------------------------------------------------------------

    private function ownsTimesheet(User $user, Timesheet $timesheet): bool
    {
        return $user->employee?->id === $timesheet->employee_id;
    }

    /**
     * True if the timesheet's employee reports (transitively) to the
     * given manager user. Bounded depth-walk to avoid loops.
     */
    private function isInReportingTree(Timesheet $timesheet, User $manager): bool
    {
        $managerEmployee = $manager->employee;
        if (! $managerEmployee) {
            return false;
        }

        $current = $timesheet->employee;
        $depthLimit = 10;

        while ($depthLimit-- > 0 && $current?->manager_id !== null) {
            if ($current->manager_id === $managerEmployee->id) {
                return true;
            }
            $current = $current->manager;
            if (! $current instanceof Employee) {
                return false;
            }
        }

        return false;
    }
}
