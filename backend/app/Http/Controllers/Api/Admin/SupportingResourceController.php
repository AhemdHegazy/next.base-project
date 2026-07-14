<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponse;
use App\Models\SupportingResource;
use App\Models\SupportingResourceFile;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;

class SupportingResourceController extends Controller
{
    use ApiResponse;

    public function index(Request $request): JsonResponse
    {
        $perPage = (int) $request->input('per_page', 20);
        $page    = (int) $request->input('page', 1);

        $q = SupportingResource::query()->orderBy('order')->orderByDesc('id');

        if ($type = $request->input('type')) {
            $q->where('type', $type);
        }
        if ($search = $request->input('q')) {
            $q->where('title_ar', 'like', "%{$search}%");
        }

        $items = $q->paginate($perPage, ['*'], 'page', $page);

        $data = collect($items->items())->map(fn ($r) => $r->toClientArray())->all();

        return $this->successResponse([
            'data' => $data,
            'meta' => [
                'current_page' => $items->currentPage(),
                'per_page'     => $items->perPage(),
                'total'        => $items->total(),
                'last_page'    => $items->lastPage(),
            ],
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $this->validatePayload($request);
        $resource = SupportingResource::create($data['fields']);
        $this->handleFiles($request, $resource, $data['files']);
        return $this->successResponse($resource->fresh()->load('files')->toClientArray(), 'تمت إضافة الورشة', 201);
    }

    public function show(SupportingResource $supportingResource): JsonResponse
    {
        return $this->successResponse($supportingResource->load('files')->toClientArray());
    }

    public function update(Request $request, SupportingResource $supportingResource): JsonResponse
    {
        $data = $this->validatePayload($request, true);
        $supportingResource->update($data['fields']);
        $this->handleFiles($request, $supportingResource, $data['files']);
        return $this->successResponse($supportingResource->fresh()->load('files')->toClientArray(), 'تم تحديث الورشة');
    }

    public function destroy(SupportingResource $supportingResource): JsonResponse
    {
        // remove associated files from disk
        foreach ($supportingResource->files as $f) {
            Storage::disk('public')->delete($f->file_path);
        }
        if ($supportingResource->file_path) {
            Storage::disk('public')->delete($supportingResource->file_path);
        }
        $supportingResource->delete();
        return $this->successResponse(null, 'تم حذف الورشة');
    }

    public function reorder(Request $request): JsonResponse
    {
        $request->validate(['items' => 'required|array', 'items.*.id' => 'integer|exists:supporting_resources,id', 'items.*.order' => 'integer']);
        foreach ($request->items as $row) {
            SupportingResource::where('id', $row['id'])->update(['order' => $row['order']]);
        }
        return $this->successResponse(null, 'تم إعادة الترتيب');
    }

    public function removeFile(SupportingResource $supportingResource, SupportingResourceFile $file): JsonResponse
    {
        abort_unless($file->resource_id === $supportingResource->id, 404);
        Storage::disk('public')->delete($file->file_path);
        $file->delete();
        return $this->successResponse(null, 'تم حذف الملف');
    }

    /**
     * @return array{fields:array<string,mixed>,files:array<int,\Illuminate\Http\UploadedFile>}
     */
    private function validatePayload(Request $request, bool $isUpdate = false): array
    {
        $required = $isUpdate ? 'sometimes|required' : 'required';
        $request->validate([
            'title_ar'         => "{$required}|string|max:255",
            'title_en'         => 'nullable|string|max:255',
            'type'             => "{$required}|in:video_youtube,podcast,image,pdf,article,study,link",
            'description_ar'   => 'nullable|string|max:5000',
            'url'              => 'nullable|required_if:type,video_youtube,podcast,link|nullable|url|max:1000',
            'body_markdown'    => 'nullable|required_if:type,article|string',
            'file'             => 'nullable|file|max:20480',
            'images'           => 'nullable|array',
            'images.*'         => 'nullable|file|image|max:8192',
            'is_published'     => 'nullable|boolean',
            'order'            => 'nullable|integer',
        ], [
            'url.required_if'   => 'الرابط مطلوب لهذا النوع من الورش',
            'url.url'           => 'الرابط غير صالح',
            'body_markdown.required_if' => 'محتوى المقال مطلوب لهذا النوع',
            'type.in'           => 'نوع الورشة غير مدعوم',
        ]);

        $fields = [
            'title_ar'       => $request->input('title_ar'),
            'title_en'       => $request->input('title_en'),
            'type'           => $request->input('type'),
            'description_ar' => $request->input('description_ar'),
            'url'            => $request->input('url'),
            'body_markdown'  => $request->input('body_markdown'),
            'is_published'   => (bool) $request->boolean('is_published', true),
            'order'          => (int) ($request->input('order') ?? 0),
        ];

        // single file (pdf, image, podcast)
        if ($request->hasFile('file')) {
            $fields['file_path'] = $request->file('file')->store('supporting-resources/files', 'public');
        }

        return [
            'fields' => $fields,
            'files'  => $request->file('images') ?? [],
        ];
    }

    /**
     * @param  array<int, \Illuminate\Http\UploadedFile>  $images
     */
    private function handleFiles(Request $request, SupportingResource $resource, array $images): void
    {
        // Remove old gallery images if requested
        if ($removed = $request->input('removed_image_ids')) {
            $files = SupportingResourceFile::whereIn('id', (array) $removed)
                ->where('resource_id', $resource->id)
                ->get();
            foreach ($files as $f) {
                Storage::disk('public')->delete($f->file_path);
                $f->delete();
            }
        }

        foreach ($images as $idx => $img) {
            if (!$img) continue;
            $path = $img->store('supporting-resources/gallery', 'public');
            SupportingResourceFile::create([
                'resource_id' => $resource->id,
                'file_path'   => $path,
                'order'       => $idx,
            ]);
        }
    }
}