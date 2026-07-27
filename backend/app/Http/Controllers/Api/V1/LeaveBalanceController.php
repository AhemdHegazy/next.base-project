<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\LeaveRequestStatus;
use App\Http\Controllers\Controller;
use App\Http\Resources\EmployeeLeaveBalanceResource;
use App\Http\Resources\LeaveRequestResource;
use App\Models\EmployeeLeaveBalance;
use App\Models\LeaveRequest;
use App\Models\LeaveType;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;

/**
 * Self-service balance reads. The employee is resolved from the
 * authenticated user — no employee id is ever accepted from the client.
 */
class LeaveBalanceController extends Controller
{
    /**
     * The signed-in employee's balances for a year — one entry per
     * active deducting leave type, zero-filled when no row exists yet
     * so the dashboard can always render every card.
     */
    public function myBalances(Request $request): JsonResponse
    {
        $request->validate([
            'year' => ['sometimes', 'integer', 'min:2000', 'max:2100'],
        ]);

        $employee = $request->user()->employee;
        if (! $employee) {
            return $this->error(
                code: 'EMPLOYEE_NOT_PROVISIONED',
                message: 'Your account has no employee record — ask an administrator to link one.',
                status: 404,
            );
        }

        $year = (int) $request->input('year', now()->year);

        // Bounded by the leave-type catalog (a handful of rows) — no
        // pagination, mirrors the other fixed-config lists.
        return $this->success(data: EmployeeLeaveBalanceResource::collection(
            $this->balancesForYear($employee->id, $year)
        ));
    }

    /** Dashboard payload: balances + upcoming approved leave + recent requests. */
    public function mySummary(Request $request): JsonResponse
    {
        $employee = $request->user()->employee;
        if (! $employee) {
            return $this->error(
                code: 'EMPLOYEE_NOT_PROVISIONED',
                message: 'Your account has no employee record — ask an administrator to link one.',
                status: 404,
            );
        }

        $year = (int) $request->input('year', now()->year);

        $upcoming = LeaveRequest::query()
            ->with(['leaveType'])
            ->where('employee_id', $employee->id)
            ->whereIn('status', [LeaveRequestStatus::Approved->value, LeaveRequestStatus::CancellationRequested->value])
            ->where('end_date', '>=', now()->toDateString())
            ->orderBy('start_date')
            ->limit(5)
            ->get();

        $recent = LeaveRequest::query()
            ->with(['leaveType', 'reviewer'])
            ->where('employee_id', $employee->id)
            ->latest('created_at')
            ->limit(5)
            ->get();

        // Aggregation summary for the dashboard — not a data list, so
        // no pagination (allowed exception per CLAUDE.md).
        return $this->success(data: [
            'year' => $year,
            'balances' => EmployeeLeaveBalanceResource::collection($this->balancesForYear($employee->id, $year)),
            'upcoming' => LeaveRequestResource::collection($upcoming),
            'recent' => LeaveRequestResource::collection($recent),
        ]);
    }

    /**
     * Existing balance rows for the year plus zero-filled placeholders
     * for active deducting types that have none yet (unsaved models —
     * their id serializes as null, which the frontend treats as
     * "nothing allocated yet").
     *
     * @return Collection<int, EmployeeLeaveBalance>
     */
    private function balancesForYear(string $employeeId, int $year): Collection
    {
        $existing = EmployeeLeaveBalance::query()
            ->with('leaveType')
            ->where('employee_id', $employeeId)
            ->forYear($year)
            ->get();

        $missingTypes = LeaveType::query()
            ->active()
            ->where('deduct_from_balance', true)
            ->whereNotIn('id', $existing->pluck('leave_type_id')->all())
            ->orderBy('sort_order')
            ->get();

        $placeholders = $missingTypes->map(function (LeaveType $type) use ($employeeId, $year) {
            $balance = new EmployeeLeaveBalance([
                'employee_id' => $employeeId,
                'leave_type_id' => $type->id,
                'year' => $year,
            ]);
            $balance->setRelation('leaveType', $type);

            return $balance;
        });

        return $existing
            ->concat($placeholders)
            ->sortBy(fn (EmployeeLeaveBalance $b) => $b->leaveType?->sort_order ?? 999)
            ->values();
    }
}
