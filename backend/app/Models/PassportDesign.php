<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Facades\Storage;

class PassportDesign extends Model
{
    use HasFactory;

    protected $fillable = [
        'journey_id', 'category_id',
        'cover_color', 'cover_image_path', 'inner_image_path', 'badge_image_path',
        'field_positions',
    ];

    protected function casts(): array
    {
        return [
            'field_positions' => 'array',
        ];
    }

    public function journey(): BelongsTo
    {
        return $this->belongsTo(Journey::class);
    }

    public function category(): BelongsTo
    {
        return $this->belongsTo(Category::class);
    }

    public function getCoverImageUrlAttribute(): ?string
    {
        return $this->cover_image_path
            ? Storage::disk('public')->url($this->cover_image_path)
            : null;
    }

    public function getInnerImageUrlAttribute(): ?string
    {
        return $this->inner_image_path
            ? Storage::disk('public')->url($this->inner_image_path)
            : null;
    }

    public function getBadgeImageUrlAttribute(): ?string
    {
        return $this->badge_image_path
            ? Storage::disk('public')->url($this->badge_image_path)
            : null;
    }
}