<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\LeaveRequestStatus;
use App\Exceptions\LeaveWorkflowException;
use App\Http\Controllers\Controller;
use App\Http\Requests\Leave\RejectLeaveRequestRequest;
use App\Http\Requests\Leave\RequestLeaveModificationRequest;
use App\Http\Resources\LeaveRequestResource;
use App\Models\EmployeeLeaveBalance;
use App\Models\LeaveRequest;
use App\Services\LeaveApprovalService;
use App\Services\ManagerScopeService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Validation\Rule;

/**
 * Reviewer inbox + decisions (approve / reject / request modification /
 * cancellation decisions). Route middleware keeps engineers out
 * (role:admin,manager); LeaveRequestPolicy narrows managers to their
 * scope and blocks self-review; LeaveApprovalService enforces the
 * state machine under row locks.
 */
class LeaveReviewController extends Controller
{
    private const DETAIL_RELATIONS = [
        'employee',
        'leaveType',
        'reviewer',
        'cancelledBy',
        'actions.actor',
    ];

    public function __construct(
        private readonly LeaveApprovalService $approvals,
        private readonly ManagerScopeService $managerScope,
    ) {}

    /** Requests awaiting a decision from the current reviewer. */
    public function pendingReview(Request $request): JsonResponse
    {
        $this->authorize('viewAny', LeaveRequest::class);

        $reviewableStatuses = [
            LeaveRequestStatus::Pending->value,
            LeaveRequestStatus::Resubmitted->value,
            LeaveRequestStatus::CancellationRequested->value,
        ];

        $request->validate([
            'status' => ['sometimes', Rule::in($reviewableStatuses)],
            'leave_type_id' => ['sometimes', 'uuid'],
            'employee_id' => ['sometimes', 'uuid'],
            'department' => ['sometimes', 'string', 'max:64'],
            'search' => ['sometimes', 'nullable', 'string', 'max:128'],
            'from' => ['sometimes', 'date_format:Y-m-d'],
            'to' => ['sometimes', 'date_format:Y-m-d'],
        ]);

        $user = $request->user();

        $query = LeaveRequest::query()
            ->with(['employee', 'leaveType'])
            ->whereIn('status', $reviewableStatuses)
            ->oldest('created_at');

        // Managers are scoped to their ManagerScopeService reach — matching
        // LeaveRequestPolicy's manager branch, so the inbox and the
        // per-request review decision agree.
        if (! $user->isAdmin() && $user->isManager()) {
            $query->whereIn('employee_id', $this->managerScope->scopedEmployeeIds($user));
        }

        // Nobody reviews their own request — keep it out of the inbox.
        if ($ownEmployeeId = $user->employee?->id) {
            $query->where('employee_id', '!=', $ownEmployeeId);
        }

        $query
            ->when($request->filled('status'), fn ($q) => $q->where('status', $request->input('status')))
            ->when($request->filled('leave_type_id'), fn ($q) => $q->where('leave_type_id', $request->input('leave_type_id')))
            ->when($request->filled('employee_id'), fn ($q) => $q->where('employee_id', $request->input('employee_id')))
            ->when($request->filled('department'), fn ($q) => $q->whereHas('employee', fn ($e) => $e->where('department', $request->input('department'))))
            ->when($request->filled('search'), fn ($q) => $q->whereHas('employee', fn ($e) => $e->search($request->input('search'))))
            ->when($request->filled('from'), fn ($q) => $q->where('end_date', '>=', $request->input('from')))
            ->when($request->filled('to'), fn ($q) => $q->where('start_date', '<=', $request->input('to')));

        $perPage = min(max((int) $request->input('per_page', 25), 1), 100);
        $paginator = $query->paginate($perPage);

        $this->attachBalanceSnapshots(collect($paginator->items()));

        return $this->paginated($paginator, LeaveRequestResource::class);
    }

    public function approve(Request $request, LeaveRequest $leaveRequest): JsonResponse
    {
        $this->authorize('review', $leaveRequest);

        try {
            $approved = $this->approvals->approve($leaveRequest, $request->user());
        } catch (LeaveWorkflowException $e) {
            return $this->error(code: $e->errorCode, message: $e->getMessage(), status: 422);
        }

        return $this->success(
            data: new LeaveRequestResource($approved->load(self::DETAIL_RELATIONS)),
            message: sprintf('Leave request %s approved.', $approved->request_number),
        );
    }

