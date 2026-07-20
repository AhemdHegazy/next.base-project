<?php

namespace App\Http\Controllers\Api\Student;

use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponse;
use App\Models\SupportingResource;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\StreamedResponse;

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

    /**
     * Stream a published resource's file (PDF / study) through the API — which
     * carries the CORS + auth the public /storage URL lacks — with an *inline*
     * disposition. The SPA fetches this as a same-origin blob so the browser
     * renders the PDF in place instead of prompting a cross-origin download.
     */
    public function file(SupportingResource $supportingResource): StreamedResponse
    {
        abort_unless($supportingResource->is_published && $supportingResource->file_path, 404);

        $disk = Storage::disk('public');
        abort_unless($disk->exists($supportingResource->file_path), 404);

        $ext  = pathinfo($supportingResource->file_path, PATHINFO_EXTENSION);
        $name = ($supportingResource->title_ar ?: 'file').($ext ? ".{$ext}" : '');

        // response() defaults to an inline Content-Disposition.
        return $disk->response($supportingResource->file_path, $name);
    }
}