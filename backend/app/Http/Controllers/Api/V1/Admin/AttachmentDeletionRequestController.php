<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\ProjectAttachment\ReviewDeletionRequestRequest;
use App\Http\Resources\ProjectAttachmentDeletionRequestResource;
use App\Enums\AttachmentDeletionRequestStatus;
use App\Models\ProjectAttachmentDeletionRequest;
use App\Services\ProjectAttachmentService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Admin queue for attachment deletion requests.
 *
 * Mirrors the approve/reject pattern from TimesheetController. All
 * actions are admin-only (enforced by route middleware + policy).
 */
class AttachmentDeletionRequestController extends Controller
{
    public function __construct(
        private readonly ProjectAttachmentService $attachments,
    ) {
    }

    public function count(): JsonResponse
    {
        $this->authorize('viewAny', ProjectAttachmentDeletionRequest::class);

        $pending = ProjectAttachmentDeletionRequest::where(
            'status',
            AttachmentDeletionRequestStatus::Pending->value
        )->count();

        return $this->success(data: ['pending' => $pending]);
    }

    public function index(Request $request): JsonResponse
    {
        $this->authorize('viewAny', ProjectAttachmentDeletionRequest::class);

        $perPage = min(max((int) $request->input('per_page', 25), 1), 100);
        $filters = $request->only(['status']);

        $paginator = $this->attachments->listDeletionRequests($filters, $perPage);

        return $this->paginated($paginator, ProjectAttachmentDeletionRequestResource::class);
    }

    public function show(ProjectAttachmentDeletionRequest $request): JsonResponse
    {
        $this->authorize('view', $request);

        return $this->success(
            data: new ProjectAttachmentDeletionRequestResource(
                $request->load(['attachment', 'attachment.project', 'requestedBy', 'reviewedBy'])
            ),
        );
    }

    public function approve(ReviewDeletionRequestRequest $request, ProjectAttachmentDeletionRequest $deletionRequest): JsonResponse
    {
        $this->authorize('approve', $deletionRequest);

        $this->attachments->approveDeletion(
            $deletionRequest,
            $request->user(),
            $request->validated('review_note')
        );

        return $this->success(
            data: null,
            message: 'Deletion request approved and file removed.',
        );
    }

    public function reject(ReviewDeletionRequestRequest $request, ProjectAttachmentDeletionRequest $deletionRequest): JsonResponse
    {
        $this->authorize('reject', $deletionRequest);

        $this->attachments->rejectDeletion(
            $deletionRequest,
            $request->user(),
            $request->validated('review_note')
        );

        return $this->success(
            data: null,
            message: 'Deletion request rejected.',
        );
    }
}