    public function reject(RejectLeaveRequestRequest $request, LeaveRequest $leaveRequest): JsonResponse
    {
        try {
            $rejected = $this->approvals->reject($leaveRequest, $request->user(), $request->validated('rejection_reason'));
        } catch (LeaveWorkflowException $e) {
            return $this->error(code: $e->errorCode, message: $e->getMessage(), status: 422);
        }

        return $this->success(
            data: new LeaveRequestResource($rejected->load(self::DETAIL_RELATIONS)),
            message: sprintf('Leave request %s rejected.', $rejected->request_number),
        );
    }

    public function requestModification(RequestLeaveModificationRequest $request, LeaveRequest $leaveRequest): JsonResponse
    {
        try {
            $updated = $this->approvals->requestModification($leaveRequest, $request->user(), $request->validated('modification_message'));
        } catch (LeaveWorkflowException $e) {
            return $this->error(code: $e->errorCode, message: $e->getMessage(), status: 422);
        }

        return $this->success(
            data: new LeaveRequestResource($updated->load(self::DETAIL_RELATIONS)),
            message: 'Modification requested — the employee has been notified.',
        );
    }

    public function approveCancellation(Request $request, LeaveRequest $leaveRequest): JsonResponse
    {
        $this->authorize('decideCancellation', $leaveRequest);

        try {
            $cancelled = $this->approvals->approveCancellation($leaveRequest, $request->user());
        } catch (LeaveWorkflowException $e) {
            return $this->error(code: $e->errorCode, message: $e->getMessage(), status: 422);
        }

        return $this->success(
            data: new LeaveRequestResource($cancelled->load(self::DETAIL_RELATIONS)),
            message: 'Cancellation approved — the balance has been restored.',
        );
    }

    public function rejectCancellation(Request $request, LeaveRequest $leaveRequest): JsonResponse
    {
        $this->authorize('decideCancellation', $leaveRequest);

        $validated = $request->validate([
            'note' => ['sometimes', 'nullable', 'string', 'max:2000'],
        ]);

        try {
            $kept = $this->approvals->rejectCancellation($leaveRequest, $request->user(), $validated['note'] ?? null);
        } catch (LeaveWorkflowException $e) {
            return $this->error(code: $e->errorCode, message: $e->getMessage(), status: 422);
        }

        return $this->success(
            data: new LeaveRequestResource($kept->load(self::DETAIL_RELATIONS)),
            message: 'Cancellation rejected — the leave remains approved.',
        );
    }

    /**
     * Bulk-load the reviewer's "available balance" column in one query
     * (no N+1) and attach it as a transient attribute the resource
     * emits as `balance_snapshot`. "Available" excludes the request's
     * own held reservation — i.e. what approval would actually spend
     * against.
     *
     * @param  Collection<int, LeaveRequest>  $requests
     */
    private function attachBalanceSnapshots(Collection $requests): void
    {
        if ($requests->isEmpty()) {
            return;
        }

        $balances = EmployeeLeaveBalance::query()
            ->whereIn('employee_id', $requests->pluck('employee_id')->unique()->all())
            ->whereIn('leave_type_id', $requests->pluck('leave_type_id')->unique()->all())
            ->whereIn('year', $requests->flatMap(fn (LeaveRequest $r) => array_keys($r->daysByYear()))->unique()->map(fn ($y) => (int) $y)->all())
            ->get()
            ->keyBy(fn (EmployeeLeaveBalance $b) => "{$b->employee_id}|{$b->leave_type_id}|{$b->year}");

        foreach ($requests as $leaveRequest) {
            $holdsReservation = $leaveRequest->status->holdsPendingReservation()
                && $leaveRequest->deducts_balance;

            $snapshot = [];
            foreach ($leaveRequest->daysByYear() as $year => $days) {
                $balance = $balances->get("{$leaveRequest->employee_id}|{$leaveRequest->leave_type_id}|{$year}");
                $available = $balance?->available_days ?? 0.0;
                if ($holdsReservation && $balance) {
                    $available = round($available + min($days, $balance->pending_days), 2);
                }
                $snapshot[] = [
                    'year' => (int) $year,
                    'requested_days' => $days,
                    'available_days' => $available,
                ];
            }

            $leaveRequest->setAttribute('balance_snapshot', $snapshot);
        }
    }
}
