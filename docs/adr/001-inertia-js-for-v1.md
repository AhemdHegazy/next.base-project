# ADR 001 — Use Inertia.js for v1 (REST scaffolded alongside)

**Status:** accepted
**Date:** 2026-05-13
**Decision-makers:** Engineering lead, Product lead
**Supersedes:** —
**Superseded by:** —

## Context

We need to ship a bilingual, RTL-first, role-rich web app in ≈ 4 months with one full-stack team (Laravel + React). We must also keep a path open for (a) native mobile, and (b) third-party partner embeddings (e.g. an education department's portal that embeds the Skill Knowledge Passport).

Two delivery models considered:

1. **Inertia.js** — server-rendered routing, React views, no API layer to design.
2. **Separated SPA + REST API** — Laravel exposes JSON via `/api/v1`, React app consumes it via Axios/Fetch + Sanctum bearer tokens.

## Decision

Use **Inertia.js** as the primary delivery for v1. Scaffold a **parallel REST API** under `/api/v1` that mirrors the same Actions (Sanctum tokens). Treat REST as a peer surface, not an afterthought — every controller's Action is shared between Inertia controller and API controller via a single `app/Domain/<Area>/Actions/<Verb>` class.

## Consequences

**Positive**
- Single auth model (Sanctum SPA + cookies), no JWT refresh dance for the web app.
- Tight feedback loop: server validation → React form via Inertia `errors` automatically.
- No API contract design for v1 — controllers return Inertia responses *or* `Resource::collection(...)` from the same Action call.
- CSRF handled transparently.

**Negative**
- SSR not free; if SEO of public passport pages becomes a priority we add Inertia SSR (a one-line opt-in).
- Native mobile app cannot use Inertia — but it can use the parallel REST surface, which is already typed by the same Resources.
- The team must enforce the "controllers are thin" rule so Action reuse holds.

## Flip criteria (when we revisit)

- A native mobile shell is funded and starts consuming the same routes used by web → at that point the web app should also drop Inertia and consume REST so we have one client model.
- A partner needs to embed widgets that authenticate independently of the cookie session.

## Implementation pointers

- `composer require inertiajs/inertia-laravel`
- `npm install @inertiajs/react`
- Root view at `resources/views/app.blade.php` carries the `@inertia` directive.
- All Inertia controllers extend `app/Http/Controllers/InertiaController.php` which adds shared props (`auth.user`, `flash`, `locale`, `direction`, `feature_flags`).
