# ADR 008 — Passport credentialing: signed URL + QR v1; Open Badges v3 v2

**Status:** accepted
**Date:** 2026-05-13

## Context

The Skill Knowledge Passport is the end-of-journey credential. Two requirements pull in different directions:

- **Verifiability** — a third party who receives a passport link must be able to verify it is genuine and not revoked.
- **Interoperability** — students may want to add the credential to a CV, LinkedIn, or another credentialing wallet.

Open Badges v3 (Verifiable Credentials profile) is the W3C-aligned standard for portable badges. Building it correctly (key custody, status lists, refresh services) is non-trivial.

## Decision

**v1** ships a **server-signed JWT-style token** plus a **QR-code** linking to a public passport page (`/p/{publicSlug}`) and a verification endpoint that returns `{valid, revoked, issued_at, fingerprint}`. Signing uses an Ed25519 keypair held in SSM Parameter Store, rotated quarterly with overlap.

**v2** adds an **Open Badges v3** export endpoint behind a feature flag. The Open Badge payload reuses the same passport metadata; only the wrapping changes.

## Consequences

**Positive**
- Day-one verification is real and trustworthy; nothing is faked.
- Open Badges work is deferrable without changing the data model.

**Negative**
- v1 verifiers are limited to anyone who can hit the URL. Mitigated by the URL+QR pattern and signed fingerprint.

## Implementation pointers

- `PassportSigner` interface (`docs/03_phase1_architecture.md §6`); default impl uses libsodium Ed25519.
- Key rotation: `passport_keys` table tracks `(kid, public_key, active, retired_at)`. Verification accepts current + previous key for the rotation overlap window.
- Open Badge JSON-LD context cached locally; endpoint at `/p/{publicSlug}/openbadge.json`.
- Revocation: `passports.revoked_at`. Verifier returns `valid=true, revoked=true` until further notice (don't 404 — graceful).
