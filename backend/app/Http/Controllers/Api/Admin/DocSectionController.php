<?php

namespace App\Http\Controllers\Api\Admin;

use App\Domain\Docs\DocSlug;
use App\Http\Controllers\Controller;
use App\Http\Resources\DocSectionResource;
use App\Http\Traits\ApiResponse;
use App\Models\DocSection;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class DocSectionController extends Controller
{
    use ApiResponse;

    public function index(): JsonResponse
    {
        $sections = DocSection::query()
            ->withCount('docs')
            ->orderBy('order')
            ->orderBy('id')
            ->get();

        return $this->successResponse(DocSectionResource::collection($sections));
    }

    public function store(Request $request): JsonResponse
    {
        $data = $this->validated($request, isUpdate: false);

        $data['slug'] = DocSlug::make(DocSection::class, $data['slug'] ?? $data['title_ar'], 'section');
        $data['order'] ??= (int) DocSection::max('order') + 1;

        $section = DocSection::create($data);

        return $this->successResponse(new DocSectionResource($section), null, 201);
    }

    public function update(Request $request, DocSection $docSection): JsonResponse
    {
        $data = $this->validated($request, isUpdate: true);

        if (array_key_exists('slug', $data)) {
            $data['slug'] = DocSlug::make(DocSection::class, $data['slug'] ?: $docSection->title_ar, 'section', $docSection->id);
        }

        $docSection->update($data);

        return $this->successResponse(new DocSectionResource($docSection->fresh()));
    }

    /**
     * Documents survive their section — the FK is nullOnDelete, so they fall
     * back to the "مستندات عامة" group rather than disappearing with it.
     */
    public function destroy(DocSection $docSection): JsonResponse
    {
        $docSection->delete();

        return $this->successResponse(null);
    }

    public function reorder(Request $request): JsonResponse
    {
        $request->validate(['ids' => 'required|array', 'ids.*' => 'integer']);

        foreach ($request->input('ids') as $index => $id) {
            DocSection::where('id', $id)->update(['order' => $index + 1]);
        }

        return $this->successResponse(null);
    }

    /** @return array<string, mixed> */
    private function validated(Request $request, bool $isUpdate): array
    {
        return $request->validate([
            'title_ar' => ($isUpdate ? 'sometimes|' : '').'required|string|max:255',
            'slug' => 'sometimes|nullable|string|max:160',
            'icon' => 'sometimes|nullable|string|max:60',
            'order' => 'sometimes|nullable|integer|min:0',
            'is_published' => 'sometimes|boolean',
        ], [], [
            'title_ar' => 'اسم القسم',
            'icon' => 'الأيقونة',
        ]);
    }
}
