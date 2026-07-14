<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Facades\Storage;

class SupportingResourceFile extends Model
{
    use HasFactory;

    protected $fillable = ['resource_id', 'file_path', 'caption_ar', 'order'];

    public function resource(): BelongsTo
    {
        return $this->belongsTo(SupportingResource::class, 'resource_id');
    }

    public function getFileUrlAttribute(): ?string
    {
        return $this->file_path
            ? Storage::disk('public')->url($this->file_path)
            : null;
    }
}