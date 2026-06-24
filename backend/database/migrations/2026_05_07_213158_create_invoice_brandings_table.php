<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Singleton settings row for invoice branding — signature block,
 * footer text, and an optional logo image. Only one row ever exists;
 * service code uses `firstOrCreate` semantics.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('invoice_brandings', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->text('signature_html')->nullable();
            $table->text('footer_html')->nullable();
            $table->string('logo_path', 500)->nullable();
            $table->foreignUuid('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('invoice_brandings');
    }
};
