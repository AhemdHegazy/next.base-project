# ADR 010 — Laravel Reverb for realtime, not Pusher

**Status:** accepted
**Date:** 2026-05-13

## Context

We need a websocket layer for: in-app notifications, live-attendance ticker, presence in the support channel (ambassadors + facilitators online), live-session checklist updates. Options:

1. **Pusher.com** — SaaS, easy, paid per connection.
2. **Soketi / Reverb** — self-hosted.

Pricing for Pusher at our cohort scale (~1k concurrent connections) is non-trivial in SAR and the data flows through a third party — extra compliance surface for an education-sector engagement.

## Decision

Self-host **Laravel Reverb** (Pusher protocol-compatible) on its own ECS Fargate task. Reuse Redis for presence storage.

## Consequences

**Positive**
- Data residency stays inside our VPC.
- No per-connection costs.
- Pusher-protocol-compatible, so frontend code uses `laravel-echo` + `pusher-js` unchanged.

**Negative**
- One more service to operate. Health is included in the Grafana dashboards (`docs/07_phase5_*.md §6`).
- Scaling beyond one task requires sticky sessions or a Redis-based fanout — both supported by Reverb but we'll cross that bridge at >5k concurrent.

## Implementation pointers

- `composer require laravel/reverb`.
- `BROADCAST_DRIVER=reverb`.
- ECS task: 0.5 vCPU / 1 GB; horizontally scalable.
- Channels declared in `routes/channels.php` (`private cohort.{id}`, `private session.{id}`, `private user.{id}`, `presence cohort.{id}.support`).
- Auth via Sanctum cookie; the same session that authenticates Inertia authenticates the websocket.
- Frontend init in `resources/js/Lib/echo.ts`.
