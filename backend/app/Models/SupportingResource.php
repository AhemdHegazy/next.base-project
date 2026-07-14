<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Facades\Storage;

class SupportingResource extends Model
{
    use HasFactory;

    protected $fillable = [
        'title_ar', 'title_en', 'type', 'description_ar',
        'url', 'file_path', 'body_markdown',
        'order', 'is_published',
    ];

    protected function casts(): array
    {
        return [
            'is_published' => 'boolean',
            'order'        => 'integer',
        ];
    }

    public function files(): HasMany
    {
        return $this->hasMany(SupportingResourceFile::class, 'resource_id')->orderBy('order');
    }

    public function getFileUrlAttribute(): ?string
    {
        return $this->file_path
            ? Storage::disk('public')->url($this->file_path)
            : null;
    }

    public function getYoutubeEmbedIdAttribute(): ?string
    {
        if (!$this->url) return null;
        // youtube.com/watch?v=ID
        if (preg_match('#youtube\.com/watch\?v=([\w-]+)#i', $this->url, $m)) return $m[1];
        // youtu.be/ID
        if (preg_match('#youtu\.be/([\w-]+)#i', $this->url, $m)) return $m[1];
        // youtube.com/embed/ID
        if (preg_match('#youtube\.com/embed/([\w-]+)#i', $this->url, $m)) return $m[1];
        return null;
    }

    public function getIsPodcastExternalAttribute(): bool
    {
        return $this->type === 'podcast' && $this->url && !$this->file_path;
    }

    public function toClientArray(): array
    {
        return [
            'id'                  => $this->id,
            'title_ar'            => $this->title_ar,
            'title_en'            => $this->title_en,
            'type'                => $this->type,
            'description_ar'      => $this->description_ar,
            'url'                 => $this->url,
            'file_url'            => $this->file_url,
            'body_markdown'       => $this->body_markdown,
            'youtube_embed_id'    => $this->youtube_embed_id,
            'is_podcast_external' => $this->is_podcast_external,
            'order'               => $this->order,
            'is_published'        => $this->is_published,
            'files'               => $this->relationLoaded('files')
                ? $this->files->map(fn ($f) => [
                    'id'         => $f->id,
                    'file_url'   => $f->file_url,
                    'caption_ar' => $f->caption_ar,
                    'order'      => $f->order,
                ])->all()
                : [],
        ];
    }
}