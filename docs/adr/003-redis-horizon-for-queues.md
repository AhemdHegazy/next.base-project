# ADR 003 — Redis + Laravel Horizon for queues

**Status:** accepted
**Date:** 2026-05-13

## Context

A lot of work belongs off the request path: session reminder fan-out (every 5 min), assessment scoring, passport PDF/QR rendering, podcast transcoding, Excel/PDF report generation, email & SMS dispatch, audit archive jobs, cohort-readiness recalculation. We need a durable, observable, prioritisable queue with built-in retries and dashboards.

Options considered: database queue (Laravel default), Beanstalkd, AWS SQS, Redis + Horizon, RabbitMQ.

## Decision

Use **Redis 7** as the queue driver with **Laravel Horizon** for supervision, queues per workload class, and a single source of truth for failures.

## Queues (named)

- `live-sessions` — Zoom syncs, webhook fan-outs.
- `assessments` — scoring + unlock events.
- `passports` — PDF + QR + Open Badge rendering.
- `reports` — Excel + Final-Cohort PDF.
- `media` — podcast transcoding (long-running).
- `notifications` — mail + in-app + SMS dispatch.
- `cohorts` — readiness recalculation.
- `housekeeping` — exports purge, audit archive.

## Consequences

**Positive**
- Horizon dashboard at `/horizon` gives ops a single screen.
- Per-queue worker tuning (e.g. 2 workers on `media`, 6 on `notifications`).
- Reuses the Redis we already operate for cache + Reverb presence.

**Negative**
- Tied to Redis availability. We mitigate with ElastiCache Multi-AZ in production (ADR 007).
- Memory pressure if a podcast transcoding job buffers wrong. We cap memory per worker.

## Implementation pointers

- `QUEUE_CONNECTION=redis`, `REDIS_CLIENT=phpredis`.
- `config/horizon.php` defines a `supervisor-1` with the queue list above.
- Failed jobs visible in Horizon → "Failed" tab; Slack notification on `>10 failed in 1 min`.
- All jobs implement `ShouldBeUnique` where the operation is idempotent (e.g. `RebuildCohortReadinessJob`).
