# Toggle for question-specific answer options

**Date:** 2026-08-04
**Status:** Approved, ready to implement

## Problem

An assessment carries a default answer scale (`DefaultAssessmentOptions` seeds ten
rows on create), and a question with no options of its own falls back to it —
see `Assessment::options()`. The add-question dialog on
`/admin/assessments/{a}/categories/{c}/questions` does not reflect that: it always
renders the question-options editor, pre-filled with five blank rows.

Three consequences, in increasing severity:

1. **The inherited scale is invisible.** `InheritedOptionsPanel` exists and is
   wired to `inheritedOptions`, but renders only when `form.options.length === 0`.
2. **That condition is unreachable in create mode.** `emptyForm.options` holds
   five rows and the delete button is `disabled={form.options.length <= 2}`, so
   the count can never drop below 2. The panel is dead code on create.
3. **A question that should inherit cannot be saved.** `StoreQuestionRequest`
   validates `'options.*.text_ar' => 'required_with:options'`, so the five blank
   rows 422. The only way through is to type at least two throwaway labels —
   which then persist as question options and silently override the assessment
   scale for that question.

So the fallback the backend supports is currently impossible to reach from the UI.

## Decision

When the toggle is switched on, the editor is **prefilled with a copy of the
inherited scale** rather than blank rows. Overriding in practice means "the same
five labels with one changed", so a blank slate makes the common case the most
work. The alternatives considered were five blank rows (today's `emptyForm`) and
prefill-plus-a-clear-all link; the latter adds UI for a case that `إضافة خيار`
and the per-row delete already cover.

## Design

One file: `src/pages/admin/CategoryQuestionsPage.tsx`, plus a small pure helper
and its test. **No backend change** — `CreateQuestion` skips option creation for
an empty array, and `UpdateQuestion` treats `options: []` as
`delete()`-then-create-none, which is exactly "drop the override".

### State

`FormState` gains `ownOptions: boolean`. The toggle renders only when something
is actually inherited; with nothing to fall back to there is no choice to offer
and the switch would be permanently on.

| Situation | `ownOptions` | Toggle | Below it |
|---|---|---|---|
| Create, a scale is inherited | `false` | shown | inherited scale, read-only |
| Create, nothing inherited | `true` | hidden | editor, five blank rows |
| Edit, question has own options | `true` | shown if inherited exists | editor with them |
| Edit, question inherits | `false` | shown | inherited scale, read-only |

### The helper

`src/lib/question-options.ts` holds the decision as a pure function so it can be
tested without a DOM — the page is already 510 lines and the existing frontend
tests cover hooks and registries, not dialogs.

```ts
export const DEFAULT_BLANK_OPTIONS: FormOption[]      // five rows, weights 5→1, positive
export function inheritedToFormOptions(items: InheritedOption[]): FormOption[]
export function initialOwnOptions(questionOptionCount: number, inheritedCount: number): boolean
```

`inheritedToFormOptions` sorts positive group before negative, each by `order`,
matching how the assessment options dialog on `/admin/assessments` lists them, so
the copy reads in the same sequence the admin configured.

### Interaction

- **Toggle on** → `options = inheritedToFormOptions(inherited)`, falling back to
  `DEFAULT_BLANK_OPTIONS` when there is nothing to copy.
- **Toggle off** → `options = []`.
- `OptionsEditor` renders only when `ownOptions`; `InheritedOptionsPanel` renders
  only when `!ownOptions`. The existing `form.options.length === 0` condition on
  the panel goes away — `ownOptions` now carries that meaning.

Label **«خيارات خاصة بهذا السؤال»**, with helper text naming the source of the
inherited scale (الاختبار or المجال) from the existing `inheritedOptions.source`.

### Validation

`buildPayload` currently guards two cases, both of which stay. Added: when
`ownOptions` is on, every row must have Arabic text. Without it an incomplete row
returns a raw 422 on `options.2.text_ar`, which no field on screen is keyed to.
The message surfaces through the standard `toast.error` path from `CLAUDE.md`.

The existing `form.options.length === 0 && inheritedOptions.items.length === 0`
guard becomes unreachable through the UI (the toggle is forced on with blank rows
in that case) but is kept as a backstop.

## Testing

Unit tests for the three helper exports in
`src/lib/question-options.test.ts`: the sort order of a copied scale, the
positive-before-negative grouping, `initialOwnOptions` across the four rows of the
table above, and that `DEFAULT_BLANK_OPTIONS` is not returned by reference (a
shared array would let one dialog's edits leak into the next).

**Baselines** measured on this branch before the work, to compare against rather
than expect green:

| Gate | Command | Baseline |
|---|---|---|
| Frontend tests | `npx vitest run` | **6 failed / 167 passed**, all 6 in `src/components/journey/activityRegistry.test.tsx` (unrelated) |
| Frontend types | `npx tsc -p tsconfig.app.json --noEmit` | **52 errors**, none in `CategoryQuestionsPage.tsx` |

## Scope

**In:** the toggle, the prefill-from-inherited behaviour, showing the inherited
scale when off, the helper and its tests, the all-rows-have-text validation.

**Out:** any backend change; the `/admin/assessments` options dialog; domain-level
options management; reordering options.
