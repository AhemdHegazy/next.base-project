"""
Capture the real screenshots used by the documentation centre (/docs).

Logs in as each role against the running dev servers, walks a declared route
list, and writes PNGs into the git-tracked frontend public directory so they
ship with the app the way /branding assets do.

Setup
-----
    pip install playwright
    python -m playwright install chromium

Servers (two terminals, from the repo root):
    cd backend && php artisan serve      # :8000
    npm run dev                          # :8080  (proxies /api and /storage)

Credentials
-----------
Read from scripts/.docs-capture.env (gitignored), one KEY=VALUE per line:

    ADMIN_EMAIL=...
    ADMIN_PASSWORD=...
    TEACHER_EMAIL=...
    TEACHER_PASSWORD=...
    MANAGER_EMAIL=...
    MANAGER_PASSWORD=...
    STUDENT_EMAIL=...
    STUDENT_PASSWORD=...

Usage
-----
    python scripts/capture_docs_screenshots.py             # every role
    python scripts/capture_docs_screenshots.py student     # one or more roles
"""

from __future__ import annotations

import sys
from dataclasses import dataclass
from pathlib import Path

from playwright.sync_api import Page, TimeoutError as PlaywrightTimeout, sync_playwright

REPO_ROOT = Path(__file__).resolve().parent.parent
OUTPUT_ROOT = REPO_ROOT / "public" / "docs-media"
ENV_FILE = Path(__file__).resolve().parent / ".docs-capture.env"

BASE_URL = "http://localhost:8080"
VIEWPORT = {"width": 1440, "height": 900}

# Long enough for the journey map and passport canvases, which render after
# their data arrives rather than on first paint.
SETTLE_MS = 2500


@dataclass(frozen=True)
class Shot:
    slug: str
    path: str
    """Text that must appear before the shot is taken; guards against
    capturing a spinner. None means 'just let the page settle'."""
    wait_for: str | None = None
    full_page: bool = False


@dataclass(frozen=True)
class Role:
    key: str
    login_path: str
    email_env: str
    password_env: str
    landing: str
    shots: tuple[Shot, ...]


ROLES: tuple[Role, ...] = (
    Role(
        key="student",
        login_path="/login",
        email_env="STUDENT_EMAIL",
        password_env="STUDENT_PASSWORD",
        landing="/dashboard",
        shots=(
            Shot("dashboard", "/dashboard"),
            Shot("journey", "/journey"),
            Shot("assessments", "/assessments"),
            Shot("my-assessments", "/my-assessments"),
            Shot("passport", "/passport"),
            Shot("achievements", "/achievements"),
            Shot("grades", "/grades"),
            Shot("my-teacher", "/my-teacher"),
            Shot("workshops", "/workshops"),
            Shot("messages", "/messages"),
            Shot("notifications", "/notifications"),
            Shot("profile", "/profile"),
            Shot("docs", "/docs"),
        ),
    ),
    Role(
        key="teacher",
        login_path="/teacher/login",
        email_env="TEACHER_EMAIL",
        password_env="TEACHER_PASSWORD",
        landing="/teacher",
        shots=(
            Shot("dashboard", "/teacher"),
            Shot("students", "/teacher/students"),
            Shot("journey", "/teacher/journey"),
            Shot("queue", "/teacher/journey/queue"),
            Shot("roadmap", "/teacher/roadmap"),
            Shot("workshops", "/teacher/workshops"),
            Shot("reports", "/teacher/reports"),
            Shot("notifications", "/teacher/notifications"),
            Shot("profile", "/teacher/profile"),
            Shot("docs", "/docs"),
        ),
    ),
    Role(
        key="manager",
        login_path="/manager/login",
        email_env="MANAGER_EMAIL",
        password_env="MANAGER_PASSWORD",
        landing="/manager",
        shots=(
            Shot("dashboard", "/manager"),
            Shot("schools", "/manager/schools"),
            Shot("departments", "/manager/departments"),
            Shot("teachers", "/manager/teachers"),
            Shot("students", "/manager/students"),
            Shot("journey", "/manager/journey"),
            Shot("reports", "/manager/reports"),
            Shot("report-links", "/manager/report-links"),
            Shot("notifications", "/manager/notifications"),
            Shot("docs", "/docs"),
        ),
    ),
    Role(
        key="admin",
        login_path="/admin/login",
        email_env="ADMIN_EMAIL",
        password_env="ADMIN_PASSWORD",
        landing="/admin",
        shots=(
            Shot("dashboard", "/admin"),
            Shot("docs-builder", "/admin/docs"),
            Shot("users", "/admin/users"),
            Shot("journeys", "/admin/journeys"),
            Shot("assessments", "/admin/assessments"),
            Shot("categories", "/admin/categories"),
            Shot("workshops", "/admin/workshops"),
            Shot("site-settings", "/admin/site-settings"),
        ),
    ),
)

