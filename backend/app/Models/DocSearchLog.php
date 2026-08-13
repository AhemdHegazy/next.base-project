<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class DocSearchLog extends Model
{
    use HasFactory;

    /** How many recent queries a reader gets back in their history dropdown. */
    public const HISTORY_LIMIT = 8;

    protected $fillable = [
        'user_id',
        'query',
        'results_count',
        'audience',
    ];

    protected function casts(): array
    {
        return [
            'results_count' => 'integer',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
