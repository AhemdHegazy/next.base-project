<?php

namespace App\Http\Controllers\Api\Admin;

use App\Domain\Reports\Actions\CreateReportLink;
use App\Domain\Reports\Actions\DeleteReportLink;
use App\Domain\Reports\Actions\EmailManagersOfReportLink;
use App\Domain\Reports\Actions\NotifyManagersOfReportLink;
use App\Domain\Reports\Actions\UpdateReportLink;
use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\StoreReportLinkRequest;
use App\Http\Requests\Admin\UpdateReportLinkRequest;
use App\Http\Resources\ReportLinkResource;
use App\Http\Traits\ApiResponse;
use App\Models\ReportLink;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ReportLinkController extends Controller
{
    use ApiResponse;

    public function index(Request $request): JsonResponse
    {
        $query = ReportLink::query();

        if ($request->search) {
            $query->where(fn ($q) => $q->where('title', 'like', "%{$request->search}%")
                ->orWhere('description', 'like', "%{$request->search}%")
            );
        }

        return $this->successResponse(ReportLinkResource::collection($query->latest()->get()));
    }

    public function store(StoreReportLinkRequest $request, CreateReportLink $action): JsonResponse
    {
        $reportLink = $action->execute($request->validated());

        return response()->json(['success' => true, 'data' => new ReportLinkResource($reportLink)], 201);
    }

    public function show(ReportLink $reportLink): JsonResponse
    {
        return response()->json(['success' => true, 'data' => new ReportLinkResource($reportLink)]);
    }

    public function update(UpdateReportLinkRequest $request, ReportLink $reportLink, UpdateReportLink $action): JsonResponse
    {
        $reportLink = $action->execute($reportLink, $request->validated());

        return response()->json(['success' => true, 'data' => new ReportLinkResource($reportLink)]);
    }

    public function destroy(ReportLink $reportLink, DeleteReportLink $action): JsonResponse
    {
        $action->execute($reportLink);

        return response()->json(['success' => true, 'data' => null]);
    }

    public function notify(ReportLink $reportLink, NotifyManagersOfReportLink $action): JsonResponse
    {
        $count = $action->execute($reportLink);

        return $this->successResponse(['notified' => $count], 'تمّ إرسال الإشعار إلى المنسّقين داخل المنصة');
    }

    public function notifyEmail(ReportLink $reportLink, EmailManagersOfReportLink $action): JsonResponse
    {
        $count = $action->execute($reportLink);

        return $this->successResponse(['notified' => $count], 'تمّ إرسال التقرير إلى المنسّقين عبر البريد الإلكتروني');
    }
}
