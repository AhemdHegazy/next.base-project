<?php

namespace App\Http\Controllers\Api\Public;

use App\Http\Controllers\Controller;
use App\Http\Resources\GuestPageResource;
use App\Models\GuestPage;
use Illuminate\Http\JsonResponse;

class GuestPageController extends Controller
{
    public function show(): JsonResponse
    {
        return response()->json([
            'success' => true,
            'data'    => new GuestPageResource(GuestPage::current()),
        ]);
    }
}
