# T09 - Autosave Hardening Report

## Scope

T09 hardened the shared frontend autosave hook before migrating more editable activity types. No backend file, route, endpoint URL, or `content_json` shape was intentionally changed.

Files touched for T09:

- `src/hooks/useAutosaveDraft.ts`
- `src/hooks/useAutosaveDraft.test.tsx`
- `src/components/journey/steps/KnowledgeMapStep.tsx`
- `package.json`
- `package-lock.json`

`react-test-renderer` and its type package were added as small dev-only test dependencies so the existing Vitest setup can run hook effects without adding a DOM testing stack.

## Old Hook Behavior

The previous hook returned only a string state: `idle`, `saving`, `saved`, or `error`.

It suppressed the initial value and debounced later changes, but it did not track dirty state, suppress duplicate already-saved values, serialize active saves, queue edits during an active save, expose manual save/retry, count failures, record `lastSavedAt`, warn on unload, or protect against stale request results after submit/read-only transitions.

## New API

`useAutosaveDraft(value, save, options)` now returns:

```ts
interface AutosaveResult {
  status: 'idle' | 'dirty' | 'saving' | 'saved' | 'error';
  isDirty: boolean;
  isSaving: boolean;
  hasPendingSave: boolean;
  consecutiveFailures: number;
  lastSavedAt: Date | null;
  error: unknown;
  saveNow: () => Promise<boolean>;
  retry: () => Promise<boolean>;
  cancel: () => void;
}
```

Options remain simple: `enabled`, `delay`, plus optional `serializer` and `isEqual`. The default serializer is deterministic for JSON-compatible values by sorting object keys before stringifying.

## Debounce And Concurrency Model

- The loaded initial value is treated as already saved.
- A changed value becomes `dirty`.
- A debounce timer starts only when enabled, dirty, and not already saving.
- The same successfully saved value is not saved again.
- Only one save request runs at a time.
- If the value changes while a save is active, the latest value is queued.
- When the active request settles, the hook saves the newest queued value immediately instead of replaying intermediate edits.

## Stale Request Handling

Each request captures its value, serialized key, request id, and generation. A request can mark content saved only when it is still the latest generation and the current value still equals the request value. If a newer edit exists, the old request cannot clear dirty state or stamp `lastSavedAt`; the newest value remains queued/dirty.

## Submit Race Handling

`KnowledgeMapStep` now calls `autosave.cancel()` immediately before final submit. It also disables autosave while submitting.

This gives the submit flow these properties:

- Any pending debounce is cancelled before submit.
- No queued draft save is started after submit.
- The submit request sends `buildContent(form)` from the latest form state.
- A submitted/read-only transition disables the hook.
- A draft already in flight cannot mark the newer value saved or enqueue more client-side draft work after cancellation.

The client still cannot abort a normal HTTP request that already left the browser. The backend save endpoint remains the final protection against a late draft write after a step becomes submitted.

## Error Behavior

- First failure is reflected inline through `status: 'error'`, `error`, and `consecutiveFailures: 1`; the hook itself does not toast.
- Second consecutive failure is observable through `consecutiveFailures >= 2`.
- `KnowledgeMapStep` shows one toast when the consecutive failure count crosses the second-failure threshold.
- `retry()` retries the latest unsaved value.
- Success resets `consecutiveFailures` and clears `error`.
- There are no infinite automatic retries; unsaved content remains dirty after an error.

## Beforeunload Behavior

The hook adds a `beforeunload` listener only while dirty and removes it after save/cancel/disable. The listener warns the browser that unsaved content exists and starts a best-effort normal async save.

Limitation: browser shutdown/navigation does not guarantee async request completion. This is a warning and best-effort flush, not a persistence guarantee.

## KnowledgeMap Changes

The KnowledgeMap activity now shows these autosave states:

- `يُحفظ تلقائياً أثناء الكتابة`
- `توجد تغييرات غير محفوظة`
- `يُحفظ…`
- `تم الحفظ تلقائياً`
- `تعذّر الحفظ التلقائي`
- retry action: `إعادة المحاولة`

The existing payload, validation, submit flow, read-only rendering, ActivityRenderer contract, and endpoint URLs are preserved.

## Tests

Added `src/hooks/useAutosaveDraft.test.tsx` with 18 deterministic tests using fake timers and deferred promises:

- initial value is not saved
- changed value saves after debounce
- same saved value is not saved again
- rapid edits save latest only
- edit during active save queues latest
- stale request cannot mark newer value saved
- `saveNow()` flushes immediately
- `retry()` retries latest failed value
- first error tracked
- second consecutive error observable
- success resets failures
- disabling cancels pending timer
- submitted/read-only transition prevents late draft
- `beforeunload` added only when dirty
- `beforeunload` removed after save
- unmount causes no state update
- serializer comparison deterministic
- KnowledgeMap integration remains compatible during render

## Baseline Diff

- `npx tsc -p tsconfig.app.json --noEmit`: still 31 pre-existing errors; no autosave, KnowledgeMap, or new test errors after the mock typing fix.
- `npm run build`: passes.
- `npm run test`: 102 passing tests, up from 84 (+18 autosave tests).
- `npm run lint`: runnable again and reports 62 problems (27 errors / 35 warnings), matching the previous known count.

No backend tests were run for this frontend-only task.

## Lint Temporary-File Resolution

The earlier lint failure tried to load missing `vite.config.ts.timestamp-1784559348897-8bf34cd8cbd33.mjs`. A safe generated-cache removal command was attempted but blocked by the execution policy before running. Re-running `npm run lint` afterward succeeded anyway; no application source was changed to address the temporary module.

## Unresolved Limitations

- Browser unload persistence is best-effort only.
- An already-started draft HTTP request cannot be physically aborted by the hook.
- KnowledgeMap is still the only current `useAutosaveDraft` consumer; manual draft-save components remain on their existing behavior until their migration waves.
- No DOM testing stack is installed; hook behavior is covered with `react-test-renderer`, and KnowledgeMap compatibility is covered by static render.
