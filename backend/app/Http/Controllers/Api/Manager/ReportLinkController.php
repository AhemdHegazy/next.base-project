<?php

namespace App\Http\Controllers\Api\Manager;

use App\Http\Controllers\Controller;
use App\Http\Resources\ReportLinkResource;
use App\Http\Traits\ApiResponse;
use App\Models\ReportLink;
use Illuminate\Http\JsonResponse;

class ReportLinkController extends Controller
{
    use ApiResponse;

    public function index(): JsonResponse
    {
        return $this->successResponse(
            ReportLinkResource::collection(
                ReportLink::where('is_active', true)->latest()->get()
            )
        );
    }
}
