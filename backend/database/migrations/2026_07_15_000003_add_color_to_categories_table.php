<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Domains own their colour, like `levels` and `skills` already do.
 *
 * The passport UI keyed colours off literal category ids 1-4
 * (src/types/passport.ts PASSPORT_DEFAULT_COLORS). Now that domains get their
 * own CRUD, a fifth one is an obvious next step — and would render colourless.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('categories', function (Blueprint $table) {
            $table->string('color', 9)->nullable()->after('description_en');
        });
    }

    public function down(): void
    {
        Schema::table('categories', function (Blueprint $table) {
            $table->dropColumn('color');
        });
    }
};