# Pages a guest can reach without signing in.
PUBLIC_SHOTS: tuple[Shot, ...] = (
    Shot("landing", "/"),
    Shot("docs", "/docs"),
)


def load_env() -> dict[str, str]:
    if not ENV_FILE.exists():
        sys.exit(
            f"Missing {ENV_FILE}.\n"
            "Create it with ADMIN_/TEACHER_/MANAGER_/STUDENT_ EMAIL and PASSWORD pairs."
        )
    values: dict[str, str] = {}
    for line in ENV_FILE.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, _, value = line.partition("=")
        values[key.strip()] = value.strip()
    return values


def sign_in(page: Page, role: Role, env: dict[str, str]) -> None:
    email = env.get(role.email_env)
    password = env.get(role.password_env)
    if not email or not password:
        raise RuntimeError(f"{role.email_env}/{role.password_env} missing from {ENV_FILE.name}")

    page.goto(f"{BASE_URL}{role.login_path}", wait_until="networkidle")
    # The login forms are bare inputs with Arabic placeholders, so target by
    # type rather than by label text.
    page.locator('input[type="email"], input[name="email"]').first.fill(email)
    page.locator('input[type="password"]').first.fill(password)
    page.get_by_role("button", name="تسجيل الدخول").first.click()
    page.wait_for_url(f"**{role.landing}", timeout=20_000)
    dismiss_onboarding_tour(page)


def dismiss_onboarding_tour(page: Page) -> None:
    """Mark the guided walkthrough as seen for this account.

    A freshly created account gets the 6-step onboarding modal on first login.
    It covers the page and its overlay swallows navigation, so every shot after
    it would be the same dashboard behind a dialog. Marking it seen server-side
    is idempotent and survives the reload, unlike clicking the close button.
    """
    page.evaluate(
        """async () => {
            const token = sessionStorage.getItem('laravel_access_token');
            if (!token) return;
            await fetch('/api/v1/tour/seen', {
                method: 'POST',
                headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' },
            });
        }"""
    )
    page.reload(wait_until="networkidle")


def capture(page: Page, shot: Shot, out_dir: Path) -> str:
    page.goto(f"{BASE_URL}{shot.path}", wait_until="networkidle")
    if shot.wait_for:
        try:
            page.get_by_text(shot.wait_for).first.wait_for(timeout=10_000)
        except PlaywrightTimeout:
            print(f"      ! '{shot.wait_for}' never appeared — capturing anyway")
    page.wait_for_timeout(SETTLE_MS)

    out_dir.mkdir(parents=True, exist_ok=True)
    target = out_dir / f"{shot.slug}.png"
    page.screenshot(path=str(target), full_page=shot.full_page)
    return f"/docs-media/{out_dir.name}/{shot.slug}.png"


def main() -> None:
    wanted = {arg.lower() for arg in sys.argv[1:]}
    env = load_env()
    written: list[str] = []

    with sync_playwright() as playwright:
        browser = playwright.chromium.launch()

        if not wanted or "public" in wanted:
            print("→ public")
            context = browser.new_context(viewport=VIEWPORT, locale="ar-SA")
            page = context.new_page()
            for shot in PUBLIC_SHOTS:
                print(f"    {shot.path}")
                written.append(capture(page, shot, OUTPUT_ROOT / "public"))
            context.close()

        for role in ROLES:
            if wanted and role.key not in wanted:
                continue
            print(f"→ {role.key}")
            # A fresh context per role: the app keeps its token in
            # sessionStorage, so sharing one context would carry a session over.
            context = browser.new_context(viewport=VIEWPORT, locale="ar-SA")
            page = context.new_page()
            try:
                sign_in(page, role, env)
            except Exception as error:  # noqa: BLE001 — report and move on
                print(f"    ! sign-in failed: {error}")
                context.close()
                continue

            for shot in role.shots:
                print(f"    {shot.path}")
                try:
                    written.append(capture(page, shot, OUTPUT_ROOT / role.key))
                except Exception as error:  # noqa: BLE001
                    print(f"      ! failed: {error}")
            context.close()

        browser.close()

    print(f"\n{len(written)} screenshots written under {OUTPUT_ROOT}")
    for url in written:
        print(f"  {url}")


if __name__ == "__main__":
    main()
