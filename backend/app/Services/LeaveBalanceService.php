<?php

namespace App\Services;

use App\Models\Employee;
use App\Models\EmployeeLeaveBalance;
use App\Models\LeaveBalanceAdjustment;
use App\Models\LeaveType;
use App\Models\User;
use App\Notifications\LeaveBalanceAdjustedNotification;
use DomainException;
use Illuminate\Support\Facades\DB;

/**
 * The ONLY place that mutates employee_leave_balances.
 *
 * Reservation strategy: submitting a deducting request moves the days
 * into `pending_days`; approval moves them `pending → used`; rejection
 * or cancellation releases them. Every movement happens on a
 * `lockForUpdate()` row inside the caller's transaction, keyed by the
 * request's persisted `days_by_year` split, so concurrent approvals /
 * duplicate submissions can never double-spend.
 *
 * The reserve/commit/release methods MUST be called inside an open
 * transaction (they lock rows); adjust()/allocate() open their own.
 */
class LeaveBalanceService
{
    public function __construct(
        private readonly EmployeeService $employees,
    ) {}

    // ------------------------------------------------------------------
    // Reads
    // ------------------------------------------------------------------

    public function getOrCreate(string $employeeId, string $leaveTypeId, int $year): EmployeeLeaveBalance
    {
        return EmployeeLeaveBalance::query()->firstOrCreate([
            'employee_id' => $employeeId,
            'leave_type_id' => $leaveTypeId,
            'year' => $year,
        ]);
    }

    /**
     * Available days for one (employee, type, year) — 0 when no row
     * exists yet. Available = allocated + carried + adjustment − used − pending.
     */
    public function availableDays(string $employeeId, string $leaveTypeId, int $year): float
    {
        $balance = EmployeeLeaveBalance::query()
            ->where('employee_id', $employeeId)
            ->where('leave_type_id', $leaveTypeId)
            ->where('year', $year)
            ->first();

        return $balance ? $balance->available_days : 0.0;
    }

    // ------------------------------------------------------------------
    // Workflow movements — call inside a transaction only.
    // ------------------------------------------------------------------

    /**
     * Reserve the per-year split as pending days. Throws when any year
     * lacks sufficient balance (unless the type allows negative or
     * doesn't deduct at all — non-deducting types never reach here).
     *
     * @param  array<string, float>  $daysByYear
     */
    public function reserve(Employee $employee, LeaveType $type, array $daysByYear): void
    {
        foreach ($daysByYear as $year => $days) {
            $balance = $this->lockedBalance($employee->id, $type->id, (int) $year);

            if (! $type->allow_negative_balance && $balance->available_days < $days) {
                throw new DomainException(sprintf(
                    'Insufficient %s balance for %s: %.2f day(s) requested, %.2f available.',
                    $type->name_en,
                    $year,
                    $days,
                    max($balance->available_days, 0)
                ));
            }

            $balance->pending_days = round($balance->pending_days + $days, 2);
            $balance->save();
        }
    }

    /**
     * Release a previously reserved split (reject / cancel / re-edit).
     *
     * @param  array<string, float>  $daysByYear
     */
    public function release(Employee $employee, LeaveType $type, array $daysByYear): void
    {
        foreach ($daysByYear as $year => $days) {
            $balance = $this->lockedBalance($employee->id, $type->id, (int) $year);
            // Never go negative even if invariants were broken by a
            // manual DB edit — losing a phantom reservation is safer
            // than corrupting the ledger further.
            $balance->pending_days = round(max($balance->pending_days - $days, 0), 2);
            $balance->save();
        }
    }

    /**
     * Approval: move the reserved split from pending into used. The
     * availability re-check treats this request's own reservation as
     * released (an admin may have shrunk the balance while pending).
     *
     * @param  array<string, float>  $daysByYear
     */
    public function commit(Employee $employee, LeaveType $type, array $daysByYear): void
    {
        foreach ($daysByYear as $year => $days) {
            $balance = $this->lockedBalance($employee->id, $type->id, (int) $year);

            $availableExcludingThis = $balance->available_days + min($days, $balance->pending_days);
            if (! $type->allow_negative_balance && $availableExcludingThis < $days) {
                throw new DomainException(sprintf(
                    'Insufficient %s balance for %s at approval time: %.2f day(s) requested, %.2f available.',
                    $type->name_en,
                    $year,
                    $days,
                    max($availableExcludingThis, 0)
                ));
            }

            $balance->pending_days = round(max($balance->pending_days - $days, 0), 2);
            $balance->used_days = round($balance->used_days + $days, 2);
            $balance->save();
        }
    }

    /**
     * Approved-leave cancellation: give the used split back.
     *
     * @param  array<string, float>  $daysByYear
     */
    public function restoreUsed(Employee $employee, LeaveType $type, array $daysByYear): void
    {
        foreach ($daysByYear as $year => $days) {
            $balance = $this->lockedBalance($employee->id, $type->id, (int) $year);
            $balance->used_days = round(max($balance->used_days - $days, 0), 2);
            $balance->save();
        }
    }

    // ------------------------------------------------------------------
    // Admin management
    // ------------------------------------------------------------------

