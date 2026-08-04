<?php

namespace App\Services;

use App\Enums\LeaveRequestActionType;
use App\Enums\LeaveRequestStatus;
use App\Enums\EmployeeStatus;
use App\Exceptions\LeaveWorkflowException;
use App\Models\Employee;
use App\Models\LeaveRequest;
use App\Models\LeaveRequestAction;
use App\Models\LeaveType;
use App\Models\User;
use App\Notifications\LeaveRequestCancellationRequestedNotification;
use App\Notifications\LeaveRequestCancelledNotification;
use App\Notifications\LeaveRequestResubmittedNotification;
use App\Notifications\LeaveRequestSubmittedNotification;
use Carbon\Carbon;
use Illuminate\Database\QueryException;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

/**
 * Owns every employee-side mutation of a leave request (submit / edit /
 * resubmit / cancel / cancellation request / attachment lifecycle).
 * Reviewer-side decisions live in LeaveApprovalService.
 *
 * All state changes run inside a transaction with the request row
 * locked; balance movements go through LeaveBalanceService which locks
 * the balance rows. Notifications are dispatched AFTER commit so a
 * queue hiccup can't roll back a saved request.
 */
class LeaveRequestService
{
    /** Private disk holding leave attachments (may contain medical documents). */
    public const ATTACHMENT_DISK = 'local';

    public function __construct(
        private readonly LeaveDurationCalculator $duration,
        private readonly LeaveBalanceService $balances,
        private readonly ManagerScopeService $managerScope,
    ) {}

    // ------------------------------------------------------------------
    // Submit
    // ------------------------------------------------------------------

    /**
     * @param array{
     *     leave_type_id: string,
     *     start_date: string,
     *     end_date: string,
     *     start_half_day?: bool,
     *     end_half_day?: bool,
     *     reason: string,
     * } $data
     */
    public function submit(Employee $employee, array $data, ?UploadedFile $attachment, User $actor): LeaveRequest
    {
        $this->assertEmployeeEligible($employee);

        $type = LeaveType::query()->findOrFail($data['leave_type_id']);
        if (! $type->is_active) {
            throw new LeaveWorkflowException('LEAVE_TYPE_INACTIVE', 'This leave type is not currently available.');
        }

        [$startHalf, $endHalf] = $this->normaliseHalfDays($type, $data);
        $start = Carbon::parse($data['start_date']);
        $end = Carbon::parse($data['end_date']);

        $computed = $this->computeDuration($start, $end, $startHalf, $endHalf);

        if ($type->requires_attachment && ! $attachment) {
            throw new LeaveWorkflowException('ATTACHMENT_REQUIRED', sprintf('%s requires a supporting document.', $type->name_en));
        }

        $attachmentMeta = $attachment
            ? $this->storeAttachment($employee, $attachment)
            : null;

        try {
            $request = $this->transactionWithNumberRetry(function () use ($employee, $type, $start, $end, $startHalf, $endHalf, $computed, $attachmentMeta, $actor, $data) {
                $this->assertNoOverlap($employee->id, $start->toDateString(), $end->toDateString());

                if ($type->deduct_from_balance) {
                    $this->reserveOrFail($employee, $type, $computed['by_year']);
                }

                $request = LeaveRequest::create([
                    'request_number' => $this->generateRequestNumber($start->year),
                    'employee_id' => $employee->id,
                    'leave_type_id' => $type->id,
                    'start_date' => $start->toDateString(),
                    'end_date' => $end->toDateString(),
                    'start_half_day' => $startHalf,
                    'end_half_day' => $endHalf,
                    'total_days' => $computed['total'],
                    'days_by_year' => $computed['by_year'],
                    // Snapshot — balance release/commit always follows
                    // what was true at submission, not later type edits.
                    'deducts_balance' => $type->deduct_from_balance,
                    'reason' => $data['reason'],
                    'attachment_path' => $attachmentMeta['path'] ?? null,
                    'attachment_name' => $attachmentMeta['name'] ?? null,
                    'attachment_mime_type' => $attachmentMeta['mime'] ?? null,
                    'status' => LeaveRequestStatus::Pending->value,
                ]);

                $this->recordAction($request, $actor, LeaveRequestActionType::Submitted, metadata: [
                    'total_days' => $computed['total'],
                    'days_by_year' => $computed['by_year'],
                ]);

                return $request;
            });
        } catch (\Throwable $e) {
            // The file was written before the transaction — don't leak it.
            if ($attachmentMeta) {
                Storage::disk(self::ATTACHMENT_DISK)->delete($attachmentMeta['path']);
            }
            throw $e;
        }

        Log::info('LeaveRequestSubmitted', ['leave_request_id' => $request->id, 'employee_id' => $employee->id]);
        $this->notifyReviewers($employee, new LeaveRequestSubmittedNotification($request));

        return $request;
    }

