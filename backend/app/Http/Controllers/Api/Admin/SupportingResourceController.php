<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponse;
use App\Models\SupportingResource;
use App\Models\SupportingResourceFile;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;

class SupportingResourceController extends Controller
{
    use ApiResponse;

    /** Relations every single-item response loads, so toClientArray() can serialise them. */
    private const WITH_RELATIONS = ['files', 'category:id,name_ar,name_en,color'];

    /** Where a podcast upload lands before the form that owns it is saved. */
    public const AUDIO_TMP_DIR = 'supporting-resources/audio/tmp';

    /** Where it is moved once a resource actually references it. */
    public const AUDIO_DIR = 'supporting-resources/audio';

    /** Max upload size in kilobytes (50 MB). Also needs php.ini + nginx headroom — see the spec. */
    private const AUDIO_MAX_KB = 51200;

    private const AUDIO_MIMETYPES = 'audio/mpeg,audio/mp3,audio/mp4,audio/x-m4a,audio/aac,audio/wav,audio/x-wav,audio/ogg,audio/webm';

    public function index(Request $request): JsonResponse
    {
        $perPage = (int) $request->input('per_page', 20);
        $page    = (int) $request->input('page', 1);

        $q = SupportingResource::query()
            ->with('category:id,name_ar,name_en,color')
            ->orderBy('order')->orderByDesc('id');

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
        return $this->successResponse($resource->fresh()->load(self::WITH_RELATIONS)->toClientArray(), 'تمت إضافة المادة الإثرائية', 201);
    }

    public function show(SupportingResource $supportingResource): JsonResponse
    {
        return $this->successResponse($supportingResource->load(self::WITH_RELATIONS)->toClientArray());
    }

    public function update(Request $request, SupportingResource $supportingResource): JsonResponse
    {
        $oldFilePath = $supportingResource->file_path;

        $data = $this->validatePayload($request, $supportingResource);
        $supportingResource->update($data['fields']);
        $this->handleFiles($request, $supportingResource, $data['files']);

        // Switching a podcast to an external link — or replacing the attachment — leaves the
        // previous file referenced by nothing, so it goes with it.
        $this->deleteReplacedFile($oldFilePath, $supportingResource->file_path);

        return $this->successResponse($supportingResource->fresh()->load(self::WITH_RELATIONS)->toClientArray(), 'تم تحديث المادة الإثرائية');
    }