    /**
     * Manual balance edit (allocation / carry-forward / adjustment).
     * Audited in leave_balance_adjustments and notified to the employee.
     *
     * @param  array{allocated_days?: float, carried_forward_days?: float, adjustment_days?: float}  $changes
     */
    public function adjust(EmployeeLeaveBalance $balance, array $changes, string $reason, User $actor): EmployeeLeaveBalance
    {
        $editable = ['allocated_days', 'carried_forward_days', 'adjustment_days'];

        $updated = DB::transaction(function () use ($balance, $changes, $reason, $actor, $editable) {
            /** @var EmployeeLeaveBalance $locked */
            $locked = EmployeeLeaveBalance::query()->lockForUpdate()->findOrFail($balance->id);

            $old = [];
            $new = [];
            foreach ($editable as $field) {
                if (! array_key_exists($field, $changes)) {
                    continue;
                }
                $value = round((float) $changes[$field], 2);
                if (abs($value - (float) $locked->{$field}) < 0.001) {
                    continue;
                }
                $old[$field] = (float) $locked->{$field};
                $new[$field] = $value;
                $locked->{$field} = $value;
            }

            if ($new === []) {
                return $locked;
            }

            $locked->save();

            LeaveBalanceAdjustment::create([
                'balance_id' => $locked->id,
                'actor_id' => $actor->id,
                'old_values' => $old,
                'new_values' => $new,
                'reason' => $reason,
            ]);

            return $locked;
        });

        if ($updated->wasChanged($editable)) {
            $employeeUser = $updated->employee?->user;
            $employeeUser?->notify(new LeaveBalanceAdjustedNotification($updated, $reason));
        }

        return $updated->load(['employee', 'leaveType']);
    }

    /**
     * Create the year's balance rows for every ACTIVE employee that is
     * missing one. Seeds `allocated_days` from the type default unless
     * an override is passed. Optional `$roles` (`user` / `manager` /
     * `accountant`) narrows the run to those logins; optional
     * `$employeeIds` limits it to specific people and wins over `$roles`.
     * Optional `$userIds` (logins from the users table) is resolved to
     * employee rows — a login without an HR row gets a minimal one so
     * accountants can be allocated like everyone else. `$userIds` and
     * `$employeeIds` merge when both are sent. Empty lists mean every
     * active employee. Idempotent — existing rows are never touched.
     *
     * @param  list<string>  $roles
     * @param  list<string>  $employeeIds
     * @param  list<string>  $userIds
     * @return int number of rows created
     */
    public function bulkAllocate(
        int $year,
        ?string $leaveTypeId,
        User $actor,
        array $roles = [],
        array $employeeIds = [],
        ?float $allocatedDays = null,
        float $carriedForwardDays = 0,
        float $adjustmentDays = 0,
        array $userIds = [],
    ): int {
        $roles = array_values(array_filter($roles));
        $employeeIds = array_values(array_filter($employeeIds));
        $userIds = array_values(array_filter($userIds));

        if ($userIds !== []) {
            foreach (User::query()->whereIn('id', $userIds)->get() as $user) {
                $employeeIds[] = $this->employees->ensureEmployeeForUser($user)->id;
            }
            $employeeIds = array_values(array_unique($employeeIds));
        }

        // Types without a default stay skipped unless the caller picked
        // one type *and* supplied allocated_days (so a no-default type
        // can still be bulk-seeded).
        $requireDefault = $allocatedDays === null || $leaveTypeId === null;

        $types = LeaveType::query()
            ->active()
            ->where('deduct_from_balance', true)
            ->when($leaveTypeId, fn ($q) => $q->where('id', $leaveTypeId))
            ->when($requireDefault, fn ($q) => $q->whereNotNull('default_days_per_year'))
            ->get();

        $created = 0;
        $carried = round($carriedForwardDays, 2);
        $adjustment = round($adjustmentDays, 2);

        foreach ($types as $type) {
            $allocated = round($allocatedDays ?? (float) $type->default_days_per_year, 2);

            Employee::query()
                ->active()
                ->when(
                    $employeeIds !== [],
                    fn ($q) => $q->whereIn('employees.id', $employeeIds),
                )
                ->when(
                    $employeeIds === [] && $roles !== [],
                    fn ($q) => $q->whereHas(
                        'user',
                        fn ($u) => $u->whereIn('users.role', $roles),
                    ),
                )
                ->chunkById(200, function ($employees) use ($type, $year, $actor, $allocated, $carried, $adjustment, &$created) {
                    foreach ($employees as $employee) {
                        $balance = EmployeeLeaveBalance::query()->firstOrCreate(
                            [
                                'employee_id' => $employee->id,
                                'leave_type_id' => $type->id,
                                'year' => $year,
                            ],
                            [
                                'allocated_days' => $allocated,
                                'carried_forward_days' => $carried,
                                'adjustment_days' => $adjustment,
                            ]
                        );

                        if ($balance->wasRecentlyCreated) {
                            $created++;

                            LeaveBalanceAdjustment::create([
                                'balance_id' => $balance->id,
                                'actor_id' => $actor->id,
                                'old_values' => [
                                    'allocated_days' => 0,
                                    'carried_forward_days' => 0,
                                    'adjustment_days' => 0,
                                ],
                                'new_values' => [
                                    'allocated_days' => $allocated,
                                    'carried_forward_days' => $carried,
                                    'adjustment_days' => $adjustment,
                                ],
                                'reason' => sprintf('Bulk allocation for %d.', $year),
                            ]);
                        }
                    }
                });
        }

        return $created;
    }

    // ------------------------------------------------------------------
    // Internals
    // ------------------------------------------------------------------

    private function lockedBalance(string $employeeId, string $leaveTypeId, int $year): EmployeeLeaveBalance
    {
        // Ensure the row exists first (a fresh employee may have no
        // allocation yet — available is then simply 0), then lock it.
        $this->getOrCreate($employeeId, $leaveTypeId, $year);

        return EmployeeLeaveBalance::query()
            ->where('employee_id', $employeeId)
            ->where('leave_type_id', $leaveTypeId)
            ->where('year', $year)
            ->lockForUpdate()
            ->firstOrFail();
    }
}
