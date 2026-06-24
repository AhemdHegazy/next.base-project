<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Project\UpdateNextPaymentRequest;
use App\Http\Requests\ProjectPayment\StoreProjectPaymentRequest;
use App\Http\Requests\ProjectPayment\UpdateProjectPaymentRequest;
use App\Http\Resources\ProjectPaymentResource;
use App\Models\Project;
use App\Models\ProjectPayment;
use App\Services\ProjectPaymentService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Project payments — record, list, delete, update next-payment.
 *
 * Mirrors the thin-controller shape of ProjectAttachmentController.
 * All business logic lives in ProjectPaymentService. Authorization
 * goes through ProjectPaymentPolicy. The route group is gated by
 * `feature:accounting`.
 */
class ProjectPaymentController extends Controller
{
    public function __construct(
        private readonly ProjectPaymentService $payments,
    ) {
    }

    public function index(Request $request, Project $project): JsonResponse
    {
        $this->authorize('viewAny', [ProjectPayment::class, $project]);

        $perPage = min(max((int) $request->input('per_page', 25), 1), 100);

        $paginator = $this->payments->list($project, $perPage);

        return $this->paginated($paginator, ProjectPaymentResource::class);
    }

    public function store(StoreProjectPaymentRequest $request, Project $project): JsonResponse
    {
        $this->authorize('create', [ProjectPayment::class, $project]);

        $payment = $this->payments->record(
            $project,
            $request->validated(),
            $request->user(),
        );

        return $this->created(
            data: new ProjectPaymentResource($payment->load(['createdBy', 'attachment', 'invoice.currency'])),
            message: 'Payment recorded successfully.',
        );
    }

    public function update(UpdateProjectPaymentRequest $request, Project $project, ProjectPayment $payment): JsonResponse
    {
        $this->authorize('update', $payment);

        if ($payment->project_id !== $project->id) {
            return $this->error(
                code: 'NOT_FOUND',
                message: 'Payment not found for this project.',
                status: 404,
            );
        }

        $payment = $this->payments->update($payment, $request->validated());

        return $this->success(
            data: new ProjectPaymentResource($payment->load(['createdBy', 'attachment', 'invoice.currency'])),
            message: 'Payment updated.',
        );
    }

    public function collect(Project $project, ProjectPayment $payment): JsonResponse
    {
        $this->authorize('update', $payment);

        if ($payment->project_id !== $project->id) {
            return $this->error(
                code: 'NOT_FOUND',
                message: 'Payment not found for this project.',
                status: 404,
            );
        }

        $payment = $this->payments->markCollected($payment);

        return $this->success(
            data: new ProjectPaymentResource($payment->load(['createdBy', 'attachment', 'invoice.currency'])),
            message: 'Payment marked as collected.',
        );
    }

    public function destroy(Project $project, ProjectPayment $payment): JsonResponse
    {
        $this->authorize('delete', $payment);

        if ($payment->project_id !== $project->id) {
            return $this->error(
                code: 'NOT_FOUND',
                message: 'Payment not found for this project.',
                status: 404
            );
        }

        $this->payments->delete($payment);

        return $this->success(
            data: null,
            message: 'Payment deleted.',
        );
    }

    public function updateNextPayment(UpdateNextPaymentRequest $request, Project $project): JsonResponse
    {
        $this->authorize('updateNextPayment', $project);

        $data = $request->validated();

        if (isset($data['next_payment_date']) && $data['next_payment_date'] !== $project->next_payment_date?->toDateString()) {
            $data['next_payment_alert_sent_at'] = null;
        }

        if (blank($data['next_payment_date'])) {
            $data['next_payment_date'] = null;
            $data['next_payment_value_piasters'] = null;
            $data['next_payment_alert_sent_at'] = null;
        }

        $project->update($data);

        return $this->success(
            data: null,
            message: 'Next payment updated.',
        );
    }
}
