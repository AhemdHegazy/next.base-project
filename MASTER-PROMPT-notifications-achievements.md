# MASTER PROMPT — Notifications, passport/badge & achievements build (run all 9 specs)

> Paste this whole document into **Claude Code**, running from the repo root
> (`D:\Projects\Devolopment\bis.socitiesskill`). It orchestrates **nine prepared feature specs** that
> together deliver: a full role‑aware notification system, assignment/approval/passport/badge/journey
> alerts, account & bulk emails, passport+badge display everywhere, the «الاحتفاءات والإنجازات» page,
> teacher finished/remaining counts, and admin password reset.
>
> Work through them **in the dependency order below.** Some specs build on classes/components created by
> earlier ones, so order is load‑bearing — this is not a set of fully independent branches.

---

## 0) Mission & operating rules

- **Autonomous.** If a spec is ambiguous, pick the most reasonable option, record it under "Assumptions"
  in the log, and keep going. Never block.
- **Quality gates are mandatory before every commit** (§4). If they can't pass after **3 focused fix
  attempts**, commit the WIP, log the blocker, and move to the next spec — don't let one feature stall the run.
- **Safety:** never force‑push; never delete existing features/endpoints; never commit to
  `master`/`development` directly. Prefer explicit `git add <paths>` for the files a feature changes.
- Keep a running log at repo root: **`NOTIFICATIONS_BUILD_LOG.md`** (append one section per spec, §6).
- Every spec file already contains its own **Definition of done** + **Constraints** — treat those as the
  contract. This master only adds ordering, gates and merge guidance.

## 1) One‑time setup (once, first)

1. **Read** `CLAUDE.md` (sonner toasts, `handleFormError`/`FieldError`, RTL Arabic, DDD actions,
   `ApiResponse`), and skim `CODING_GUIDELINES.md` / `FRONTEND_STRUCTURE.md`.
2. **Toolchain:** `cd backend && composer install`; at repo root `npm install`. Confirm mail + queue
   config in `backend/.env` (the specs send email; `QUEUE_CONNECTION=sync` is fine — mail then sends
   inline). For manual email verification use the `log` mail driver or Mailtrap.
3. **Base branch:** `git branch --show-current` → call it **BASE** (likely `development`). If the working
   tree is dirty, make ONE checkpoint commit on BASE first. Record BASE + SHA in the log.

## 2) The nine specs (build in this order)

| # | Spec file | Branch | Cut from | Notes |
|---|-----------|--------|----------|-------|
| 1 | `notifications-core-feature-prompt.md` | `feature/notifications-core` | **BASE** | **Foundation.** Ships `App\Notifications\GenericNotification` + per‑role inboxes. **Required by 2, 4, 5.** |
| 2 | `assignment-notifications-feature-prompt.md` | `feature/assignment-notifications` | tip of #1 | Notify teacher+student on assign. |
| 3 | `activity-approval-notifications-feature-prompt.md` | `feature/activity-approval-notifications` | tip of #1 | Submit→teacher, approve/revise→student. |
| 4 | `passport-badge-notifications-feature-prompt.md` | `feature/passport-badge-notifications` | tip of #1 | Passport/badge DB notif + email; journey‑complete→teacher. |
| 5 | `passport-badge-display-feature-prompt.md` | `feature/passport-badge-display` | **BASE** | `User::passportRecord` + `PassportSummaryResource` + `PassportBadge`. **Required by 6.** |
| 6 | `achievements-page-feature-prompt.md` | `feature/achievements-page` | tip of #5 | «الاحتفاءات والإنجازات» — reuses `PassportBadge`. |
| 7 | `teacher-station-counts-feature-prompt.md` | `feature/teacher-station-counts` | **BASE** | Finished/remaining per station & activity. |
| 8 | `account-emails-bulk-feature-prompt.md` | `feature/account-emails-bulk` | **BASE** | Welcome email on create + per‑row/bulk send. |
| 9 | `admin-user-password-feature-prompt.md` | `feature/admin-user-password` | **BASE** | Admin sets any user's password. |

