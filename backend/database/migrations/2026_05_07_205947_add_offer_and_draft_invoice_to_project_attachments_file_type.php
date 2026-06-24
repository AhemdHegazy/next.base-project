<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /**
     * Extends `project_attachments.file_type` with two new buckets the
     * accounting flow needs — `Offer` (pre-contract proposal sent to the
     * client) and `DraftInvoice` (an invoice that hasn't been issued
     * yet).
     *
     * MySQL ENUM columns can't be altered through Laravel's Schema
     * builder, so we issue raw ALTER TABLE MODIFY — same pattern used
     * for the users.role enum extension.
     */
    public function up(): void
    {
        DB::statement(
            "ALTER TABLE project_attachments MODIFY file_type ENUM("
            . "'Contract','Drawing','Invoice','Receipt','Permit','Report','Other','Offer','DraftInvoice'"
            . ") NOT NULL"
        );
    }

    public function down(): void
    {
        // Re-bucket any rows that use the new values into 'Other' before
        // shrinking the enum, otherwise the MODIFY would fail with a
        // truncation error.
        DB::statement("UPDATE project_attachments SET file_type = 'Other' WHERE file_type IN ('Offer','DraftInvoice')");

        DB::statement(
            "ALTER TABLE project_attachments MODIFY file_type ENUM("
            . "'Contract','Drawing','Invoice','Receipt','Permit','Report','Other'"
            . ") NOT NULL"
        );
    }
};
