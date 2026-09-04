<?php

namespace App\Policies;

use App\Enums\AccessPermission;
use App\Enums\TimesheetStatus;
use App\Models\Timesheet;
use App\Models\User;
use App\Services\AccessService;
use App\Services\ManagerScopeService;

/**
 * Rigid ERP role matrix for the Timesheet model.
 *
 *               | viewAny | view              | update                  | submit | approve / reject / reopen | salary
 *  -------------|---------|-------------------|-------------------------|--------|---------------------------|--------
 *  admin        | ✅      | ✅                | ✅ (any with open days) | own    | ✅ (never own)            | ✅
 *  manager      | ✅      | self + reach      | ❌                      | own    | ✅ reach only, never own  | ❌
 *  user (eng.)  | ✅ own  | own               | own (if open days)      | own    | ❌ (can't approve own)    | ❌
 *
 * A manager's reach is project-led: engineers on projects the manager leads
 * (via `ManagerScopeService`, backed by the `project_manager` pivot), plus
 * the manager themselves. HR direct reports are not part of the reach. The
 * two non-role guards still bind managers exactly as they bind admins: a
 * timesheet must have an open day to change, an unapproved draft to delete,
 * and nobody ever approves their own.
 *
 * Since partial submit, editability is a property of the DAY, not the sheet.
 * This policy answers only "may this user touch this sheet at all" (a 403);
 * TimesheetService decides which days may actually change and returns a 422
 * naming the locked date.
 *
 * `viewSalary`/`viewAnySalary` stay literal-admin-only (`hasExactRole`): pay
 * figures never appear anywhere in Time Tracking for a manager or an
 * engineer, regardless of reach.
 */
class TimesheetPolicy
{
    public function __construct(
        private readonly ManagerScopeService $managerScope,
        private readonly AccessService $access,
    ) {
    }

    public function viewAny(User $user): bool
    {
        // Every authenticated role gets a list — the controller scopes
        // it differently per role.
        return true;
    }

    public function view(User $user, Timesheet $timesheet): bool
    {
        if ($this->ownsTimesheet($user, $timesheet)) {
            return true;
        }

        if (! $this->access->can($user, AccessPermission::TimesheetsView)) {
            return false;
        }

        if ($user->hasExactRole('admin')) {
            return true;
        }

        return $user->isManager() && $this->inManagerReach($user, $timesheet);
    }

    /**
     * Weekly pay preview for a single timesheet.
     *
     * Exact-role check on purpose. A manager may have reach over this
     * timesheet's hours elsewhere in this policy, but Time Tracking shows
     * hours only — the money lives in Payroll. An engineer is denied their
     * own preview for the same reason: the grid is not where anyone reads
     * salary.
     */
    public function viewSalary(User $user, Timesheet $timesheet): bool
    {
        return $this->access->canSeeCompensation($user);
    }

    /**
     * Per-employee monthly pay preview (the Monthly Summary tab).
     */
    public function viewAnySalary(User $user): bool
    {
        return $this->access->canSeeCompensation($user);
    }

    public function create(User $user): bool
    {
        // Engineers create their own; admins can create on anyone's behalf.
        return $user->isUser() || $user->isAdmin() || $user->isManager();
    }

    public function update(User $user, Timesheet $timesheet): bool
    {
        if (! $timesheet->hasOpenDays()) {
            return false;
        }

        // Reviewers never edit someone else's hours — only admins and the
        // owning engineer can. A manager reviews, approves, or sends back.
        if ($user->hasExactRole('admin')) {
            return true;
        }

        return $this->ownsTimesheet($user, $timesheet);
    }

    public function delete(User $user, Timesheet $timesheet): bool
    {
        // Only drafts owned by the engineer can be deleted. Admins can
        // delete any draft for cleanup.
        //
        // The watermark check is belt-and-braces: reopen() can leave a sheet
        // in Draft, and dropping a week that still holds approved hours
        // would take paid time with it.
        if ($timesheet->status !== TimesheetStatus::Draft || $timesheet->approved_through !== null) {
            return false;
        }

        return $user->hasExactRole('admin') || $this->ownsTimesheet($user, $timesheet);
    }

    public function submit(User $user, Timesheet $timesheet): bool
    {
        // Only the engineer themselves submits — managers don't push
        // someone else's timesheet through.
        return $this->ownsTimesheet($user, $timesheet);
    }

    public function approve(User $user, Timesheet $timesheet): bool
    {
        // No self-approval, ever — the customer's process requires a
        // second pair of eyes. Sits outside the role branches so it binds
        // admins and managers alike.
        if ($this->ownsTimesheet($user, $timesheet)) {
            return false;
        }

        if ($user->hasExactRole('admin')) {
            return true;
        }

        return $user->isManager() && $this->inManagerReach($user, $timesheet);
    }

    /**
     * Walking an approved lock back is a reviewer action, not an engineer
     * one — same rule as approve(), self-service included in the ban. An
     * engineer who could reopen their own approved week could rewrite hours
     * that payroll has already paid.
     */
    public function reopen(User $user, Timesheet $timesheet): bool
    {
        return $this->approve($user, $timesheet);
    }

    // ----------------------------------------------------------------
    // Helpers
    // ----------------------------------------------------------------

    private function ownsTimesheet(User $user, Timesheet $timesheet): bool
    {
        return $user->employee?->id === $timesheet->employee_id;
    }

    /** The timesheet's employee is on a project this manager leads. */
    private function inManagerReach(User $user, Timesheet $timesheet): bool
    {
        return in_array(
            $timesheet->employee_id,
            $this->managerScope->scopedEmployeeIds($user),
            true,
        );
    }
}
