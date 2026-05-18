<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class GradeHistory extends Model
{
    protected $table = 'grade_history';
    public $timestamps = false;

    protected $fillable = [
        'grade_id', 'changed_by',
        'old_score', 'new_score',
        'old_notes', 'new_notes',
        'changed_at',
    ];

    protected function casts(): array
    {
        return ['changed_at' => 'datetime'];
    }

    public function grade(): BelongsTo
    {
        return $this->belongsTo(StudentGrade::class, 'grade_id');
    }

    public function changedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'changed_by');
    }
}
