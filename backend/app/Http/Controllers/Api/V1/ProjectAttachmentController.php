<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\ProjectAttachmentType;
use App\Http\Controllers\Controller;
use App\Http\Requests\ProjectAttachment\RequestAttachmentDeletionRequest;
use App\Http\Requests\ProjectAttachment\StoreProjectAttachmentRequest;
use App\Http\Resources\ProjectAttachmentResource;
use App\Models\Project;
use App\Models\ProjectAttachment;
use App\Services\ProjectAttachmentService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

/**
 * Project attachments — upload, list, download, delete.
 *
 * Mirrors the thin-controller shape of ProjectController. All business
 * logic lives in ProjectAttachmentService. Authorization goes through
 * ProjectAttachmentPolicy. The route group is gated by `feature:accounting`.
 */
class ProjectAttachmentController extends Controller
{
    public function __construct(
        private readonly ProjectAttachmentService $attachments,
    ) {
    }

    public function index(Request $request, Project $project): JsonResponse
    {
        $this->authorize('viewAny', [ProjectAttachment::class, $project]);

        $perPage = min(max((int) $request->input('per_page', 25), 1), 100);
        $filters = $request->only(['file_type']);

        $paginator = $this->attachments->list($project, $filters, $perPage);

        return $this->paginated($paginator, ProjectAttachmentResource::class);
    }

    public function store(StoreProjectAttachmentRequest $request, Project $project): JsonResponse
    {
        $this->authorize('create', [ProjectAttachment::class, $project]);

        $file = $request->file('file');
        $fileType = ProjectAttachmentType::from($request->validated('file_type'));

        $attachment = $this->attachments->upload(
            $project,
            $file,
            $fileType,
            $request->user()
        );

        return $this->created(
            data: new ProjectAttachmentResource($attachment->load('uploadedBy')),
            message: 'File uploaded successfully.',
        );
    }

    public function show(Project $project, ProjectAttachment $attachment): JsonResponse
    {
        $this->authorize('view', $attachment);

        if ($attachment->project_id !== $project->id) {
            return $this->error(
                code: 'NOT_FOUND',
                message: 'Attachment not found for this project.',
                status: 404
            );
        }

        return $this->success(
            data: new ProjectAttachmentResource($attachment->load('uploadedBy')),
        );
    }

    public function download(Project $project, ProjectAttachment $attachment): BinaryFileResponse
    {
        if ($attachment->project_id !== $project->id) {
            abort(404, 'Attachment not found for this project.');
        }

        if (! Storage::disk('local')->exists($attachment->file_path)) {
            abort(404, 'File not found on disk.');
        }

        return response()->download(
            Storage::disk('local')->path($attachment->file_path),
            $attachment->file_name,
            ['Content-Type' => $attachment->mime_type]
        );
    }

    public function destroy(Project $project, ProjectAttachment $attachment): JsonResponse
    {
        $this->authorize('delete', $attachment);

        if ($attachment->project_id !== $project->id) {
            return $this->error(
                code: 'NOT_FOUND',
                message: 'Attachment not found for this project.',
                status: 404
            );
        }

        $this->attachments->delete($attachment);

        return $this->success(
            data: null,
            message: 'Attachment deleted successfully.',
        );
    }

    public function requestDeletion(
        RequestAttachmentDeletionRequest $request,
        Project $project,
        ProjectAttachment $attachment
    ): JsonResponse {
        $this->authorize('requestDeletion', $attachment);

        if ($attachment->project_id !== $project->id) {
            return $this->error(
                code: 'NOT_FOUND',
                message: 'Attachment not found for this project.',
                status: 404
            );
        }

        if ($attachment->deletionRequest) {
            return $this->error(
                code: 'DELETION_ALREADY_REQUESTED',
                message: 'A deletion request already exists for this attachment.',
                status: 422
            );
        }

        $deletionRequest = $this->attachments->requestDeletion(
            $attachment,
            $request->user(),
            $request->validated('reason')
        );

        return $this->success(
            data: null,
            message: 'Deletion request submitted.',
        );
    }
}
