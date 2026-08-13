<?php

namespace App\Models;

use App\Domain\Docs\DocAudience;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;

class Doc extends Model
{
    use HasFactory;

    public const SCHEMA_VERSION = 1;

    public const MAX_BLOCKS = 100;

    public const MAX_JSON_BYTES = 262144;

    public const IMAGE_DISK = 'public';

    public const IMAGE_DIR = 'docs/blocks';

    protected $fillable = [
        'section_id',
        'slug',
        'title_ar',
        'summary_ar',
        'blocks_json',
        'schema_version',
        'search_text',
        'order',
        'is_published',
        'visible_to_public',
        'visible_to_students',
        'visible_to_teachers',
        'visible_to_managers',
    ];

    protected function casts(): array
    {
        return [
            'blocks_json' => 'array',
            'schema_version' => 'integer',
            'order' => 'integer',
            'is_published' => 'boolean',
            'visible_to_public' => 'boolean',
            'visible_to_students' => 'boolean',
            'visible_to_teachers' => 'boolean',
            'visible_to_managers' => 'boolean',
        ];
    }

    public function section(): BelongsTo
    {
        return $this->belongsTo(DocSection::class, 'section_id');
    }

    public function tags(): BelongsToMany
    {
        return $this->belongsToMany(DocTag::class, 'doc_doc_tag', 'doc_id', 'doc_tag_id')
            ->orderBy('doc_tags.order');
    }

    /**
     * Restrict to what a given audience may read.
     *
     * `is_published` stays the master switch: an unpublished document is hidden
     * from every audience regardless of its flags. Admins bypass both.
     */
    public function scopeVisibleTo(Builder $query, string $audience): Builder
    {
        if ($audience === DocAudience::ADMIN) {
            return $query;
        }

        $column = DocAudience::column($audience);

        // An unrecognised audience must fall closed, not open.
        if ($column === null) {
            return $query->whereRaw('1 = 0');
        }

        return $query->where('is_published', true)->where($column, true);
    }
}
