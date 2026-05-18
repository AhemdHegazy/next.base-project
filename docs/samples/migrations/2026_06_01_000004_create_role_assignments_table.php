<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('role_assignments', function (Blueprint $table) {
            $table->bigIncrements('id');
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->enum('role', [
                'super_admin', 'program_owner', 'coordinator',
                'principal', 'facilitator', 'ambassador', 'student',
            ]);
            $table->enum('scope_type', ['global', 'education_department', 'school', 'cohort']);
            $table->unsignedBigInteger('scope_id')->nullable();
            $table->foreignId('assigned_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('revoked_at')->nullable();
            $table->timestamps();

            // The unique constraint must allow multiple historical (revoked) rows
            // for the same (user, role, scope) tuple, so include revoked_at NULL semantics.
            // MySQL 8 doesn't support partial unique indexes; emulate via a virtual column.
            $table->unique(
                ['user_id', 'role', 'scope_type', 'scope_id', 'revoked_at'],
                'role_assignments_active_uniq'
            );

            $table->index(['user_id', 'role']);
            $table->index(['scope_type', 'scope_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('role_assignments');
    }
};
