# Feature file convention

One file per feature, named:

```
FEAT-<3-digit-number>-<short-slug>.md
```

Example: `FEAT-001-leave-balance-carryover.md`

## Template

```markdown
# FEAT-001: <short title>

## Module
<e.g. Timesheets / Payroll / Employees / Leave / Projects>

## Priority
<Critical | High | Medium | Low>

## Problem / motivation
<Why this is needed>

## Requirements
- ...
- ...

## Out of scope
<Explicitly excluded behavior, if any>

## Relevant files (if known)
- backend/app/...
- src/...

## Acceptance criteria
- [ ] ...
- [ ] ...

## Notes
<Anything else: design references, related features>
```
