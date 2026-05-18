# ADR 009 — React state: Inertia page props + Zustand (no React Query in v1)

**Status:** accepted
**Date:** 2026-05-13

## Context

A team that's new to a codebase wastes a lot of time deciding where state lives. We want one obvious answer per category.

## Decision

Three layers:

1. **Server state** = Inertia page props. Mutations re-render via `useForm().submit()` and `router.reload({ only: [...] })`. **No** React Query / SWR in v1.
2. **Cross-page client state** = **Zustand** stores. Used for notifications, UI prefs, filter persistence, presence.
3. **Form state** = `react-hook-form + zod`. A `useInertiaForm()` adapter maps Laravel `errors` bag onto the form.

## Why no React Query

- Inertia already does the server-state round-trip cleanly. Adding React Query would mean two mental models for "where data comes from".
- The pages with the most data-fetch needs (calendar, journey map) are still page-scoped — `router.reload({ only: [...] })` is sufficient.
- If a real-time-driven page (e.g. live attendance) needs imperative refetches, Reverb broadcasts trigger a reload — still no React Query.

## Consequences

**Positive**
- One mental model. Onboarding stays fast.
- Bundle size stays small.

**Negative**
- For very chatty UIs (an admin power-tool with 6 widgets each fetching independently), we may want React Query in v2. ADR can be revised then.

## Implementation pointers

- `Hooks/useInertiaForm.ts` wraps `useForm` from `@inertiajs/react` with a Zod adapter.
- Zustand stores live under `Stores/`; persisted ones use `zustand/middleware/persist`.
- A `usePolicy(model, ability)` hook reads server-rendered permissions out of page props for conditional rendering.
