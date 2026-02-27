<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->string('phone')->nullable()->after('email');
            $table->timestamp('phone_verified_at')->nullable()->after('phone');
            $table->string('avatar_url')->nullable()->after('phone_verified_at');
            $table->json('interests')->nullable()->after('avatar_url'); // Array of interest categories
            $table->string('area')->nullable()->after('interests'); // User's area/location
            $table->boolean('is_student')->default(false)->after('area');
            $table->softDeletes()->after('updated_at');
        });

        // Add indexes for filtering
        Schema::table('users', function (Blueprint $table) {
            $table->index('phone');
            $table->index('area');
            $table->index('is_student');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dropIndex(['phone']);
            $table->dropIndex(['area']);
            $table->dropIndex(['is_student']);
            $table->dropColumn(['phone', 'phone_verified_at', 'avatar_url', 'interests', 'area', 'is_student', 'deleted_at']);
        });
    }
};