    // ------------------------------------------------------------------
    // Owner edit (while still pending)
    // ------------------------------------------------------------------

    /**
     * Edit a still-pending request. Releases the old reservation and
     * re-validates + re-reserves the new range atomically; status stays
     * `pending`. Requests in `modification_requested` are edited via
     * resubmit() instead.
     */
    public function update(LeaveRequest $request, array $data, User $actor): LeaveRequest
    {
        $updated = DB::transaction(function () use ($request, $data, $actor) {
            /** @var LeaveRequest $locked */
            $locked = LeaveRequest::query()->lockForUpdate()->findOrFail($request->id);

            if ($locked->status !== LeaveRequestStatus::Pending) {
                throw LeaveWorkflowException::invalidState('Only pending requests can be edited. Use resubmit after a modification request.');
            }

            return $this->applyEdit($locked, $data, $actor, LeaveRequestStatus::Pending, LeaveRequestActionType::Updated);
        });

        return $updated;
    }

    // ------------------------------------------------------------------
    // Resubmit after a modification request
    // ------------------------------------------------------------------

    public function resubmit(LeaveRequest $request, array $data, User $actor): LeaveRequest
    {
        $updated = DB::transaction(function () use ($request, $data, $actor) {
            /** @var LeaveRequest $locked */
            $locked = LeaveRequest::query()->lockForUpdate()->findOrFail($request->id);

            if ($locked->status !== LeaveRequestStatus::ModificationRequested) {
                throw LeaveWorkflowException::invalidState('Only requests awaiting modification can be resubmitted.');
            }

            $locked->employee_response = $data['employee_response'] ?? $locked->employee_response;

            return $this->applyEdit($locked, $data, $actor, LeaveRequestStatus::Resubmitted, LeaveRequestActionType::Resubmitted);
        });

        $this->notifyReviewers($updated->employee, new LeaveRequestResubmittedNotification($updated));

        return $updated;
    }

    // ------------------------------------------------------------------
    // Owner cancellation
    // ------------------------------------------------------------------

    /** Cancel outright while nothing has been deducted yet. */
    public function cancel(LeaveRequest $request, User $actor, ?string $reason = null): LeaveRequest
    {
        $cancelled = DB::transaction(function () use ($request, $actor, $reason) {
            /** @var LeaveRequest $locked */
            $locked = LeaveRequest::query()->lockForUpdate()->findOrFail($request->id);

            if (! $locked->status->isDirectlyCancellable()) {
                throw LeaveWorkflowException::invalidState('This request can no longer be cancelled directly. Approved leave needs a cancellation request.');
            }

            $previous = $locked->status;

            // `deducts_balance` snapshot — not the live type flag, which
            // an admin may have toggled since submission.
            if ($locked->deducts_balance && $locked->status->holdsPendingReservation()) {
                $this->balances->release($locked->employee, $locked->leaveType, $locked->daysByYear());
            }

            $locked->fill([
                'status' => LeaveRequestStatus::Cancelled->value,
                'cancellation_reason' => $reason,
                'cancelled_at' => now(),
                'cancelled_by' => $actor->id,
            ])->save();

            $this->recordAction($locked, $actor, LeaveRequestActionType::Cancelled, $previous, LeaveRequestStatus::Cancelled, $reason);

            return $locked;
        });

        $this->notifyReviewers($cancelled->employee, new LeaveRequestCancelledNotification($cancelled));

        return $cancelled;
    }

