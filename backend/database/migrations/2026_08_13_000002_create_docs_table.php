<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('docs', function (Blueprint $table) {
            $table->id();
            // nullOnDelete, not cascade: deleting a section must never silently take
            // the admin's written documents with it. Orphans surface as "بدون قسم".
            $table->foreignId('section_id')->nullable()->constrained('doc_sections')->nullOnDelete();
            $table->string('slug', 160)->nullable()->unique();
            $table->string('title_ar')->nullable();
            $table->text('summary_ar')->nullable();
            $table->json('blocks_json')->nullable();
            $table->unsignedTinyInteger('schema_version')->nullable()->default(1);
            // Denormalised plain text (title + summary + markdown stripped of syntax
            // + captions/alts). Search matches this instead of walking the JSON.
            $table->text('search_text')->nullable();
            $table->integer('order')->nullable()->default(0);

            $table->boolean('is_published')->nullable()->default(true);
            $table->boolean('visible_to_public')->nullable()->default(false);
            $table->boolean('visible_to_students')->nullable()->default(true);
            $table->boolean('visible_to_teachers')->nullable()->default(false);
            $table->boolean('visible_to_managers')->nullable()->default(false);

            $table->timestamps();

            $table->index(['section_id', 'order']);
            $table->index(['is_published', 'visible_to_public']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('docs');
    }
};
