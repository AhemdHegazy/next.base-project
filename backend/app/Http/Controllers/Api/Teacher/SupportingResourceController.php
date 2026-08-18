<?php

namespace App\Http\Controllers\Api\Teacher;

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

    /** Files at or under this size are inlined as base64 (same as student). */
    private const INLINE_MAX_BYTES = 8 * 1024 * 1024;

    public function index(Request $request): JsonResponse
    {
        $allowedTypes = [
            'video_youtube', 'podcast', 'image', 'pdf', 'article', 'study', 'link', 'journey_workshop',
        ];

        $items = SupportingResource::where('is_published', true)
            ->where('visible_to_teachers', true)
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

        // Same as the student endpoint: every domain ships so empty folder tabs still render.
        $categories = Category::orderBy('order')->orderBy('id')->get(['id', 'name_ar', 'name_en', 'color']);

        return $this->successResponse(['data' => $items, 'categories' => $categories]);
    }

    public function fileUrl(SupportingResource $supportingResource): JsonResponse
    {
        abort_unless($supportingResource->isVisibleTo('teacher') && $supportingResource->file_path, 404);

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
            'teacher.supporting-resource.file',
            now()->addMinutes(10),
            ['supportingResource' => $supportingResource->id],
        );

        return $this->successResponse([
            'mime'   => $mime,
            'base64' => null,
            'url'    => $url,
        ]);
    }

    public function file(SupportingResource $supportingResource): StreamedResponse
    {
        abort_unless($supportingResource->isVisibleTo('teacher') && $supportingResource->file_path, 404);

        $disk = Storage::disk('public');
        abort_unless($disk->exists($supportingResource->file_path), 404);

        return $disk->response($supportingResource->file_path, 'document', [
            'Content-Type'        => 'application/pdf',
            'Content-Disposition' => 'inline; filename="document"',
            'X-Robots-Tag'        => 'noindex',
        ]);
    }
}
