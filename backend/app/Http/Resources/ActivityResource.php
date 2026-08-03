<?php

namespace App\Http\Resources;

use App\Domain\Journey\ActivityConfig;
use App\Models\Activity;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * The unified activity contract the student presentation layer consumes.
 *
 * Shape:
 *   { id, type, title, order, grade: { lower, upper }, config, locked }
 *
 * `config` is the type-normalised {@see ActivityConfig::normalize} output, with any
 * runtime options (loaded lists such as skills / related values) merged in via
 * {@see self::$configExtra}. `locked` is resolved on the server (single source of
 * truth); React only renders it.
 *
 * @property-read Activity $resource
 */
class ActivityResource extends JsonResource
{
    /** Whether this activity is locked for the current student (server-computed). */
    public bool $locked = false;

    /** Runtime options merged into `config` (e.g. skills, related_values). */
    public array $configExtra = [];

    /**
     * Convenience factory so callers can attach the computed lock state and any
     * runtime config options in one call.
     *
     * @param  array<string, mixed>  $configExtra
     */
    public static function for(Activity $activity, bool $locked = false, array $configExtra = []): self
    {
        $resource = new self($activity);
        $resource->locked = $locked;
        $resource->configExtra = $configExtra;

        return $resource;
    }

    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $visualSettings = $this->visualLayout?->settings_json ?? [];
        if (is_array($visualSettings['pages'] ?? null)) {
            foreach ($visualSettings['pages'] as $key => $page) {
                if (is_array($page) && ! empty($page['background_image_path'])) {
                    $visualSettings['pages'][$key]['background_image_url'] = \Illuminate\Support\Facades\Storage::disk('public')->url($page['background_image_path']);
                }
            }
        }

        return [
            'id'    => $this->id,
            'type'  => $this->type,
            'title' => $this->title_ar,
            'order' => $this->order,
            'grade' => [
                'lower' => $this->grade_lower,
                'upper' => $this->grade_upper,
            ],
            'config' => array_merge(
                ActivityConfig::normalize($this->type, $this->config_json),
                $this->configExtra,
            ),
            'locked' => $this->locked,
            'visual_layout' => $this->visualLayout
                ? [
                    'schema_version' => $this->visualLayout->schema_version,
                    'background_image_url' => $this->visualLayout->background_image_url,
                    'aspect_ratio' => $this->visualLayout->aspect_ratio,
                    'image_fit' => $this->visualLayout->image_fit,
                    'pending_effect' => $this->visualLayout->pending_effect,
                    'overlay_opacity' => $this->visualLayout->overlay_opacity,
                    'elements' => $this->visualLayout->elements_json ?? [],
                    'settings' => $visualSettings,
                ]
                : null,
        ];
    }
}
