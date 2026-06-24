# Bug file convention

One file per bug, named:

```
BUG-<3-digit-number>-<short-slug>.md
```

Example: `BUG-001-timesheet-overtime-rounding.md`

## Template

```markdown
# BUG-001: <short title>

## Module
<e.g. Timesheets / Payroll / Employees / Auth>

## Severity
<Critical | High | Medium | Low>

## Current behavior
<What actually happens>

## Expected behavior
<What should happen instead>

## Steps to reproduce
1. ...
2. ...
3. ...

## Relevant files (if known)
- backend/app/...
- src/...

## Acceptance criteria
- [ ] ...
- [ ] ...

## Notes
<Anything else: error messages, screenshots references, related bugs>
```
