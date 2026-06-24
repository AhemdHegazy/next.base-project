<?php

use App\Enums\ProjectAttachmentType;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('project_attachments', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('project_id')->constrained('projects')->cascadeOnDelete();
            $table->string('file_path', 500);
            $table->string('file_name', 255);
            $table->enum('file_type', collect(ProjectAttachmentType::cases())->pluck('value')->all());
            $table->string('mime_type', 127);
            $table->unsignedBigInteger('file_size_bytes');
            $table->foreignUuid('uploaded_by_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->softDeletes();

            $table->index(['project_id', 'file_type']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('project_attachments');
    }
};
