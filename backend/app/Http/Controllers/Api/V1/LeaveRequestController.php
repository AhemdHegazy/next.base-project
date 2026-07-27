<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\LeaveRequestStatus;
use App\Exceptions\LeaveWorkflowException;
use App\Http\Controllers\Controller;
use App\Http\Requests\Leave\CancelLeaveRequestRequest;
use App\Http\Requests\Leave\RequestLeaveCancellationRequest;
use App\Http\Requests\Leave\ResubmitLeaveRequestRequest;
use App\Http\Requests\Leave\StoreLeaveRequestRequest;
use App\Http\Requests\Leave\UpdateLeaveRequestRequest;
use App\Http\Requests\Leave\UploadLeaveAttachmentRequest;
use App\Http\Resources\LeaveRequestResource;
use App\Models\LeaveRequest;
use App\Services\LeaveRequestService;
use App\Services\ManagerScopeService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

/**
 * Employee-side leave request lifecycle. Thin controller: FormRequests
 * validate + authorize, LeaveRequestService owns every mutation, and
 * LeaveRequestResource shapes the payload. The employee is ALWAYS
 * resolved from the authenticated user — client-sent employee ids are
 * never trusted for self-service actions.
 */
class LeaveRequestController extends Controller
{
    private const DETAIL_RELATIONS = [
        'employee',
        'leaveType',
        'reviewer',
        'cancelledBy',
        'actions.actor',
    ];

    public function __construct(
        private readonly LeaveRequestService $leaveRequests,
        private readonly ManagerScopeService $managerScope,
    ) {}

    public function index(Request $request): JsonResponse
    {
        $this->authorize('viewAny', LeaveRequest::class);

        $request->validate([
            'status' => ['sometimes', Rule::in(LeaveRequestStatus::values())],
            'leave_type_id' => ['sometimes', 'uuid'],
            'employee_id' => ['sometimes', 'uuid'],
            'year' => ['sometimes', 'integer', 'min:2000', 'max:2100'],
            'from' => ['sometimes', 'date_format:Y-m-d'],
            'to' => ['sometimes', 'date_format:Y-m-d'],
        ]);

        $user = $request->user();

        $query = LeaveRequest::query()
            ->with(['employee', 'leaveType', 'reviewer'])
            ->latest('created_at');

        // Role scoping mirrors timesheets: engineers see their own,
        // managers their ManagerScopeService reach, admins everything.
        if ($user->isAdmin()) {
            // no scope
        } elseif ($user->isManager()) {
            $query->whereIn('employee_id', $this->managerScope->scopedEmployeeIds($user));
        } else {
            $query->where('employee_id', $user->employee?->id ?? '__none__');
        }

        $query
            ->when($request->filled('status'), fn ($q) => $q->where('status', $request->input('status')))
            ->when($request->filled('leave_type_id'), fn ($q) => $q->where('leave_type_id', $request->input('leave_type_id')))
            ->when($request->filled('employee_id') && ! $user->isUser(), fn ($q) => $q->where('employee_id', $request->input('employee_id')))
            ->when($request->filled('year'), function ($q) use ($request) {
                $year = (int) $request->input('year');
                $q->where(function ($inner) use ($year) {
                    $inner->whereYear('start_date', $year)->orWhereYear('end_date', $year);
                });
            })
            ->when($request->filled('from'), fn ($q) => $q->where('end_date', '>=', $request->input('from')))
            ->when($request->filled('to'), fn ($q) => $q->where('start_date', '<=', $request->input('to')));

        $perPage = min(max((int) $request->input('per_page', 25), 1), 100);

        return $this->paginated($query->paginate($perPage), LeaveRequestResource::class);
    }

    public function store(StoreLeaveRequestRequest $request): JsonResponse
    {
        $employee = $request->user()->employee;
        if (! $employee) {
            return $this->error(
                code: 'EMPLOYEE_NOT_PROVISIONED',
                message: 'Your account has no employee record — ask an administrator to link one.',
                status: 422,
            );
        }

        try {
            $leaveRequest = $this->leaveRequests->submit(
                $employee,
                $request->validated(),
                $request->file('attachment'),
                $request->user(),
            );
        } catch (LeaveWorkflowException $e) {
            return $this->error(code: $e->errorCode, message: $e->getMessage(), status: 422);
        }

        return $this->created(
            data: new LeaveRequestResource($leaveRequest->load(self::DETAIL_RELATIONS)),
            message: sprintf('Leave request %s submitted.', $leaveRequest->request_number),
        );
    }

    public function show(Request $request, LeaveRequest $leaveRequest): JsonResponse
    {
        $this->authorize('view', $leaveRequest);

        return $this->success(data: new LeaveRequestResource($leaveRequest->load(self::DETAIL_RELATIONS)));
    }

