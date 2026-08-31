<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table): void {
            $table->boolean('is_primary')->default(false)->after('role');
        });

        // At most one primary admin. Non-primary rows store NULL in the
        // generated slot, and unique indexes ignore NULL in MySQL.
        Schema::table('users', function (Blueprint $table): void {
            $table->unsignedTinyInteger('primary_slot')
                ->nullable()
                ->virtualAs('CASE WHEN `is_primary` = 1 THEN 1 ELSE NULL END')
                ->after('is_primary');
            $table->unique('primary_slot', 'users_one_primary');
        });

        Schema::create('access_grants', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->uuid('user_id');
            $table->string('permission', 64);
            $table->timestamps();

            $table->unique(['user_id', 'permission']);
            $table->index('permission');
            $table->foreign('user_id')
                ->references('id')
                ->on('users')
                ->cascadeOnDelete();
        });

        $oldestAdminId = DB::table('users')
            ->where('role', 'admin')
            ->whereNull('deleted_at')
            ->orderBy('created_at')
            ->orderBy('id')
            ->value('id');

        if ($oldestAdminId) {
            DB::table('users')->where('id', $oldestAdminId)->update(['is_primary' => true]);
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('access_grants');

        Schema::table('users', function (Blueprint $table): void {
            $table->dropUnique('users_one_primary');
            $table->dropColumn(['primary_slot', 'is_primary']);
        });
    }
};