    /**
     * Approved leave cannot vanish silently — the owner files a
     * cancellation request that a reviewer must approve before the
     * used balance is restored (LeaveApprovalService::approveCancellation).
     */
    public function requestCancellation(LeaveRequest $request, User $actor, string $reason): LeaveRequest
    {
        $updated = DB::transaction(function () use ($request, $actor, $reason) {
            /** @var LeaveRequest $locked */
            $locked = LeaveRequest::query()->lockForUpdate()->findOrFail($request->id);

            if ($locked->status !== LeaveRequestStatus::Approved) {
                throw LeaveWorkflowException::invalidState('Only approved leave can go through a cancellation request.');
            }

            if ($locked->start_date->isPast() && ! $locked->start_date->isToday()) {
                throw LeaveWorkflowException::invalidState('Leave that has already started cannot be cancelled.');
            }

            $locked->fill([
                'status' => LeaveRequestStatus::CancellationRequested->value,
                'cancellation_reason' => $reason,
            ])->save();

            $this->recordAction($locked, $actor, LeaveRequestActionType::CancellationRequested, LeaveRequestStatus::Approved, LeaveRequestStatus::CancellationRequested, $reason);

            return $locked;
        });

        $this->notifyReviewers($updated->employee, new LeaveRequestCancellationRequestedNotification($updated));

        return $updated;
    }

    // ------------------------------------------------------------------
    // Attachment lifecycle
    // ------------------------------------------------------------------

    public function replaceAttachment(LeaveRequest $request, UploadedFile $file, User $actor): LeaveRequest
    {
        if (! $request->status->isEditableByOwner()) {
            throw LeaveWorkflowException::invalidState('Attachments can only be changed while the request is editable.');
        }

        $meta = $this->storeAttachment($request->employee, $file);
        $oldPath = $request->attachment_path;

        $request->fill([
            'attachment_path' => $meta['path'],
            'attachment_name' => $meta['name'],
            'attachment_mime_type' => $meta['mime'],
        ])->save();

        $this->recordAction($request, $actor, LeaveRequestActionType::Updated, comment: 'Attachment replaced.', metadata: [
            'attachment_name' => $meta['name'],
        ]);

        if ($oldPath) {
            Storage::disk(self::ATTACHMENT_DISK)->delete($oldPath);
        }

        return $request;
    }

    public function deleteAttachment(LeaveRequest $request, User $actor): LeaveRequest
    {
        if (! $request->status->isEditableByOwner()) {
            throw LeaveWorkflowException::invalidState('Attachments can only be changed while the request is editable.');
        }

        if ($request->leaveType->requires_attachment) {
            throw new LeaveWorkflowException('ATTACHMENT_REQUIRED', sprintf('%s requires a supporting document — replace it instead.', $request->leaveType->name_en));
        }

        if ($request->attachment_path) {
            Storage::disk(self::ATTACHMENT_DISK)->delete($request->attachment_path);
        }

        $request->fill([
            'attachment_path' => null,
            'attachment_name' => null,
            'attachment_mime_type' => null,
        ])->save();

        $this->recordAction($request, $actor, LeaveRequestActionType::Updated, comment: 'Attachment removed.');

        return $request;
    }

    // ------------------------------------------------------------------
    // Shared helpers (also used by LeaveApprovalService)
    // ------------------------------------------------------------------

    /**
     * Users who review this employee's requests: the PMs of projects the
     * employee is staffed on (`ManagerScopeService::reviewingManagersFor()`
     * — i.e. every manager whose `scopedEmployeeIds()` reach includes this
     * employee), union'd with every active admin. HR's `manager_id`
     * relation is deliberately NOT consulted — that reach was dropped from
     * `ManagerScopeService` (project leadership, not the org chart), and a
     * `manager_id` reviewer would be notified of a request their own
     * pending-review inbox (reach-scoped) can't open. Admins are always
     * included so the request is never silently unreviewable; if even the
     * active-admin set is empty (a very degenerate deployment), fall back
     * to every admin regardless of suspension so somebody is notified.
     *
     * @return Collection<int, User>
     */
    public function reviewersFor(Employee $employee): Collection
    {
        $reviewers = $this->managerScope->reviewingManagersFor($employee)
            ->merge(User::query()->where('role', 'admin')->whereNull('suspended_at')->get())
            ->unique('id')
            ->values();

        if ($reviewers->isEmpty()) {
            return User::query()->where('role', 'admin')->get();
        }

        return $reviewers;
    }

