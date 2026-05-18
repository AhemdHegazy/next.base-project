# ADR 002 — MySQL 8 with `utf8mb4_unicode_520_ci`

**Status:** accepted
**Date:** 2026-05-13

## Context

The platform is Arabic-first. Names, content, reflections, podcast metadata, and assessment items are predominantly Arabic with mixed English / digits / punctuation. The CSV that arrived as part of the discovery materials had its Arabic destroyed because the upstream tool used a non-Unicode codepage. The platform must never replicate that mistake.

Storage engine candidates: PostgreSQL 16, MySQL 8, MariaDB 11. Hosting candidates locked to KSA region in ADR 007.

## Decision

Use **MySQL 8.0** with default charset `utf8mb4` and default collation `utf8mb4_unicode_520_ci` everywhere. Schema-level collation set on every Arabic text column.

## Why this collation, not utf8mb4_0900_ai_ci

- `utf8mb4_0900_ai_ci` is the MySQL 8 default and is broadly fine for Arabic, *but* it normalises some Arabic characters (e.g. Alef forms, Yeh / Alef-Maksura) more aggressively than `_520_ci`. For a search bar over student / podcast titles, the `_520_ci` collation matches the way users typically type — partial normalisation, predictable sort.
- `_520_ci` is well-supported and stable across MySQL 8.0.x versions.

## Consequences

**Positive**
- No more `?`-replaced Arabic — the same kind of failure that bit the inbound CSV is structurally prevented.
- Sorting and case-insensitive comparisons match Arabic reading order intuitions.

**Negative**
- We sometimes need a `BINARY` comparison for exact identity (e.g. matching national-id strings). This is the project convention: `WHERE national_id = BINARY ?`.

## Implementation pointers

- `config/database.php`:
  ```php
  'mysql' => [
      ...
      'charset' => 'utf8mb4',
      'collation' => 'utf8mb4_unicode_520_ci',
  ],
  ```
- Database creation:
  ```sql
  CREATE DATABASE fsc
    CHARACTER SET utf8mb4
    COLLATE utf8mb4_unicode_520_ci;
  ```
- Migration boilerplate: `$table->charset = 'utf8mb4'; $table->collation = 'utf8mb4_unicode_520_ci';` for every Arabic-bearing table.
- CSV imports: enforce UTF-8 BOM detection at upload; reject if name columns contain runs of `?` (we burned a day on this).
