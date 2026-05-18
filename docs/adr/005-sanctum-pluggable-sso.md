# ADR 005 — Sanctum + pluggable SSO

**Status:** accepted
**Date:** 2026-05-13

## Context

The platform serves seven roles spanning Warif staff, education-department coordinators, school principals, facilitators, alumni ambassadors, and students. Education-sector partners in KSA often require SSO via Microsoft tenants or, increasingly, **Nafath** (the national identity service). We also need rapid email/phone signup for students whose school identity systems are not yet wired up.

## Decision

Use **Laravel Sanctum** for the primary auth flow:

- SPA cookie sessions for the web app.
- Personal access tokens for partner integrations (REST API).

A **pluggable SSO adapter** sits alongside: every provider implements `app/Domain/Identity/Contracts/SocialProvider.php`. We ship stub implementations for Microsoft, Google, and Nafath returning `not_implemented` and switch them on per-department via feature flags (ADR 010).

## Consequences

**Positive**
- Day-1 onboarding works without any SSO contract.
- Adding Nafath is a single class implementation + a Department-level toggle.
- Same `User` table; SSO populates rather than mirrors.

**Negative**
- Account linking complexity (a student who signed up by phone, later linked to Microsoft) — handled by a `provider_identities` table.

## Implementation pointers

- `composer require laravel/sanctum`.
- `config/sso.php` lists providers with adapter classes.
- `SocialProvider` interface + `SocialIdentity` value object.
- OTP login uses Laravel's notification system — the same notifications.send pipeline (ADR 003 queue).
- Force password rotation every 180 days for staff roles (`super_admin`, `program_owner`, `coordinator`, `principal`).
