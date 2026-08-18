<?php

namespace App\Http\Controllers\Api\Student;

use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponse;
use App\Models\Category;
use App\Models\SupportingResource;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\URL;
use Symfony\Component\HttpFoundation\StreamedResponse;

class SupportingResourceController extends Controller
{
    use ApiResponse;

    public function index(Request $request): JsonResponse
    {
        $allowedTypes = [
            'video_youtube', 'podcast', 'image', 'pdf', 'article', 'study', 'link', 'journey_workshop',
        ];

        $items = SupportingResource::where('is_published', true)
            ->where('visible_to_students', true)
            ->when(
                $request->filled('type') && in_array($request->query('type'), $allowedTypes, true),
                fn ($q) => $q->where('type', $request->query('type')),
            )
            ->with(['files', 'category:id,name_ar,name_en,color'])
            ->orderBy('order')
            ->orderByDesc('id')
            ->get()
            ->map(fn ($r) => $r->toClientArray())
            ->values();

        // Every domain rides along, not just the ones with material: the browse page
        // shows a folder tab per domain even when it is empty. Sent as a sibling key
        // so the existing `data` array — and every caller that unwraps it — is untouched.
        $categories = Category::orderBy('order')->orderBy('id')->get(['id', 'name_ar', 'name_en', 'color']);

        return $this->successResponse(['data' => $items, 'categories' => $categories]);
    }

    /** Files at or under this size are inlined as base64 so browser download
     *  managers (IDM) cannot intercept a PDF content-type response. */
    private const INLINE_MAX_BYTES = 8 * 1024 * 1024;

    /**
     * Return either inline base64 bytes or a short-lived signed URL.
     *
     * Prefer base64 for typical workshop PDFs: Internet Download Manager's
     * browser integration intercepts application/pdf responses (even in
     * iframes) and returns an empty 204. JSON is left alone. Larger files
     * fall back to a signed URL for the object/iframe embed.
     */
    public function fileUrl(SupportingResource $supportingResource): JsonResponse
    {
        abort_unless($supportingResource->isVisibleTo('student') && $supportingResource->file_path, 404);

        $disk = Storage::disk('public');
        abort_unless($disk->exists($supportingResource->file_path), 404);

        $size = $disk->size($supportingResource->file_path);
        $mime = $disk->mimeType($supportingResource->file_path) ?: 'application/pdf';

        if ($size > 0 && $size <= self::INLINE_MAX_BYTES) {
            return $this->successResponse([
                'mime'   => $mime,
                'base64' => base64_encode($disk->get($supportingResource->file_path)),
                'url'    => null,
            ]);
        }

        $url = URL::temporarySignedRoute(
            'student.supporting-resource.file',
            now()->addMinutes(10),
            ['supportingResource' => $supportingResource->id],
        );

        return $this->successResponse([
            'mime'   => $mime,
            'base64' => null,
            'url'    => $url,
        ]);
    }

    /**
     * Stream a published resource file via a temporary signed URL (no auth header).
     */
    public function file(SupportingResource $supportingResource): StreamedResponse
    {
        abort_unless($supportingResource->isVisibleTo('student') && $supportingResource->file_path, 404);

        $disk = Storage::disk('public');
        abort_unless($disk->exists($supportingResource->file_path), 404);

        // No ".pdf" in Content-Disposition — Internet Download Manager's browser
        // integration intercepts those responses and returns an empty 204, which
        // breaks the in-page viewer. The SPA labels the file from title_ar.
        return $disk->response($supportingResource->file_path, 'document', [
            'Content-Type'        => 'application/pdf',
            'Content-Disposition' => 'inline; filename="document"',
            // Hint download managers to leave this alone (best-effort).
            'X-Robots-Tag'        => 'noindex',
        ]);
    }
}