    public function recordAction(
        LeaveRequest $request,
        ?User $actor,
        LeaveRequestActionType $action,
        ?LeaveRequestStatus $previous = null,
        ?LeaveRequestStatus $new = null,
        ?string $comment = null,
        ?array $metadata = null,
    ): void {
        LeaveRequestAction::create([
            'leave_request_id' => $request->id,
            'actor_id' => $actor?->id,
            'action' => $action->value,
            'previous_status' => $previous?->value,
            'new_status' => $new?->value,
            'comment' => $comment,
            'metadata' => $metadata,
        ]);
    }

    /**
     * Duration preview for the request form — same computation the
     * server persists, so the UI number always matches.
     *
     * @return array{total: float, by_year: array<string, float>, calendar_days: int, holidays: int, weekend_days: int}
     */
    public function previewDuration(string $startDate, string $endDate, bool $startHalf, bool $endHalf): array
    {
        return $this->duration->calculate(Carbon::parse($startDate), Carbon::parse($endDate), $startHalf, $endHalf);
    }

    // ------------------------------------------------------------------
    // Internals
    // ------------------------------------------------------------------

    /**
     * Shared edit path for update() + resubmit(). Caller holds the row
     * lock and has already validated the state transition.
     */
    private function applyEdit(LeaveRequest $locked, array $data, User $actor, LeaveRequestStatus $newStatus, LeaveRequestActionType $actionType): LeaveRequest
    {
        $employee = $locked->employee;
        $this->assertEmployeeEligible($employee);

        $type = array_key_exists('leave_type_id', $data)
            ? LeaveType::query()->findOrFail($data['leave_type_id'])
            : $locked->leaveType;

        // Switching TO an inactive type is blocked; keeping the original
        // (now-inactive) type on an existing request stays valid.
        if ($type->id !== $locked->leave_type_id && ! $type->is_active) {
            throw new LeaveWorkflowException('LEAVE_TYPE_INACTIVE', 'This leave type is not currently available.');
        }

        $start = Carbon::parse($data['start_date'] ?? $locked->start_date->toDateString());
        $end = Carbon::parse($data['end_date'] ?? $locked->end_date->toDateString());
        [$startHalf, $endHalf] = $this->normaliseHalfDays($type, [
            'start_half_day' => $data['start_half_day'] ?? $locked->start_half_day,
            'end_half_day' => $data['end_half_day'] ?? $locked->end_half_day,
        ]);
        if ($start->isSameDay($end)) {
            $endHalf = false;
        }

        // Hard cap regardless of which endpoint fed us — the store
        // FormRequest enforces this too, but update/resubmit payloads
        // may omit one boundary so the authoritative check lives here.
        if ($start->diffInDays($end) > 365) {
            throw new LeaveWorkflowException('RANGE_TOO_WIDE', 'A leave request cannot span more than 365 days.');
        }

        $computed = $this->computeDuration($start, $end, $startHalf, $endHalf);

        $this->assertNoOverlap($employee->id, $start->toDateString(), $end->toDateString(), $locked->id);

        // Swap the reservation: release what was actually held (the
        // `deducts_balance` snapshot, not the live type flag), then
        // hold the new split under the new type's current config.
        if ($locked->deducts_balance) {
            $this->balances->release($employee, $locked->leaveType, $locked->daysByYear());
        }
        if ($type->deduct_from_balance) {
            $this->reserveOrFail($employee, $type, $computed['by_year']);
        }

        if ($type->requires_attachment && ! $locked->attachment_path) {
            throw new LeaveWorkflowException('ATTACHMENT_REQUIRED', sprintf('%s requires a supporting document.', $type->name_en));
        }

        $previous = $locked->status;

        $locked->fill([
            'leave_type_id' => $type->id,
            'start_date' => $start->toDateString(),
            'end_date' => $end->toDateString(),
            'start_half_day' => $startHalf,
            'end_half_day' => $endHalf,
            'total_days' => $computed['total'],
            'days_by_year' => $computed['by_year'],
            'deducts_balance' => $type->deduct_from_balance,
            'reason' => $data['reason'] ?? $locked->reason,
            'status' => $newStatus->value,
        ])->save();

        $this->recordAction($locked, $actor, $actionType, $previous, $newStatus, metadata: [
            'total_days' => $computed['total'],
            'days_by_year' => $computed['by_year'],
        ]);

        return $locked;
    }