    /**
     * Receive a podcast audio file on its own, before the form that will reference it is
     * submitted. Uploading up front is what makes a real progress bar possible: the browser
     * cannot report progress for the multipart save, and a 50 MB save would otherwise look
     * frozen. The file waits in tmp until a resource claims it.
     */
    public function uploadAudio(Request $request): JsonResponse
    {
        $request->validate([
            'file' => ['required', 'file', 'mimetypes:'.self::AUDIO_MIMETYPES, 'max:'.self::AUDIO_MAX_KB],
        ], [
            'file.required'  => 'اختر ملفًا صوتيًا',
            'file.mimetypes' => 'الملف ليس ملفًا صوتيًا مدعومًا (mp3 · m4a · wav · ogg)',
            'file.max'       => 'حجم الملف يتجاوز 50 ميجابايت',
        ]);

        $upload = $request->file('file');
        $path   = $upload->store(self::AUDIO_TMP_DIR, 'public');

        return $this->successResponse([
            'path' => $path,
            'url'  => Storage::disk('public')->url($path),
            'name' => $upload->getClientOriginalName(),
            'size' => $upload->getSize(),
        ], 'تم رفع الملف الصوتي');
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
        return $this->successResponse(null, 'تم حذف المادة الإثرائية');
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
    private function validatePayload(Request $request, ?SupportingResource $existing = null): array
    {
        $required = $existing ? 'sometimes|required' : 'required';

        $type      = $request->input('type');
        $isPodcast = $type === 'podcast';
        // Dual-source types: podcast (audio) and journey_workshop (PDF). Same field
        // name `podcast_source` keeps the admin form's existing picker reusable.
        $isDualSource = in_array($type, ['podcast', 'journey_workshop'], true);
        // Anything but an explicit 'file' means link, which keeps pre-existing
        // link-only podcasts valid when the field is absent.
        $fromFile  = $isDualSource && $request->input('podcast_source') === 'file';

        // A link is required for the types that have no other content, and for a
        // link-sourced dual-source type. A file-sourced one must not demand one.
        $urlRequired = in_array($type, ['video_youtube', 'link'], true) || ($isDualSource && ! $fromFile);
        // On edit the admin may keep the audio already attached, so no new upload arrives.
        $audioRequired = $isPodcast && $fromFile && ! $existing?->file_path;
        // Journey workshop PDF: required on create when source=file, or on edit when
        // switching to file with nothing stored yet.
        $workshopPdfRequired = $type === 'journey_workshop' && $fromFile
            && ! $existing?->file_path && ! $request->hasFile('file');

        $request->validate([
            'title_ar'         => "{$required}|string|max:255",
            'title_en'         => 'nullable|string|max:255',
            'type'             => "{$required}|in:video_youtube,podcast,image,pdf,article,study,link,journey_workshop",
            'category_id'      => ['nullable', 'integer', Rule::exists('categories', 'id')],
            'description_ar'   => 'nullable|string|max:5000',
            'url'              => [Rule::requiredIf($urlRequired), 'nullable', 'url', 'max:1000'],
            'podcast_source'   => ['nullable', Rule::requiredIf($isDualSource), 'in:link,file'],
            'audio_path'       => [Rule::requiredIf($audioRequired), 'nullable', 'string', $this->audioTmpPathRule()],
            'body_markdown'    => 'nullable|required_if:type,article|string',
            'file'             => [Rule::requiredIf($workshopPdfRequired), 'nullable', 'file', 'max:102400'],
            'images'           => 'nullable|array',
            'images.*'         => 'nullable|file|image|max:8192',
            'is_published'          => 'nullable|boolean',
            'visible_to_students'   => 'nullable|boolean',
            'visible_to_teachers'   => 'nullable|boolean',
            'order'                 => 'nullable|integer',
        ], [
            'url.required'      => 'الرابط مطلوب لهذا النوع من المادة الإثرائية',
            'url.required_if'   => 'الرابط مطلوب لهذا النوع من المادة الإثرائية',
            'url.url'           => 'الرابط غير صالح',
            'audio_path.required'    => 'الملف الصوتي مطلوب',
            'podcast_source.required' => 'اختر مصدر المحتوى',
            'podcast_source.in'       => 'مصدر المحتوى غير مدعوم',
            'file.required'     => 'ملف PDF مطلوب',
            'body_markdown.required_if' => 'محتوى المقال مطلوب لهذا النوع',
            'type.in'           => 'نوع المادة الإثرائية غير مدعوم',
            'category_id.exists'  => 'المجال المحدد غير موجود',
            'category_id.integer' => 'المجال المحدد غير صالح',
        ]);

        $fields = [
            'title_ar'       => $request->input('title_ar'),
            'title_en'       => $request->input('title_en'),
            'type'           => $request->input('type'),
            // The admin form posts multipart, so "no category" arrives as '' rather
            // than null — `?:` collapses both to null.
            'category_id'    => $request->input('category_id') ?: null,
            'description_ar' => $request->input('description_ar'),
            'url'            => $request->input('url'),
            'body_markdown'  => $request->input('body_markdown'),
            'is_published'         => (bool) $request->boolean('is_published', true),
            'visible_to_students'  => (bool) $request->boolean('visible_to_students', true),
            'visible_to_teachers'  => (bool) $request->boolean('visible_to_teachers', false),
            'order'                => (int) ($request->input('order') ?? 0),
        ];

        // single file (pdf, study, journey_workshop)
        if ($request->hasFile('file')) {
            $fields['file_path'] = $request->file('file')->store('supporting-resources/files', 'public');
        }

        if ($isPodcast) {
            // Store one source or the other, never both — is_podcast_external is derived
            // from exactly that, and the student player picks its branch the same way.
            if ($fromFile) {
                $fields['url'] = null;
                if ($tmpPath = $request->input('audio_path')) {
                    $fields['file_path'] = $this->promoteAudio($tmpPath);
                }
            } else {
                $fields['file_path'] = null;
            }
        }

        if ($type === 'journey_workshop') {
            // Same mutual exclusion as podcast: link XOR PDF file.
            if ($fromFile) {
                $fields['url'] = null;
            } else {
                $fields['file_path'] = null;
            }
        }

        return [
            'fields' => $fields,
            'files'  => $request->file('images') ?? [],
        ];
    }

    /**
     * Accepts only a name inside the audio tmp directory that is actually on disk, so a
     * crafted `audio_path` cannot point the resource at an arbitrary stored file.
     */
    private function audioTmpPathRule(): \Closure
    {
        return function (string $attribute, mixed $value, \Closure $fail): void {
            if (!is_string($value) || !preg_match('#^'.preg_quote(self::AUDIO_TMP_DIR, '#').'/[A-Za-z0-9._-]+$#', $value)) {
                $fail('مسار الملف الصوتي غير صالح');
                return;
            }
            if (!Storage::disk('public')->exists($value)) {
                $fail('الملف الصوتي غير موجود، أعد رفعه');
            }
        };
    }

    /** Move a just-uploaded audio file out of tmp so the cleanup command stops seeing it. */
    private function promoteAudio(string $tmpPath): string
    {
        $disk   = Storage::disk('public');
        $name   = basename($tmpPath);
        $target = self::AUDIO_DIR.'/'.$name;

        if ($disk->exists($target)) {
            $target = self::AUDIO_DIR.'/'.uniqid().'-'.$name;
        }
        $disk->move($tmpPath, $target);

        return $target;
    }

    /** Drop an audio/document file the resource no longer points at. */
    private function deleteReplacedFile(?string $oldPath, ?string $newPath): void
    {
        if ($oldPath && $oldPath !== $newPath) {
            Storage::disk('public')->delete($oldPath);
        }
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