    public function update(UpdateLeaveRequestRequest $request, LeaveRequest $leaveRequest): JsonResponse
    {
        try {
            $updated = $this->leaveRequests->update($leaveRequest, $request->validated(), $request->user());
        } catch (LeaveWorkflowException $e) {
            return $this->error(code: $e->errorCode, message: $e->getMessage(), status: 422);
        }

        return $this->success(
            data: new LeaveRequestResource($updated->load(self::DETAIL_RELATIONS)),
            message: 'Leave request updated.',
        );
    }

    public function resubmit(ResubmitLeaveRequestRequest $request, LeaveRequest $leaveRequest): JsonResponse
    {
        try {
            $updated = $this->leaveRequests->resubmit($leaveRequest, $request->validated(), $request->user());
        } catch (LeaveWorkflowException $e) {
            return $this->error(code: $e->errorCode, message: $e->getMessage(), status: 422);
        }

        return $this->success(
            data: new LeaveRequestResource($updated->load(self::DETAIL_RELATIONS)),
            message: 'Leave request resubmitted for review.',
        );
    }

    public function cancel(CancelLeaveRequestRequest $request, LeaveRequest $leaveRequest): JsonResponse
    {
        try {
            $cancelled = $this->leaveRequests->cancel($leaveRequest, $request->user(), $request->validated('reason'));
        } catch (LeaveWorkflowException $e) {
            return $this->error(code: $e->errorCode, message: $e->getMessage(), status: 422);
        }

        return $this->success(
            data: new LeaveRequestResource($cancelled->load(self::DETAIL_RELATIONS)),
            message: 'Leave request cancelled.',
        );
    }

    public function requestCancellation(RequestLeaveCancellationRequest $request, LeaveRequest $leaveRequest): JsonResponse
    {
        try {
            $updated = $this->leaveRequests->requestCancellation($leaveRequest, $request->user(), $request->validated('reason'));
        } catch (LeaveWorkflowException $e) {
            return $this->error(code: $e->errorCode, message: $e->getMessage(), status: 422);
        }

        return $this->success(
            data: new LeaveRequestResource($updated->load(self::DETAIL_RELATIONS)),
            message: 'Cancellation request sent for approval.',
        );
    }

    /**
     * Working-days preview for the request form. The same calculator
     * the server persists with — the UI figure can't drift.
     */
    public function previewDuration(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'start_date' => ['required', 'date_format:Y-m-d'],
            'end_date' => ['required', 'date_format:Y-m-d', 'after_or_equal:start_date'],
            'start_half_day' => ['sometimes', 'boolean'],
            'end_half_day' => ['sometimes', 'boolean'],
        ]);

        return $this->success(data: $this->leaveRequests->previewDuration(
            $validated['start_date'],
            $validated['end_date'],
            $request->boolean('start_half_day'),
            $request->boolean('end_half_day'),
        ));
    }

    public function uploadAttachment(UploadLeaveAttachmentRequest $request, LeaveRequest $leaveRequest): JsonResponse
    {
        try {
            $updated = $this->leaveRequests->replaceAttachment($leaveRequest, $request->file('attachment'), $request->user());
        } catch (LeaveWorkflowException $e) {
            return $this->error(code: $e->errorCode, message: $e->getMessage(), status: 422);
        }

        return $this->success(
            data: new LeaveRequestResource($updated->load(self::DETAIL_RELATIONS)),
            message: 'Attachment uploaded.',
        );
    }

    public function deleteAttachment(Request $request, LeaveRequest $leaveRequest): JsonResponse
    {
        $this->authorize('manageAttachment', $leaveRequest);

        try {
            $updated = $this->leaveRequests->deleteAttachment($leaveRequest, $request->user());
        } catch (LeaveWorkflowException $e) {
            return $this->error(code: $e->errorCode, message: $e->getMessage(), status: 422);
        }

        return $this->success(
            data: new LeaveRequestResource($updated->load(self::DETAIL_RELATIONS)),
            message: 'Attachment removed.',
        );
    }

    /**
     * Signed download — the route sits OUTSIDE auth:api; the 15-minute
     * signature (minted only inside LeaveRequestResource for users who
     * passed the view policy) is the auth, mirroring project attachments.
     */
    public function downloadAttachment(LeaveRequest $leaveRequest): BinaryFileResponse
    {
        if (! $leaveRequest->attachment_path) {
            abort(404, 'This leave request has no attachment.');
        }

        if (! Storage::disk(LeaveRequestService::ATTACHMENT_DISK)->exists($leaveRequest->attachment_path)) {
            abort(404, 'File not found on disk.');
        }

        return response()->download(
            Storage::disk(LeaveRequestService::ATTACHMENT_DISK)->path($leaveRequest->attachment_path),
            $leaveRequest->attachment_name ?? 'attachment',
            ['Content-Type' => $leaveRequest->attachment_mime_type ?? 'application/octet-stream'],
        );
    }
}
