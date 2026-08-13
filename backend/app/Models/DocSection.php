<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * A grouping of documents in the docs centre sidebar.
 *
 * Sections deliberately carry no audience flags of their own — a section is
 * visible when it holds at least one document the reader may see. Storing the
 * audience in two places would let an admin hide a section while its documents
 * stay reachable by URL.
 */
class DocSection extends Model
{
    use HasFactory;

    protected $fillable = [
        'title_ar',
        'slug',
        'icon',
        'order',
        'is_published',
    ];

    protected function casts(): array
    {
        return [
            'order' => 'integer',
            'is_published' => 'boolean',
        ];
    }

    public function docs(): HasMany
    {
        return $this->hasMany(Doc::class, 'section_id');
    }
}
