<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class GroupPost extends Model
{
    use HasFactory;

    protected $fillable = [
        'step_id', 'category_id', 'author_id', 'content_json', 'is_pinned', 'is_nominated',
    ];

    protected function casts(): array
    {
        return [
            'content_json' => 'array',
            'is_pinned'    => 'boolean',
            'is_nominated' => 'boolean',
        ];
    }

    public function step(): BelongsTo
    {
        return $this->belongsTo(Activity::class, 'step_id');
    }

    public function category(): BelongsTo
    {
        return $this->belongsTo(Category::class);
    }

    public function author(): BelongsTo
    {
        return $this->belongsTo(User::class, 'author_id');
    }

    public function reactions(): HasMany
    {
        return $this->hasMany(GroupReaction::class, 'post_id');
    }

    public function comments(): HasMany
    {
        return $this->hasMany(GroupComment::class, 'post_id')->whereNull('parent_id')->orderBy('created_at');
    }
}
