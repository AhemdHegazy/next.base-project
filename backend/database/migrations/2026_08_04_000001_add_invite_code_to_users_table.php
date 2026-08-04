<?php

use App\Models\User;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            // 10-char codes; sized to 12 for headroom without a second migration.
            $table->string('invite_code', 12)->nullable()->unique()->after('role');
        });

        // Backfill so no existing teacher lands on a dashboard with a dead link card.
        DB::table('users')
            ->where('role', 'teacher')
            ->whereNull('invite_code')
            ->orderBy('id')
            ->pluck('id')
            ->each(function ($id) {
                DB::table('users')
                    ->where('id', $id)
                    ->update(['invite_code' => User::generateInviteCode()]);
            });
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dropUnique(['invite_code']);
            $table->dropColumn('invite_code');
        });
    }
};
