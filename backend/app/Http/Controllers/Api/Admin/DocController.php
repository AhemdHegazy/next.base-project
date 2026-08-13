<?php

namespace App\Http\Controllers\Api\Admin;

use App\Domain\Docs\Actions\SaveDoc;
use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\StoreDocRequest;
use App\Http\Requests\Admin\UpdateDocRequest;
use App\Http\Resources\DocResource;
use App\Http\Traits\ApiResponse;
use App\Models\Doc;
use App\Models\DocSearchLog;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;

/**
 * The doc builder. Blocks are validated and normalised inside SaveDoc, which
 * also derives the slug and the search text so store and update cannot drift.
 */
class DocController extends Controller
{
    use ApiResponse;

    public function index(Request $request): JsonResponse
    {
        $docs = Doc::query()
            ->with(['section', 'tags'])
            ->when($request->filled('section_id'), fn ($query) => $query->where('section_id', $request->integer('section_id')))
            ->when($request->filled('q'), function ($query) use ($request) {
                $like = '%'.$request->string('q').'%';
                $query->where(fn ($inner) => $inner->where('title_ar', 'like', $like)->orWhere('search_text', 'like', $like));
            })
            ->orderBy('order')
            ->orderBy('id')
            ->get();

        return $this->successResponse(DocResource::collection($docs));
    }

    public function show(Doc $doc): JsonResponse
    {
        return $this->successResponse(new DocResource($doc->load(['section', 'tags'])));
    }

    public function store(StoreDocRequest $request, SaveDoc $action): JsonResponse
    {
        $doc = $action->execute(null, $request->validated(), $request->input('tag_ids'));

        return $this->successResponse(new DocResource($doc), null, 201);
    }

    public function update(UpdateDocRequest $request, Doc $doc, SaveDoc $action): JsonResponse
    {
        $doc = $action->execute($doc, $request->validated(), $request->input('tag_ids'));

        return $this->successResponse(new DocResource($doc));
    }

    public function destroy(Doc $doc): JsonResponse
    {
        $doc->delete();

        return $this->successResponse(null);
    }

    public function reorder(Request $request): JsonResponse
    {
        $request->validate([
            'ids' => 'required|array',
            'ids.*' => 'integer',
        ]);

        foreach ($request->input('ids') as $index => $id) {
            Doc::where('id', $id)->update(['order' => $index + 1]);
        }

        return $this->successResponse(null);
    }

    /**
     * Uploads an image for an image block and hands back its URL.
     *
     * Blocks store a plain URL string, so this sits alongside the seeded
     * screenshots under /docs-media without the renderer knowing the difference.
     */
    public function uploadImage(Request $request, Doc $doc): JsonResponse
    {
        $request->validate([
            'image' => 'required|file|mimes:png,jpg,jpeg,webp,gif|max:8192',
        ], [], ['image' => 'الصورة']);

        $path = $request->file('image')->store(Doc::IMAGE_DIR, Doc::IMAGE_DISK);

        return $this->successResponse([
            'path' => $path,
            'url' => Storage::disk(Doc::IMAGE_DISK)->url($path),
        ]);
    }

    /** What readers actually search for — drives the next documents to write. */
    public function searchStats(): JsonResponse
    {
        $rows = DocSearchLog::query()
            ->selectRaw('`query`, COUNT(*) as searches, MAX(results_count) as best_results, MAX(created_at) as last_searched_at')
            ->whereNotNull('query')
            ->groupBy('query')
            ->orderByDesc('searches')
            ->limit(50)
            ->get();

        return $this->successResponse($rows);
    }
}