**Two hard code dependencies (don't reorder around them):**
- **#2, #3, #4** call `App\Notifications\GenericNotification` and the per‑role notification routes from
  **#1** — cut them from #1's tip (or merge #1 first). Building them on plain BASE will not compile.
- **#6** imports the `PassportBadge` component and reads the `passport` summary added in **#5** — cut it
  from #5's tip.

> **Simplest reliable path for an unattended run:** instead of nine PRs, do a **single integration branch**
> `feature/notifications-achievements` cut from BASE, and implement specs **1→9 in order on it**, running
> the gates and committing after each spec (one commit per spec, clear message). This guarantees every
> dependent spec sees its prerequisite and always compiles. Use the branch‑per‑feature table above only if
> you specifically want separate PRs — then follow the "Cut from" column and the merge order in §5.

## 3) Per‑spec execution protocol (repeat for each)

```
1.  Check out the right base (BASE, or the prerequisite's tip per the table / the integration branch).
2.  Read the spec .md fully. Implement it end-to-end, matching this repo's conventions exactly
    (sonner, handleFormError/FieldError, DDD actions, ApiResponse, RTL Arabic).
3.  Quality gates — all must pass (fix and re-run, up to 3 focused attempts):
      Backend:  cd backend && vendor/bin/pint && composer analyze && php artisan test
      Frontend: (root) npm run build      # tsc + vite build must succeed; lint changed files
      Run the spec's own "Definition of done" checklist.
4.  Commit with a clear message:
      git add <the files this spec changed>
      git commit -m "feat(<area>): <spec title>

      Implements <spec-file>. <one-line summary>.
      Co-Authored-By: Claude <noreply@anthropic.com>"
5.  If a remote + gh auth exist: push and open a DRAFT PR (gh pr create --draft --fill --base BASE).
      If push/PR fails (no auth), leave it local and note it — don't block.
6.  Append a section to NOTIFICATIONS_BUILD_LOG.md (§6 format).
```

If gates fail after 3 attempts: `git commit -m "wip(<area>): partial — see NOTIFICATIONS_BUILD_LOG"`, log
the exact failure + what you tried, then continue.

## 4) Quality gates (definition)

- **Backend:** `vendor/bin/pint` clean · `composer analyze` introduces **no new** errors ·
  `php artisan test` green (each spec adds Pest tests). Run `php artisan migrate` where a spec adds a
  migration (#4 adds passport `*_notified_at` columns).
- **Frontend:** `npm run build` succeeds (TypeScript clean) · ESLint clean on new/changed files.

## 5) Merge‑order guidance & conflict hot‑spots (put this in the log)

If you built separate branches, review/merge in the numbered order (1 first). The **shared files** several
specs touch — expect additive conflicts (keep every addition from each branch):

- `backend/routes/api.php` — #1 (notification routes ×3 groups + imports), #6 (student `achievements`),
  #8 (`users/send-email*`), #9 (`users/{user}/password`). All additive.
- `backend/app/Http/Controllers/Api/Admin/UserController.php` — #2 (auto‑assign notify), #8 (store email +
  `sendEmail`/`sendEmailsBulk`), #9 (`setPassword`). Keep all methods.
- `backend/config/app.php` — #4 and #8 both add `frontend_url`. **Add the key once**; if the second spec
  finds it present, skip.
- `src/services/adminApiService.ts` — #1 (`notifications`), #8 (`users.sendEmail*`), #9 (`users.setPassword`).
- `src/services/studentApiService.ts` — #1 (`notifications`), #6 (`achievements`).
- `src/pages/admin/UsersPage.tsx` — #5 (passport chip on student rows), #8 (mail icon + bulk select),
  #9 (change‑password dialog). Three additive edits to the same page — keep all three actions.
- `src/pages/teacher/journey/StudentJourneyDetail.tsx` — #5 (`PassportBadge`), #7 (`StationProgressCounts`).
- `src/pages/teacher/StudentsPage.tsx`, `src/pages/student/Dashboard.tsx` — #5.

(The integration‑branch path in §2 avoids all of these by construction.)

## 6) `NOTIFICATIONS_BUILD_LOG.md` entry format (append one per spec)

```
## <#N spec-file>  —  <DONE | PARTIAL | FAILED>
- Branch / commit: <name>@<sha>   (base: <BASE or prereq tip>)
- What was built: <2–4 lines>
- Assumptions/decisions: <bullets — e.g. real column names confirmed for AssessmentAttempt/Plan>
- Gates: pint <ok/fail> · analyze <ok/fail> · pest <n passed> · migrate <ok/n-a> · build <ok/fail>
- PR: <url or "local branch only">
- Follow-ups / known gaps: <bullets>
```

## 7) Whole‑run definition of done

- [ ] All nine specs implemented (or clearly‑logged partials), each with its own tests green.
- [ ] `pint` clean · `composer analyze` no new errors · `php artisan test` green · `php artisan migrate`
      applied · `npm run build` green — or the failure is logged with detail.
- [ ] End‑to‑end smoke: a student assigned → both notified; student submits → teacher notified; teacher
      approves → student notified; student finishes the journey → passport/badge DB notification **and**
      email fire once, the teacher gets the completion alert; the passport/badge shows on the student home
      and in the teacher/manager/admin students lists + detail; «الاحتفاءات والإنجازات» renders progress,
      passport/badge, activity grades, assessments and plans; the teacher journey view shows finished/
      remaining counts; admin can reset a user's password and account/bulk emails send.
- [ ] `NOTIFICATIONS_BUILD_LOG.md` written; nothing on BASE/`master`/`development` force‑changed; no
      existing feature deleted.

## 8) Guardrails recap

- Build in dependency order (1 → 9). #2/#3/#4 need #1; #6 needs #5. Prefer the single integration branch for
  an unattended run.
- Gates before every commit; 3‑attempt cap then WIP‑commit + move on.
- Every notification/email dispatch is best‑effort (try/catch + `Log::warning`) — never break the underlying
  request or the eligibility job.
- Reuse `GenericNotification` + the `type/title/description/link` data contract; passport/badge idempotency
  via `passport_records.*_notified_at`.
- All UI Arabic + RTL; sonner toasts; `handleFormError`/`FieldError`; no `useToast`.
- Never force‑push; never touch BASE except to branch; never delete existing features.
