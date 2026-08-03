<?php

namespace App\Http\Resources;

use App\Models\ActivityVisualLayout;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @property-read ActivityVisualLayout $resource
 */
class ActivityVisualLayoutResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $settings = $this->settings_json ?? [];
        if (is_array($settings['pages'] ?? null)) {
            foreach ($settings['pages'] as $key => $page) {
                if (is_array($page) && ! empty($page['background_image_path'])) {
                    $settings['pages'][$key]['background_image_url'] = \Illuminate\Support\Facades\Storage::disk('public')->url($page['background_image_path']);
                }
            }
        }

        return [
            'id' => $this->id,
            'activity_id' => $this->activity_id,
            'schema_version' => $this->schema_version,
            'background_image_url' => $this->background_image_url,
            'aspect_ratio' => $this->aspect_ratio,
            'image_fit' => $this->image_fit,
            'pending_effect' => $this->pending_effect,
            'overlay_opacity' => $this->overlay_opacity,
            'elements' => $this->elements_json ?? [],
            'settings' => $settings,
            'created_at' => $this->created_at?->toISOString(),
            'updated_at' => $this->updated_at?->toISOString(),
        ];
    }
}
