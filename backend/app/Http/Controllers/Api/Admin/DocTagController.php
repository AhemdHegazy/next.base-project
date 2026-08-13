<?php

namespace App\Http\Controllers\Api\Admin;

use App\Domain\Docs\DocSlug;
use App\Http\Controllers\Controller;
use App\Http\Resources\DocTagResource;
use App\Http\Traits\ApiResponse;
use App\Models\DocTag;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class DocTagController extends Controller
{
    use ApiResponse;

    public function index(): JsonResponse
    {
        $tags = DocTag::query()
            ->withCount('docs')
            ->orderBy('order')
            ->orderBy('id')
            ->get();

        return $this->successResponse(DocTagResource::collection($tags));
    }

    public function store(Request $request): JsonResponse
    {
        $data = $this->validated($request, isUpdate: false);

        $data['slug'] = DocSlug::make(DocTag::class, $data['slug'] ?? $data['name_ar'], 'tag');
        $data['order'] ??= (int) DocTag::max('order') + 1;

        return $this->successResponse(new DocTagResource(DocTag::create($data)), null, 201);
    }

    public function update(Request $request, DocTag $docTag): JsonResponse
    {
        $data = $this->validated($request, isUpdate: true);

        if (array_key_exists('slug', $data)) {
            $data['slug'] = DocSlug::make(DocTag::class, $data['slug'] ?: $docTag->name_ar, 'tag', $docTag->id);
        }

        $docTag->update($data);

        return $this->successResponse(new DocTagResource($docTag->fresh()));
    }

    public function destroy(DocTag $docTag): JsonResponse
    {
        $docTag->delete();

        return $this->successResponse(null);
    }

    /** @return array<string, mixed> */
    private function validated(Request $request, bool $isUpdate): array
    {
        return $request->validate([
            'name_ar' => ($isUpdate ? 'sometimes|' : '').'required|string|max:255',
            'slug' => 'sometimes|nullable|string|max:160',
            'color' => 'sometimes|nullable|string|max:9',
            'order' => 'sometimes|nullable|integer|min:0',
        ], [], [
            'name_ar' => 'اسم الوسم',
            'color' => 'اللون',
        ]);
    }
}
