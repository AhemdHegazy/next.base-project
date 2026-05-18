# ADR 006 — Single-database tenancy keyed on `education_department_id`

**Status:** accepted
**Date:** 2026-05-13

## Context

The platform serves multiple education departments concurrently. Two tenancy models considered:

1. **Database-per-department.** Total isolation, simple per-tenant backup/restore.
2. **Single DB, scoped by `education_department_id`.** Lower ops burden, simpler reporting, slightly more code discipline required.

## Decision

**Single shared database** with every relevant row carrying `education_department_id` (directly or transitively). Reporting and cross-department analytics use this scope key.

## Consequences

**Positive**
- One Eloquent codebase. No tenancy switching middleware. No migration multiplier.
- Cross-department roll-ups (a SuperAdmin's KPI) are a single SQL query, not a fan-out.
- Backup / restore is one operation.

**Negative**
- A bug in a query that forgets the scope filter could leak data. Mitigation: every Model has a `BelongsToDepartment` trait + global scope, *and* every Policy enforces the same; defence in depth.
- "Right to be forgotten" is row-level redaction, not a database drop. Already in our compliance plan (`docs/07_phase5_*.md §7`).

## Implementation pointers

- Trait: `app/Domain/Concerns/BelongsToDepartment.php` adds a global scope reading the current user's department(s).
- `super_admin` and `program_owner` short-circuit the global scope (`Gate::before` path).
- Tests: every Policy has a "wrong-department" negative test.
- A SQL audit migration adds `CHECK (education_department_id IS NOT NULL)` everywhere it must be present.
