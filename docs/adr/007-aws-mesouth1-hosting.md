# ADR 007 — AWS me-south-1 (Bahrain) hosting, KSA migration path

**Status:** accepted
**Date:** 2026-05-13

## Context

KSA education-sector engagements increasingly require data residency in the Kingdom. As of writing, AWS has a Riyadh region in build-out; the closest mature region is **me-south-1** (Bahrain). STC Cloud, Mobily Cloud, and Oracle Jeddah are local alternatives with KSA-resident data.

We need to ship in 2026 while keeping a path to KSA-resident data when required.

## Decision

Host on **AWS me-south-1** for v1. Architect to be portable so the entire workload can move to a KSA region (or to STC Cloud) without source changes. The portable surface is: ECS Fargate, RDS MySQL, ElastiCache Redis, S3-compatible storage, SES, SSM.

## Consequences

**Positive**
- Mature managed services from day 1 (Multi-AZ RDS, ElastiCache replication, Horizon and Reverb running on Fargate).
- Cost is predictable.

**Negative**
- If a department contract requires strictly-in-KSA data, we run a parallel deployment in STC Cloud or wait for AWS Riyadh. The portability constraints in implementation prevent rewrites.

## Implementation pointers

- Terraform stack split into `core/` (account, network), `data/` (RDS, ElastiCache, S3), `compute/` (ECS, Reverb, Horizon), `edge/` (Cloudflare, ALB).
- All object storage access goes through `app/Domain/Storage/ObjectStore.php`. S3-compatible drivers (STC, Wasabi) plug in via env vars.
- Email transport abstracted by Laravel's `MAIL_MAILER` — `ses` in v1, swappable.
- Region choices are env-driven: `AWS_REGION=me-south-1` in v1.
