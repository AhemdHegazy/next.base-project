<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('invoice_brandings', function (Blueprint $table) {
            $table->string('footer_logo_path', 500)->nullable()->after('logo_path');
        });
    }

    public function down(): void
    {
        Schema::table('invoice_brandings', function (Blueprint $table) {
            $table->dropColumn('footer_logo_path');
        });
    }
};
