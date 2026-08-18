<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Facades\Storage;

class SupportingResource extends Model
{
    use HasFactory;

    protected $attributes = [
        'visible_to_students' => true,
        'visible_to_teachers' => false,
    ];

    protected $fillable = [
        'title_ar', 'title_en', 'type', 'category_id', 'description_ar',
        'url', 'file_path', 'body_markdown',
        'order', 'is_published',
        'visible_to_students', 'visible_to_teachers',
    ];

    protected function casts(): array
    {
        return [
            'is_published'         => 'boolean',
            'visible_to_students'  => 'boolean',
            'visible_to_teachers'  => 'boolean',
            'order'                => 'integer',
        ];
    }

    /** Published and opted in for the given role (`student` | `teacher`). */
    public function isVisibleTo(string $role): bool
    {
        if (! $this->is_published) {
            return false;
        }

        return match ($role) {
            'student' => (bool) $this->visible_to_students,
            'teacher' => (bool) $this->visible_to_teachers,
            default   => false,
        };
    }

    public function files(): HasMany
    {
        return $this->hasMany(SupportingResourceFile::class, 'resource_id')->orderBy('order');
    }

    /** The skill domain (مجال) this item is filed under, or null for "عام". */
    public function category(): BelongsTo
    {
        return $this->belongsTo(Category::class);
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

    /** Audio file extensions we can hand straight to an <audio> element. */
    private const AUDIO_EXTENSIONS = ['mp3', 'm4a', 'aac', 'wav', 'ogg', 'oga', 'webm'];

    /**
     * How the student page should render this podcast.
     *
     * A podcast stores exactly one source — an uploaded file or an external URL — so the
     * file case wins outright. An external URL is only worth embedding when the host
     * actually allows framing; everything else falls back to a plain link, because the
     * previous behaviour (iframe any URL) renders blank for a bare .mp3 and for any host
     * sending X-Frame-Options: DENY.
     *
     * @return 'file'|'audio_url'|'embed'|'link'|null
     */
    public function getPodcastKindAttribute(): ?string
    {
        if ($this->type !== 'podcast') return null;
        if ($this->file_path) return 'file';
        if (!$this->url) return null;

        $ext = strtolower(pathinfo(parse_url($this->url, PHP_URL_PATH) ?? '', PATHINFO_EXTENSION));
        if (in_array($ext, self::AUDIO_EXTENSIONS, true)) return 'audio_url';

        return $this->podcast_embed_url ? 'embed' : 'link';
    }

    /** The framable player URL for an external podcast, or null when the host has none. */
    public function getPodcastEmbedUrlAttribute(): ?string
    {
        if ($this->type !== 'podcast' || $this->file_path || !$this->url) return null;

        $host = strtolower(parse_url($this->url, PHP_URL_HOST) ?? '');
        $host = preg_replace('/^www\./', '', $host);

        if ($this->youtube_embed_id) {
            return "https://www.youtube.com/embed/{$this->youtube_embed_id}";
        }

        if ($host === 'open.spotify.com') {
            // open.spotify.com/episode/ID  →  open.spotify.com/embed/episode/ID
            if (preg_match('#/(episode|show|track)/([A-Za-z0-9]+)#', $this->url, $m)) {
                return "https://open.spotify.com/embed/{$m[1]}/{$m[2]}";
            }
            return null;
        }

        if ($host === 'soundcloud.com' || $host === 'on.soundcloud.com') {
            return 'https://w.soundcloud.com/player/?url='.urlencode($this->url);
        }

        if ($host === 'podcasts.apple.com') {
            return preg_replace('#^https?://(www\.)?podcasts\.apple\.com#', 'https://embed.podcasts.apple.com', $this->url);
        }

        return null;
    }

    public function toClientArray(): array
    {
        return [
            'id'                  => $this->id,
            'title_ar'            => $this->title_ar,
            'title_en'            => $this->title_en,
            'type'                => $this->type,
            'category_id'         => $this->category_id,
            'category'            => $this->relationLoaded('category') && $this->category
                ? [
                    'id'      => $this->category->id,
                    'name_ar' => $this->category->name_ar,
                    'name_en' => $this->category->name_en,
                    'color'   => $this->category->color,
                ]
                : null,
            'description_ar'      => $this->description_ar,
            'url'                 => $this->url,
            'file_url'            => $this->file_url,
            'body_markdown'       => $this->body_markdown,
            'youtube_embed_id'    => $this->youtube_embed_id,
            'is_podcast_external' => $this->is_podcast_external,
            'podcast_kind'        => $this->podcast_kind,
            'podcast_embed_url'   => $this->podcast_embed_url,
            'order'               => $this->order,
            'is_published'        => $this->is_published,
            'visible_to_students' => (bool) $this->visible_to_students,
            'visible_to_teachers' => (bool) $this->visible_to_teachers,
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