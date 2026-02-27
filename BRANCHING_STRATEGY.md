# Branching Strategy

This document outlines the recommended branching strategy for the BaseProject monorepo.

---

## Overview

We use a **Git Flow-inspired** branching strategy with:
- **Main branches:** `main` (production), `develop` (integration)
- **Supporting branches:** Feature, bugfix, hotfix, release

---

## Branch Types

### Main Branches

#### `main`
- **Purpose:** Production-ready code
- **Protection:** ✅ Protected, requires CI checks
- **Merges from:** `develop` (via releases) or `hotfix/*`
- **Deployment:** Production environment

#### `develop`
- **Purpose:** Integration branch for features
- **Protection:** ✅ Protected, requires CI checks
- **Merges from:** `feature/*`, `bugfix/*`
- **Deployment:** Staging environment

---

### Supporting Branches

#### `feature/*`
- **Purpose:** New features or enhancements
- **Naming:** `feature/description` (e.g., `feature/user-profile`)
- **Branch from:** `develop`
- **Merge to:** `develop`
- **CI:** ✅ Required before merge
- **Example:** `feature/booking-sync`, `feature/admin-dashboard`

#### `bugfix/*`
- **Purpose:** Bug fixes for `develop`
- **Naming:** `bugfix/description` (e.g., `bugfix/login-error`)
- **Branch from:** `develop`
- **Merge to:** `develop`
- **CI:** ✅ Required before merge
- **Example:** `bugfix/migration-error`, `bugfix/auth-token-expiry`

#### `hotfix/*`
- **Purpose:** Critical fixes for `main` (production)
- **Naming:** `hotfix/description` (e.g., `hotfix/security-patch`)
- **Branch from:** `main`
- **Merge to:** `main` AND `develop`
- **CI:** ✅ Required before merge
- **Example:** `hotfix/data-leak`, `hotfix/payment-bug`

#### `release/*`
- **Purpose:** Prepare new production release
- **Naming:** `release/version` (e.g., `release/1.0.0`)
- **Branch from:** `develop`
- **Merge to:** `main` AND `develop`
- **CI:** ✅ Required before merge
- **Example:** `release/1.2.0`, `release/2.0.0`

---

## Workflow

### Feature Development

```bash
# 1. Start from develop
git checkout develop
git pull origin develop

# 2. Create feature branch
git checkout -b feature/user-profile

# 3. Develop feature
# ... make changes ...

# 4. Run CI locally
cd backend
composer run ci

# 5. Commit and push
git add .
git commit -m "feat: add user profile page"
git push origin feature/user-profile

# 6. Create Pull Request to develop
# - CI runs automatically
# - Code review required
# - All checks must pass

# 7. After merge, delete branch
git checkout develop
git pull origin develop
git branch -d feature/user-profile
```

### Bug Fix

```bash
# 1. Start from develop
git checkout develop
git pull origin develop

# 2. Create bugfix branch
git checkout -b bugfix/login-error

# 3. Fix bug
# ... make changes ...

# 4. Run CI locally
cd backend
composer run ci

# 5. Commit and push
git add .
git commit -m "fix: resolve login authentication error"
git push origin bugfix/login-error

# 6. Create Pull Request to develop
# - CI runs automatically
# - Code review required
# - All checks must pass
```

### Hotfix (Production)

```bash
# 1. Start from main
git checkout main
git pull origin main

# 2. Create hotfix branch
git checkout -b hotfix/security-patch

# 3. Fix critical issue
# ... make changes ...

# 4. Run CI locally
cd backend
composer run ci

# 5. Commit and push
git add .
git commit -m "hotfix: patch security vulnerability"
git push origin hotfix/security-patch

# 6. Create Pull Request to main
# - CI runs automatically
# - Code review required (expedited)
# - All checks must pass

# 7. After merge to main, merge to develop
git checkout develop
git merge main
git push origin develop
```

### Release

```bash
# 1. Start from develop
git checkout develop
git pull origin develop

# 2. Create release branch
git checkout -b release/1.2.0

# 3. Final testing and version bumping
# ... update version numbers, changelog ...

# 4. Run CI locally
cd backend
composer run ci

# 5. Commit and push
git add .
git commit -m "chore: prepare release 1.2.0"
git push origin release/1.2.0

# 6. Create Pull Request to main
# - CI runs automatically
# - Code review required
# - All checks must pass

# 7. After merge to main, tag release
git checkout main
git pull origin main
git tag -a v1.2.0 -m "Release version 1.2.0"
git push origin v1.2.0

# 8. Merge back to develop
git checkout develop
git merge main
git push origin develop
```

---

## Commit Messages

### Format

