<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * A single 1:1 teacher ⇄ student chat thread.
 *
 * Membership is always mirrored by a `teacher_student` assignment — ChatService
 * is the only place allowed to create one, and it verifies that first.
 */
class Conversation extends Model
{
    protected $table = 'chat_conversations';

    protected $fillable = ['teacher_id', 'student_id', 'last_message_at'];

    protected function casts(): array
    {
        return ['last_message_at' => 'datetime'];
    }

    public function teacher(): BelongsTo
    {
        return $this->belongsTo(User::class, 'teacher_id');
    }

    public function student(): BelongsTo
    {
        return $this->belongsTo(User::class, 'student_id');
    }

    public function messages(): HasMany
    {
        return $this->hasMany(Message::class);
    }

    /** The other participant, from a given viewer's side. */
    public function counterpartFor(int $viewerId): ?User
    {
        /** @var User|null $counterpart */
        $counterpart = $viewerId === $this->teacher_id ? $this->student : $this->teacher;

        return $counterpart;
    }
}
