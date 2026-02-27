# Backend CI/CD

Quick reference for CI/CD pipeline.

## Quick Commands

```bash
# Run full CI pipeline locally
composer run ci

# Fix code style issues
composer run lint:fix

# Run tests
composer run test

# Check code style
composer run lint

# Run static analysis
composer run analyze
```

## CI Pipeline

The CI pipeline runs automatically on:
- Push to `main` or `develop`
- Pull requests to `main` or `develop`

**Checks:**
1. ✅ Linting (Pint)
2. ✅ Static Analysis (PHPStan)
3. ✅ Tests (PHPUnit)

**All checks must pass** before merging.

## See Also

- `CI_PIPELINE.md` - Detailed CI documentation
- `BRANCHING_STRATEGY.md` - Branching and workflow guide

