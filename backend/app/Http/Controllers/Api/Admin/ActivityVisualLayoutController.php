<?php

namespace App\Http\Controllers\Api\Admin;

use App\Domain\Journey\ActivityVisualLayoutValidator;
use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\UploadActivityVisualBackgroundRequest;
use App\Http\Requests\Admin\UpsertActivityVisualLayoutRequest;
use App\Http\Resources\ActivityVisualLayoutResource;
use App\Http\Traits\ApiResponse;
use App\Models\Activity;
use App\Models\ActivityVisualLayout;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Storage;

class ActivityVisualLayoutController extends Controller
{
    use ApiResponse;

    public function show(Activity $activity): JsonResponse
    {
        return $this->successResponse(
            $activity->visualLayout
                ? ActivityVisualLayoutResource::make($activity->visualLayout)
                : null
        );
    }

    public function upsert(
        UpsertActivityVisualLayoutRequest $request,
        Activity $activity,
        ActivityVisualLayoutValidator $validator,
    ): JsonResponse {
        $data = $validator->validate($activity, $request->validated('layout'));

        $layout = $activity->visualLayout()->firstOrNew();
        $layout->fill($data);
        $layout->activity()->associate($activity);
        $layout->save();

        return $this->successResponse(
            ActivityVisualLayoutResource::make($layout->fresh()),
            'Visual layout saved.'
        );
    }

    public function uploadBackground(UploadActivityVisualBackgroundRequest $request, Activity $activity): JsonResponse
    {
        $file = $request->file('background_image');
        $pageKey = $request->validated('page_key');
        $settings = $activity->visualLayout?->settings_json ?? [];
        $oldPath = $pageKey
            ? ($settings['pages'][$pageKey]['background_image_path'] ?? null)
            : $activity->visualLayout?->background_image_path;

        $newPath = $file->store("journey/activity-visuals/{$activity->id}", 'public');
        [$width, $height] = getimagesize($file->getRealPath()) ?: [null, null];

        $layout = $activity->visualLayout()->firstOrNew();
        $aspectRatio = $width && $height ? round($width / $height, 4) : null;
        $settings = $layout->settings_json ?? [];

        if ($pageKey) {
            $pages = is_array($settings['pages'] ?? null) ? $settings['pages'] : [];
            $pages[$pageKey] = array_merge($pages[$pageKey] ?? [], [
                'background_image_path' => $newPath,
                'background_image_original_name' => $file->getClientOriginalName(),
                'background_image_url' => Storage::disk('public')->url($newPath),
                'aspect_ratio' => $aspectRatio,
            ]);
            $settings['pages'] = $pages;
        }

        $layout->fill([
            'schema_version' => $layout->schema_version ?: ActivityVisualLayout::SCHEMA_VERSION,
            'background_image_path' => $pageKey ? $layout->background_image_path : $newPath,
            'background_image_original_name' => $pageKey ? $layout->background_image_original_name : $file->getClientOriginalName(),
            'aspect_ratio' => $pageKey ? ($layout->aspect_ratio ?: $aspectRatio) : ($aspectRatio ?: $layout->aspect_ratio),
            'image_fit' => $layout->image_fit ?: 'contain',
            'pending_effect' => $layout->pending_effect ?: 'none',
            'overlay_opacity' => $layout->overlay_opacity ?? 0,
            'elements_json' => $layout->elements_json ?? [],
            'settings_json' => $settings,
        ]);
        $layout->activity()->associate($activity);
        $layout->save();

        $this->deleteIfUnreferenced($oldPath, $layout->id);

        return $this->successResponse(
            ActivityVisualLayoutResource::make($layout->fresh()),
            'Background image uploaded.'
        );
    }

    public function destroyBackground(Activity $activity): JsonResponse
    {
        $pageKey = request()->query('page_key');
        $layout = $activity->visualLayout;
        if (! $layout) {
            return $this->successResponse(null, 'No background image to delete.');
        }

        if ($pageKey) {
            $settings = $layout->settings_json ?? [];
            $pages = is_array($settings['pages'] ?? null) ? $settings['pages'] : [];
            $oldPath = $pages[$pageKey]['background_image_path'] ?? null;
            if (! $oldPath) {
                return $this->successResponse(ActivityVisualLayoutResource::make($layout), 'No background image to delete.');
            }

            unset($pages[$pageKey]['background_image_path'], $pages[$pageKey]['background_image_original_name'], $pages[$pageKey]['background_image_url'], $pages[$pageKey]['aspect_ratio']);
            $settings['pages'] = $pages;
            $layout->update(['settings_json' => $settings]);

            $this->deleteIfUnreferenced($oldPath, $layout->id);

            return $this->successResponse(
                ActivityVisualLayoutResource::make($layout->fresh()),
                'Background image deleted.'
            );
        }

        if (! $layout->background_image_path) {
            return $this->successResponse(null, 'No background image to delete.');
        }

        $oldPath = $layout->background_image_path;
        $layout->update([
            'background_image_path' => null,
            'background_image_original_name' => null,
            'aspect_ratio' => null,
        ]);

        $this->deleteIfUnreferenced($oldPath, $layout->id);

        return $this->successResponse(
            ActivityVisualLayoutResource::make($layout->fresh()),
            'Background image deleted.'
        );
    }

    public function destroy(Activity $activity): JsonResponse
    {
        $activity->visualLayout?->delete();

        return $this->successResponse(null, 'Visual layout reset.');
    }

    private function deleteIfUnreferenced(?string $path, ?int $currentLayoutId = null): void
    {
        if (! $path) {
            return;
        }

        $query = ActivityVisualLayout::where('background_image_path', $path);
        if ($currentLayoutId) {
            $query->whereKeyNot($currentLayoutId);
        }

        if (! $query->exists()) {
            Storage::disk('public')->delete($path);
        }
    }
}
