<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Facades\Storage;

class ActivityVisualLayout extends Model
{
    use HasFactory;

    public const SCHEMA_VERSION = 1;
    public const MAX_ELEMENTS = 50;
    public const MAX_JSON_BYTES = 65536;

    protected $fillable = [
        'activity_id',
        'schema_version',
        'background_image_path',
        'background_image_original_name',
        'aspect_ratio',
        'image_fit',
        'pending_effect',
        'overlay_opacity',
        'elements_json',
        'settings_json',
    ];

    protected function casts(): array
    {
        return [
            'schema_version' => 'integer',
            'aspect_ratio' => 'float',
            'overlay_opacity' => 'integer',
            'elements_json' => 'array',
            'settings_json' => 'array',
        ];
    }

    public function activity(): BelongsTo
    {
        return $this->belongsTo(Activity::class);
    }

    public function getBackgroundImageUrlAttribute(): ?string
    {
        return $this->background_image_path
            ? Storage::disk('public')->url($this->background_image_path)
            : null;
    }

    protected static function booted(): void
    {
        static::deleting(function (ActivityVisualLayout $layout): void {
            if (! $layout->background_image_path) {
                return;
            }

            $stillReferenced = self::where('background_image_path', $layout->background_image_path)
                ->whereKeyNot($layout->id)
                ->exists();

            if (! $stillReferenced) {
                Storage::disk('public')->delete($layout->background_image_path);
            }
        });
    }
}
