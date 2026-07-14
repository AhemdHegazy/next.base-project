<?php

namespace App\Http\Controllers\Api\Student;

use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponse;
use App\Models\SupportingResource;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class SupportingResourceController extends Controller
{
    use ApiResponse;

    public function index(Request $request): JsonResponse
    {
        $items = SupportingResource::where('is_published', true)
            ->with('files')
            ->orderBy('order')
            ->orderByDesc('id')
            ->get()
            ->map(fn ($r) => $r->toClientArray())
            ->values();

        return $this->successResponse(['data' => $items]);
    }
}