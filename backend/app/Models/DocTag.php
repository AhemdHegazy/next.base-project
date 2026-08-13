<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;

class DocTag extends Model
{
    use HasFactory;

    protected $fillable = [
        'name_ar',
        'slug',
        'color',
        'order',
    ];

    protected function casts(): array
    {
        return [
            'order' => 'integer',
        ];
    }

    public function docs(): BelongsToMany
    {
        return $this->belongsToMany(Doc::class, 'doc_doc_tag', 'doc_tag_id', 'doc_id');
    }
}
