<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Laravel\Sanctum\HasApiTokens;
use Spatie\Activitylog\Support\LogOptions;
use Spatie\Activitylog\Models\Concerns\LogsActivity;
use Spatie\Permission\Traits\HasRoles;

class User extends Authenticatable
{
    use HasApiTokens, HasFactory, Notifiable, HasRoles, LogsActivity;

    public function getActivitylogOptions(): LogOptions
    {
        return LogOptions::defaults()
            ->logOnly(['name', 'email', 'role', 'is_active', 'area_id', 'department_id', 'school_id'])
            ->logOnlyDirty()
            ->dontLogEmptyChanges();
    }

    protected $fillable = [
        'name', 'email', 'password', 'role', 'invite_code',
        'phone', 'address',
        'area_id', 'district_id', 'department_id', 'school_id',
        'is_active', 'sound_muted',
    ];

    /**
     * Maximum students one teacher may hold.
     *
     * Teachers who already exceed this keep their students — the cap blocks new
     * assignments only, it never unassigns anyone.
     */
    public const MAX_STUDENTS = 50;

    /** Alphabet with 0/O/1/l/I removed so a code retyped off a screenshot can't hit another teacher. */
    private const INVITE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';

    private const INVITE_LENGTH = 10;

    public static function generateInviteCode(): string
    {
        do {
            $code = '';
            $max  = strlen(self::INVITE_ALPHABET) - 1;

            for ($i = 0; $i < self::INVITE_LENGTH; $i++) {
                $code .= self::INVITE_ALPHABET[random_int(0, $max)];
            }
        } while (static::where('invite_code', $code)->exists());

        return $code;
    }

    /**
     * A teacher can be born from four places — public registration, admin create, the
     * CSV importer, and seeders — plus an admin editing an existing user's role. A model
     * hook is the only spot that covers all of them.
     */
    protected static function booted(): void
    {
        static::saving(function (self $user) {
            if ($user->role === 'teacher' && empty($user->invite_code)) {
                $user->invite_code = static::generateInviteCode();
            }
        });
    }

    protected $hidden = ['password', 'remember_token'];

    protected function casts(): array
    {
        return [
            'password' => 'hashed',
            'is_active' => 'boolean',
            'sound_muted' => 'boolean',
            'onboarding_tour_seen_at' => 'datetime',
        ];
    }

    public function area(): BelongsTo
    {
        return $this->belongsTo(Area::class);
    }

    public function department(): BelongsTo
    {
        return $this->belongsTo(Department::class);
    }

    public function school(): BelongsTo
    {
        return $this->belongsTo(School::class);
    }

    public function students(): BelongsToMany
    {
        return $this->belongsToMany(User::class, 'teacher_student', 'teacher_id', 'student_id')
            ->withPivot('assigned_at');
    }

    public function teacher(): BelongsTo
    {
        return $this->belongsTo(User::class, 'teacher_id');
    }

    public function teacherAssignment()
    {
        return $this->hasOne(TeacherStudent::class, 'student_id');
    }

    /**
     * The student's issued passport, if any. `passport_records.student_id` carries a
     * UNIQUE constraint, so a plain hasOne is exact — no `latestOfMany()` subquery needed.
     */
    public function passportRecord(): HasOne
    {
        return $this->hasOne(PassportRecord::class, 'student_id');
    }

    public function grades(): HasMany
    {
        return $this->hasMany(StudentGrade::class, 'student_id');
    }

    public function gradedGrades(): HasMany
    {
        return $this->hasMany(StudentGrade::class, 'teacher_id');
    }

    public function assignedStudents(): BelongsToMany
    {
        return $this->belongsToMany(User::class, 'teacher_student', 'teacher_id', 'student_id')
            ->withPivot('assigned_at', 'assigned_by');
    }

    public function isAtCapacity(): bool
    {
        return $this->assignedStudents()->count() >= self::MAX_STUDENTS;
    }

    public function hasEnumRole(array $roles): bool
    {
        return in_array($this->role, $roles);
    }

    public function isAdmin(): bool { return $this->role === 'admin'; }
    public function isManager(): bool { return $this->role === 'manager'; }
    public function isTeacher(): bool { return $this->role === 'teacher'; }
    public function isStudent(): bool { return $this->role === 'student'; }
}