    private function assertEmployeeEligible(Employee $employee): void
    {
        if ($employee->status !== EmployeeStatus::Active) {
            throw new LeaveWorkflowException('EMPLOYEE_INACTIVE', 'Only active employees can request leave.');
        }
    }

    /** @return array{0: bool, 1: bool} */
    private function normaliseHalfDays(LeaveType $type, array $data): array
    {
        $startHalf = (bool) ($data['start_half_day'] ?? false);
        $endHalf = (bool) ($data['end_half_day'] ?? false);

        if (($startHalf || $endHalf) && ! $type->allow_half_day) {
            throw new LeaveWorkflowException('HALF_DAY_NOT_ALLOWED', sprintf('%s does not support half days.', $type->name_en));
        }

        return [$startHalf, $endHalf];
    }

    /** @return array{total: float, by_year: array<string, float>, calendar_days: int, holidays: int, weekend_days: int} */
    private function computeDuration(Carbon $start, Carbon $end, bool $startHalf, bool $endHalf): array
    {
        $computed = $this->duration->calculate($start, $end, $startHalf, $endHalf);

        if ($computed['total'] <= 0) {
            throw new LeaveWorkflowException('NO_WORKING_DAYS', 'The selected range contains no working days.');
        }

        return $computed;
    }

    private function assertNoOverlap(string $employeeId, string $start, string $end, ?string $ignoreId = null): void
    {
        $overlap = LeaveRequest::query()
            ->activeOverlapping($employeeId, $start, $end, $ignoreId)
            ->exists();

        if ($overlap) {
            throw LeaveWorkflowException::overlapping();
        }
    }

    private function reserveOrFail(Employee $employee, LeaveType $type, array $daysByYear): void
    {
        try {
            $this->balances->reserve($employee, $type, $daysByYear);
        } catch (\DomainException $e) {
            throw LeaveWorkflowException::insufficientBalance($e->getMessage());
        }
    }

    /** @return array{path: string, name: string, mime: string} */
    private function storeAttachment(Employee $employee, UploadedFile $file): array
    {
        $originalName = $file->getClientOriginalName();
        $extension = $file->getClientOriginalExtension();
        $filename = sprintf('%s-%s.%s', Str::uuid(), Str::slug(pathinfo(substr($originalName, 0, 100), PATHINFO_FILENAME)), $extension);
        $relativePath = sprintf('leave-attachments/%s/%s', $employee->id, $filename);

        $file->storeAs(dirname($relativePath), basename($relativePath), self::ATTACHMENT_DISK);

        return [
            'path' => $relativePath,
            'name' => $originalName,
            'mime' => $file->getMimeType() ?? 'application/octet-stream',
        ];
    }

    /**
     * LR-{year}-{seq} generated inside the surrounding transaction. A
     * concurrent submit can race the count — the unique index rejects
     * the loser and the whole transaction retries (max 3 attempts).
     */
    private function generateRequestNumber(int $year): string
    {
        $count = LeaveRequest::withTrashed()
            ->where('request_number', 'like', sprintf('LR-%d-%%', $year))
            ->lockForUpdate()
            ->count();

        return sprintf('LR-%d-%05d', $year, $count + 1);
    }

    private function transactionWithNumberRetry(callable $callback): LeaveRequest
    {
        $attempts = 0;

        while (true) {
            try {
                return DB::transaction($callback);
            } catch (QueryException $e) {
                $isDuplicateNumber = str_contains($e->getMessage(), 'leave_requests_request_number_unique');
                if (! $isDuplicateNumber || ++$attempts >= 3) {
                    throw $e;
                }
            }
        }
    }

    private function notifyReviewers(Employee $employee, object $notification): void
    {
        foreach ($this->reviewersFor($employee) as $reviewer) {
            $reviewer->notify($notification);
        }
    }
}
