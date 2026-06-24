<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\InvoiceBranding\UpdateInvoiceBrandingRequest;
use App\Http\Resources\InvoiceBrandingResource;
use App\Services\InvoiceBrandingService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Singleton invoice-branding settings controller — admin + accountant.
 * Mirrors the WorkRule admin controller shape; the service owns the
 * row + cache + logo upload semantics.
 */
class InvoiceBrandingController extends Controller
{
    public function __construct(
        private readonly InvoiceBrandingService $service,
    ) {
    }

    public function show(Request $request): JsonResponse
    {
        $this->ensureRole($request);

        return $this->success(
            data: new InvoiceBrandingResource($this->service->current()),
        );
    }

    public function update(UpdateInvoiceBrandingRequest $request): JsonResponse
    {
        $row = $this->service->update($request->validated(), $request->user());

        return $this->success(
            data: new InvoiceBrandingResource($row),
            message: 'Invoice branding updated.',
        );
    }

    public function uploadLogo(Request $request): JsonResponse
    {
        $this->ensureRole($request);

        $request->validate([
            'logo' => ['required', 'file', 'image', 'max:5120'],
        ]);

        $row = $this->service->uploadLogo($request->file('logo'), $request->user());

        return $this->success(
            data: new InvoiceBrandingResource($row),
            message: 'Logo uploaded.',
        );
    }

    public function deleteLogo(Request $request): JsonResponse
    {
        $this->ensureRole($request);

        $row = $this->service->deleteLogo($request->user());

        return $this->success(
            data: new InvoiceBrandingResource($row),
            message: 'Logo removed.',
        );
    }

    public function uploadFooterLogo(Request $request): JsonResponse
    {
        $this->ensureRole($request);

        $request->validate([
            'logo' => ['required', 'file', 'image', 'max:5120'],
        ]);

        $row = $this->service->uploadFooterLogo($request->file('logo'), $request->user());

        return $this->success(
            data: new InvoiceBrandingResource($row),
            message: 'Footer logo uploaded.',
        );
    }

    public function deleteFooterLogo(Request $request): JsonResponse
    {
        $this->ensureRole($request);

        $row = $this->service->deleteFooterLogo($request->user());

        return $this->success(
            data: new InvoiceBrandingResource($row),
            message: 'Footer logo removed.',
        );
    }

    public function uploadStamp(Request $request): JsonResponse
    {
        $this->ensureRole($request);

        $request->validate([
            'stamp' => ['required', 'file', 'image', 'max:5120'],
        ]);

        $row = $this->service->uploadStamp($request->file('stamp'), $request->user());

        return $this->success(
            data: new InvoiceBrandingResource($row),
            message: 'Stamp uploaded.',
        );
    }

    public function deleteStamp(Request $request): JsonResponse
    {
        $this->ensureRole($request);

        $row = $this->service->deleteStamp($request->user());

        return $this->success(
            data: new InvoiceBrandingResource($row),
            message: 'Stamp removed.',
        );
    }

    private function ensureRole(Request $request): void
    {
        $user = $request->user();
        abort_unless(
            $user !== null && ($user->isAdmin() || $user->isAccountant()),
            403,
            'Only admins or accountants can manage invoice branding.',
        );
    }
}
