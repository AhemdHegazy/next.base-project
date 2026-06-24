<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /**
     * Adds 'accountant' to the users.role enum.
     *
     * Laravel's Schema builder cannot ALTER an existing ENUM column in
     * place, so we issue a raw `ALTER TABLE ... MODIFY` — the same
     * approach the rest of this codebase uses for enum extensions. The
     * existing index on `role` is preserved (MODIFY only changes the
     * column type / default).
     */
    public function up(): void
    {
        DB::statement(
            "ALTER TABLE users MODIFY role ENUM('user','manager','admin','accountant') NOT NULL DEFAULT 'user'"
        );
    }

    public function down(): void
    {
        // Re-bucket any accountant rows into 'user' first; otherwise the
        // shrink-the-enum statement below would fail with a truncation
        // error against the rows whose value disappears.
        DB::statement("UPDATE users SET role = 'user' WHERE role = 'accountant'");

        DB::statement(
            "ALTER TABLE users MODIFY role ENUM('user','manager','admin') NOT NULL DEFAULT 'user'"
        );
    }
};
