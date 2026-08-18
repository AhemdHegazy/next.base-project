<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Enrichment material (المادة الإثرائية) can now be filed under a skill domain.
 *
 * The link is genuinely optional: an item with no domain is "عام" and shows up
 * in its own folder tab on the student and teacher pages. So unlike
 * skills.category_id — nullable in the schema but `required` in the form
 * request — this one stays nullable all the way through validation.
 *
 * nullOnDelete, not cascade: retiring a skill domain must never delete the
 * admin's enrichment material. Orphans simply fall back into "عام".
 *
 * No backfill — every existing row correctly lands in "عام" as NULL.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasColumn('supporting_resources', 'category_id')) {
            return;
        }

        Schema::table('supporting_resources', function (Blueprint $table) {
            $table->foreignId('category_id')->nullable()->after('type')
                ->constrained('categories')->nullOnDelete();
            $table->index(['category_id', 'order']);
        });
    }

    public function down(): void
    {
        if (! Schema::hasColumn('supporting_resources', 'category_id')) {
            return;
        }

        Schema::table('supporting_resources', function (Blueprint $table) {
            $table->dropForeign(['category_id']);
            $table->dropIndex(['category_id', 'order']);
            $table->dropColumn('category_id');
        });
    }
};
