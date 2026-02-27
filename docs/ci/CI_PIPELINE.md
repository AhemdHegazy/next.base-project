# CI Pipeline Documentation

This document describes the CI/CD pipeline for the Laravel backend.

---

## Overview

The CI pipeline runs automatically on:
- **Push** to `main` or `develop` branches
- **Pull requests** targeting `main` or `develop` branches
- Only when files in `backend/` directory are changed

---

## Pipeline Jobs

### 1. Lint (PHP Linting with Pint)

**Purpose:** Enforce code style consistency

**Tool:** Laravel Pint

**Command:**
```bash
composer run lint
```

**What it does:**
- Checks PHP code style against Laravel standards
- Fails if code doesn't match style guide
- Does NOT auto-fix (use `composer run lint:fix` locally)

**Failure:** Blocks merge if code style violations found

---

### 2. Static Analysis (PHPStan)

**Purpose:** Find bugs and potential issues before runtime

**Tool:** PHPStan with Larastan

**Command:**
```bash
composer run analyze
```

**What it does:**
- Analyzes code for type errors, undefined methods, etc.
- Level 5 (moderate strictness)
- Catches bugs that tests might miss

**Failure:** Blocks merge if static analysis errors found

---

### 3. Tests (Unit & Feature)

**Purpose:** Verify code works correctly

**Tool:** PHPUnit

**Command:**
```bash
composer run test
```

**What it does:**
- Runs all unit and feature tests
- Uses MySQL service in CI (not SQLite)
- Runs migrations before tests
- Generates coverage report (optional)

**Database Setup:**
- MySQL 8.0 service container
- Database: `baseproject_test`
- Migrations run automatically

**Failure:** Blocks merge if any test fails

---

### 4. CI (Full Pipeline Check)

**Purpose:** Ensure all jobs passed

**What it does:**
- Verifies lint, static analysis, and tests all passed
- Final gate before merge

**Failure:** Blocks merge if any previous job failed

---

## Composer Scripts

### Available Commands

```bash
# Linting
composer run lint          # Check code style (CI)
composer run lint:fix      # Fix code style issues (local)

# Static Analysis
composer run analyze       # Run PHPStan (CI)
composer run analyze:baseline  # Generate baseline for existing issues

# Testing
composer run test         # Run all tests
composer run test:unit    # Run only unit tests
composer run test:feature # Run only feature tests
composer run test:coverage # Run tests with coverage report

# Full CI Pipeline
composer run ci           # Run lint + analyze + test (local CI check)
```

---

## Local Development

### Before Committing

Run the full CI pipeline locally:

```bash
cd backend
composer run ci
```

This runs:
1. Linting check
2. Static analysis
3. All tests

### Fixing Issues

**Code Style Issues:**
```bash
composer run lint:fix
```

**Static Analysis Issues:**
- Fix the reported issues
- If too many existing issues, generate baseline:
  ```bash
  composer run analyze:baseline
  ```

**Test Failures:**
- Fix failing tests
- Ensure all tests pass before committing

---

## CI Configuration

### GitHub Actions Workflow

**File:** `.github/workflows/backend-ci.yml`

**Triggers:**
- Push to `main` or `develop`
- Pull requests to `main` or `develop`
- Only when `backend/` files change

**Services:**
- MySQL 8.0 for testing

**Environment:**
- PHP 8.2
- Extensions: mbstring, xml, bcmath, pdo, pdo_mysql

---

## Coverage Reports

### Generating Coverage

**Local:**
```bash
composer run test:coverage
```

**CI:**
- Coverage report generated automatically
- Uploaded as artifact (retained for 7 days)
- Minimum coverage: 80% (configurable)

### Viewing Coverage

**CI Artifacts:**
1. Go to GitHub Actions
2. Select workflow run
3. Download `coverage-report` artifact
4. Open `index.html` in browser

**Local:**
- Coverage report in `backend/coverage/`
- Open `coverage/index.html` in browser

---

## Configuration Files

### PHPStan

**File:** `backend/phpstan.neon`

**Level:** 5 (moderate strictness)

**Paths Analyzed:**
- `app/`
- `config/`
- `routes/`

### Pint

**File:** `backend/pint.json`

**Preset:** Laravel

**Rules:** Laravel standard code style

### PHPUnit

**File:** `backend/phpunit.xml`

**Database:**
- Local: SQLite (in-memory)
- CI: MySQL 8.0

**Coverage:**
- Enabled with Xdebug
- Minimum: 80%

---

## Troubleshooting

### CI Fails Locally But Passes in CI

**Check:**
1. Are you using the same PHP version? (8.2)
2. Are dependencies up to date? (`composer update`)
3. Are migrations run? (`php artisan migrate`)

### Static Analysis Errors

**Too Many Errors:**
1. Generate baseline: `composer run analyze:baseline`
2. Commit `phpstan-baseline.neon`
3. Fix issues incrementally

**False Positives:**
- Add to `ignoreErrors` in `phpstan.neon`

### Test Failures

**Database Issues:**
- Ensure MySQL is running locally
- Check `.env` database configuration
- Run migrations: `php artisan migrate`

**Environment Issues:**
- Clear config cache: `php artisan config:clear`
- Clear test cache: `php artisan test --clear-cache`

---

## Best Practices

1. **Run CI locally before pushing:**
   ```bash
   composer run ci
   ```

2. **Fix linting issues automatically:**
   ```bash
   composer run lint:fix
   ```

3. **Write tests for new features:**
   - Unit tests for services/utilities
   - Feature tests for API endpoints

4. **Keep coverage above 80%:**
   - Add tests for new code
   - Fix failing tests before merging

5. **Address static analysis warnings:**
   - Fix real issues
   - Suppress false positives appropriately

---

## Branch Protection

### Recommended Settings

**Required Checks:**
- ✅ Lint
- ✅ Static Analysis
- ✅ Tests

**Settings:**
- Require status checks to pass before merging
- Require branches to be up to date
- Do not allow force pushes to protected branches

**Protected Branches:**
- `main`
- `develop`

---

## Success Criteria

A successful CI run means:
- ✅ All code style checks pass
- ✅ Static analysis finds no errors
- ✅ All tests pass
- ✅ Coverage meets minimum threshold (80%)

Only then can code be merged.

---

## Next Steps

1. **Set up branch protection** in GitHub
2. **Configure required checks** for PRs
3. **Add status badges** to README (optional)
4. **Monitor CI runs** for performance issues

---

## Support

For CI issues:
1. Check workflow logs in GitHub Actions
2. Run `composer run ci` locally
3. Review configuration files
4. Check PHP version and extensions

