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
        ];
    }
}
