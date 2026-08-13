<?php

namespace App\Http\Controllers\Api;

use App\Domain\Docs\Actions\BuildDocsIndex;
use App\Domain\Docs\Actions\SearchDocs;
use App\Domain\Docs\DocAudience;
use App\Http\Controllers\Controller;
use App\Http\Resources\DocResource;
use App\Http\Resources\DocSummaryResource;
use App\Models\Doc;
use App\Models\DocSearchLog;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * The reading side of the docs centre, for every audience.
 *
 * One controller serves both the public routes and the authenticated ones:
 * DocAudience::forUser(null) is 'public', so a guest request naturally resolves
 * to the public audience and a signed-in request to that reader's role. The
 * 401 on the authenticated group comes from route middleware, not from here.
 */
class DocViewerController extends Controller
{
    public function index(Request $request, BuildDocsIndex $action): JsonResponse
    {
        return response()->json([
            'success' => true,
            'data' => $action->execute($this->audience($request)),
        ]);
    }

    public function show(Request $request, string $slug): JsonResponse
    {
        $doc = Doc::query()
            ->visibleTo($this->audience($request))
            ->with(['section', 'tags'])
            ->where('slug', $slug)
            ->firstOrFail();

        return response()->json([
            'success' => true,
            'data' => new DocResource($doc),
        ]);
    }

    public function search(Request $request, SearchDocs $action): JsonResponse
    {
        $request->validate([
            'q' => 'nullable|string|max:191',
            'tags' => 'nullable|array',
            'tags.*' => 'integer',
        ]);

        $results = $action->execute(
            $this->audience($request),
            $request->query('q'),
            array_map('intval', (array) $request->query('tags', [])),
            $request->user('sanctum'),
        );

        return response()->json([
            'success' => true,
            'data' => DocSummaryResource::collection($results),
        ]);
    }

    /** Distinct terms, most recently searched first. */
    public function searchHistory(Request $request): JsonResponse
    {
        $history = DocSearchLog::query()
            ->selectRaw('`query`, MAX(id) as last_id')
            ->where('user_id', $request->user('sanctum')->id)
            ->whereNotNull('query')
            ->groupBy('query')
            ->orderByDesc('last_id')
            ->limit(DocSearchLog::HISTORY_LIMIT)
            ->pluck('query');

        return response()->json(['success' => true, 'data' => $history]);
    }

    public function clearSearchHistory(Request $request): JsonResponse
    {
        DocSearchLog::where('user_id', $request->user('sanctum')->id)->delete();

        return response()->json(['success' => true, 'data' => null]);
    }

    private function audience(Request $request): string
    {
        return DocAudience::forUser($request->user('sanctum'));
    }
}
