<?php

namespace App\Http\Controllers\Api\Public;

use App\Http\Controllers\Controller;
use App\Http\Resources\FaqResource;
use App\Http\Traits\ApiResponse;
use App\Models\Faq;
use Illuminate\Http\JsonResponse;

class FaqController extends Controller
{
    use ApiResponse;

    /** The published FAQ list rendered in the landing page accordion. */
    public function index(): JsonResponse
    {
        $faqs = Faq::query()
            ->where('is_active', true)
            ->orderBy('order')
            ->orderBy('id')
            ->get();

        return $this->successResponse(FaqResource::collection($faqs));
    }
}
