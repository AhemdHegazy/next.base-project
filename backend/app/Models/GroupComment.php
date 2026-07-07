<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class GroupComment extends Model
{
    use HasFactory;

    protected $fillable = ['post_id', 'parent_id', 'author_id', 'body'];

    public function post(): BelongsTo
    {
        return $this->belongsTo(GroupPost::class, 'post_id');
    }

    public function parent(): BelongsTo
    {
        return $this->belongsTo(GroupComment::class, 'parent_id');
    }

    public function replies(): HasMany
    {
        return $this->hasMany(GroupComment::class, 'parent_id')->orderBy('created_at');
    }

    public function author(): BelongsTo
    {
        return $this->belongsTo(User::class, 'author_id');
    }
}