Follow [Conventional Commits](https://www.conventionalcommits.org/):

```
<type>(<scope>): <subject>

<body>

<footer>
```

### Types

- `feat`: New feature
- `fix`: Bug fix
- `docs`: Documentation changes
- `style`: Code style changes (formatting, etc.)
- `refactor`: Code refactoring
- `test`: Adding or updating tests
- `chore`: Maintenance tasks
- `perf`: Performance improvements
- `ci`: CI/CD changes

### Examples

```bash
feat(booking): add offline sync support
fix(auth): resolve token expiration issue
docs(api): update endpoint documentation
style: apply Pint formatting
refactor(services): extract booking logic
test(booking): add idempotency tests
chore(deps): update Laravel to 12.0
perf(queries): optimize listing search
ci: add PHPStan static analysis
```

---

## Pull Request Process

### Before Creating PR

1. **Run CI locally:**
   ```bash
   cd backend
   composer run ci
   ```

2. **Ensure all checks pass:**
   - ✅ Linting
   - ✅ Static analysis
   - ✅ Tests

3. **Update documentation** if needed

4. **Write clear PR description:**
   - What changed?
   - Why?
   - How to test?

### PR Requirements

- ✅ **CI checks must pass** (automatic)
- ✅ **Code review required** (at least 1 approval)
- ✅ **No merge conflicts**
- ✅ **Up to date with target branch**

### PR Template

```markdown
## Description
Brief description of changes

## Type of Change
- [ ] Feature
- [ ] Bug fix
- [ ] Documentation
- [ ] Refactoring
- [ ] Other

## Testing
- [ ] Unit tests added/updated
- [ ] Feature tests added/updated
- [ ] Manual testing completed

## Checklist
- [ ] Code follows style guidelines
- [ ] Self-review completed
- [ ] Comments added for complex code
- [ ] Documentation updated
- [ ] No new warnings
- [ ] Tests pass locally
```

---

## Branch Protection Rules

### `main` Branch

**Required:**
- ✅ Status checks: `lint`, `static-analysis`, `test`
- ✅ Require pull request reviews (1 approval)
- ✅ Require branches to be up to date
- ✅ Require conversation resolution
- ❌ Do not allow force pushes
- ❌ Do not allow deletions

### `develop` Branch

**Required:**
- ✅ Status checks: `lint`, `static-analysis`, `test`
- ✅ Require pull request reviews (1 approval)
- ✅ Require branches to be up to date
- ✅ Require conversation resolution
- ❌ Do not allow force pushes
- ❌ Do not allow deletions

---

## CI Integration

### Automatic Triggers

CI runs automatically on:
- Push to `main` or `develop`
- Pull requests targeting `main` or `develop`
- Only when `backend/` files change

### Required Checks

All PRs must pass:
1. **Lint** - Code style check
2. **Static Analysis** - PHPStan analysis
3. **Tests** - Unit and feature tests

### Blocking Merges

If any CI check fails:
- ❌ PR cannot be merged
- ⚠️ Merge button disabled
- 📧 Notification sent to PR author

---

## Best Practices

1. **Keep branches small:**
   - One feature per branch
   - Easier to review and test

2. **Update frequently:**
   - Rebase on target branch regularly
   - Avoid large merge conflicts

3. **Run CI locally:**
   - Catch issues before pushing
   - Faster feedback loop

4. **Write meaningful commits:**
   - Clear commit messages
   - Logical commit grouping

5. **Delete merged branches:**
   - Keep repository clean
   - Use GitHub's auto-delete option

6. **Use descriptive branch names:**
   - `feature/user-profile` ✅
   - `fix` ❌

---

## Quick Reference

```bash
# Create feature branch
git checkout -b feature/description develop

# Create bugfix branch
git checkout -b bugfix/description develop

# Create hotfix branch
git checkout -b hotfix/description main

# Create release branch
git checkout -b release/version develop

# Run CI locally
cd backend && composer run ci

# Update from target branch
git checkout develop
git pull origin develop
git checkout feature/description
git rebase develop
```

---

## Emergency Procedures

### Critical Production Bug

1. Create `hotfix/*` branch from `main`
2. Fix issue
3. Run CI locally
4. Create PR to `main` (expedited review)
5. After merge, merge to `develop`

### Broken CI

1. Check workflow logs
2. Identify failing check
3. Fix issue locally
4. Push fix
5. Re-run CI

### Merge Conflicts

1. Update branch: `git rebase develop`
2. Resolve conflicts
3. Continue rebase: `git rebase --continue`
4. Force push: `git push --force-with-lease`

---

## Summary

- **Main branches:** `main` (production), `develop` (integration)
- **Feature branches:** `feature/*` → `develop`
- **Bugfix branches:** `bugfix/*` → `develop`
- **Hotfix branches:** `hotfix/*` → `main` (then `develop`)
- **Release branches:** `release/*` → `main` (then `develop`)
- **CI required:** All PRs must pass lint, static analysis, and tests
- **Protection:** `main` and `develop` are protected

