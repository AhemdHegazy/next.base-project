# ADR 004 — Zoom primary, Google Meet fallback for live sessions

**Status:** accepted
**Date:** 2026-05-13

## Context

Roughly half of the Skill Influencer Journey is live: intro meetings, ambassadors councils, reflection spaces, four qualification workshops, application communities. The platform owns the schedule, the roster, the attendance, and the post-session artefacts — but not the streaming. We need a vendor that:

- Is widely deployed in KSA education environments.
- Has a stable API for create / update / delete meetings and a webhook for participant events.
- Supports >100-attendee rooms (workshops can hit 80+).
- Plays nicely with mobile.

## Decision

**Zoom** is the primary provider. A **Google Meet** provider is implemented as a fallback for sessions where Zoom is unavailable. Both implement the `LiveSessionProvider` interface declared in `app/Domain/LiveSessions/Contracts/LiveSessionProvider.php`. The container binds the active provider from `config/live_sessions.php` so swapping is one-line.

## Consequences

**Positive**
- Vendor risk isolated behind the interface; a swap to Teams in v2 is purely a class addition.
- Webhooks unify into one `WebhookOutcome` value object regardless of provider.
- Attendance via webhook for Zoom (accurate); manual override always available.

**Negative**
- Maintaining two adapters costs us. Mitigation: only the read path (recording fetch, attendance events) is implemented for Meet at v1; create/update is delegated to the host pasting in a meeting URL when Zoom is unavailable. That keeps the surface area small.

## Implementation pointers

- Zoom: Server-to-Server OAuth app, credentials in SSM, token cached in Redis for 50 min (the token TTL is 60 min).
- Webhook signing key rotated quarterly.
- `SyncZoomMeetingJob` is idempotent and uses `provider_meeting_id` as the dedup key.
- Add a config flag `LIVE_SESSION_PROVIDER=zoom|meet` so test envs can force the fallback path.
