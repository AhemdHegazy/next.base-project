/**
 * capture.mjs — auto-capture every Rigid ERP docs screenshot with Playwright.
 *
 * Run this on a machine that can reach the running app (i.e. your dev box where
 * http://localhost:8080 works). It logs in as each role, walks each screen and
 * inner tab, and saves each capture under screenshots/<theme>/… (dark or light,
 * chosen by the THEME env var). Run it once per theme; the docs show the matching
 * copy for the active theme. File names match exactly what the docs reference.
 *
 * ── Setup (once) ────────────────────────────────────────────────────────────
 *   npm i -D playwright
 *   npx playwright install chromium
 *
 * ── Run ─────────────────────────────────────────────────────────────────────
 *   # Capture BOTH themes — run once each (works in PowerShell, CMD, and bash):
 *   node docs-kit/screenshots/capture.mjs dark    # -> screenshots/dark/
 *   node docs-kit/screenshots/capture.mjs light   # -> screenshots/light/
 *
 *   # options:
 *   node docs-kit/screenshots/capture.mjs dark http://localhost:5173   # custom port/URL
 *   node docs-kit/screenshots/capture.mjs dark --headed                # watch it run
 *
 *   # (PowerShell env-var form also works:  $env:THEME="dark"; node docs-kit/screenshots/capture.mjs )
 *
 * Prints a summary at the end. A few interactive shots (task view toggles,
 * salary slip) depend on selectors that may differ slightly in your build — if
 * any show up under "Failed", grab those by hand (see screenshots/MANIFEST.md).
 */

import { chromium } from 'playwright';
import { fileURLToPath } from 'url';
import path from 'path';
import fs from 'fs';

// Args work in EVERY shell (PowerShell, CMD, bash):
//   node capture.mjs <dark|light> [baseUrl] [--headed]
// Env vars (THEME / BASE_URL / HEADED / REGD_PASSWORD) still work too.
const _args = process.argv.slice(2);
const _pos = _args.filter((a) => !a.startsWith('--'));
const _flags = _args.filter((a) => a.startsWith('--'));
const THEME = ((_pos[0] || process.env.THEME || 'dark').toLowerCase() === 'light') ? 'light' : 'dark';
const BASE = (_pos[1] || process.env.BASE_URL || 'http://localhost:8080').replace(/\/$/, '');
const PASSWORD = process.env.REGD_PASSWORD || 'password';
const HEADED = _flags.includes('--headed') || process.env.HEADED === '1';
const OUT = path.dirname(fileURLToPath(import.meta.url));
const VIEWPORT = { width: 1440, height: 900 };

const results = [];

async function shot(page, rel, full = true) {
  const file = path.join(OUT, THEME, rel); // e.g. screenshots/dark/admin/dashboard.png
  fs.mkdirSync(path.dirname(file), { recursive: true });
  try {
    await page.waitForTimeout(500);
    await page.screenshot({ path: file, fullPage: full });
    results.push(['ok', rel]);
    console.log('  ✓', rel);
  } catch (e) {
    results.push(['fail', rel, e.message]);
    console.log('  ✗', rel, '-', e.message.split('\n')[0]);
  }
}

async function go(page, urlPath) {
  await page.goto(BASE + urlPath, { waitUntil: 'domcontentloaded' });
  await page.waitForLoadState('networkidle').catch(() => {});
  await page.waitForTimeout(1500);
}

// Click a Radix/shadcn tab (role="tab") or fall back to exact visible text.
// Returns true only if a tab was actually clicked, so callers can skip the shot.
async function tab(page, name) {
  try {
    await page.getByRole('tab', { name, exact: false }).first().click({ timeout: 4000 });
  } catch {
    try {
      await page.getByText(name, { exact: true }).first().click({ timeout: 4000 });
    } catch {
      console.log('  !', 'tab not found:', name);
      return false;
    }
  }
  await page.waitForTimeout(1000);
  return true;
}

async function openByText(page, text) {
  await page.getByText(text, { exact: false }).first().click({ timeout: 8000 });
  await page.waitForLoadState('networkidle').catch(() => {});
  await page.waitForTimeout(1400);
}

// Icon-only view toggles have no text; try a few accessible-name / aria-label guesses.
async function clickToggle(page, names) {
  for (const n of names) {
    try {
      await page.getByRole('button', { name: new RegExp(n, 'i') }).first().click({ timeout: 1500 });
      await page.waitForTimeout(900);
      return true;
    } catch {}
    try {
      await page.locator(`[aria-label*="${n}" i]`).first().click({ timeout: 1500 });
      await page.waitForTimeout(900);
      return true;
    } catch {}
  }
  console.log('  !', 'toggle not found:', names[0]);
  return false;
}

async function login(page, kind, email) {
  await page.goto(BASE + (kind === 'admin' ? '/admin/login' : '/auth'), { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(900);
  await page.locator('input[type="email"]').first().fill(email);
  await page.locator('input[type="password"]').first().fill(PASSWORD);
  const submit = page.locator('button[type="submit"]');
  if (await submit.count().catch(() => 0)) await submit.first().click();
  else await page.getByRole('button', { name: /sign in/i }).last().click();
  await page.waitForLoadState('networkidle').catch(() => {});
  await page.waitForTimeout(2800);
}

async function withRole(browser, label, fn) {
  console.log(`\n[${label}]  (theme: ${THEME})`);
  const ctx = await browser.newContext({
    viewport: VIEWPORT,
    deviceScaleFactor: 1,
    colorScheme: THEME, // OS-level preference; the app's "system" mode resolves to this
  });
  // Force the app's own theme too, before any page script runs — the inline
  // theme script in index.html reads this localStorage key synchronously on load,
  // so there is no flash of the wrong theme.
  await ctx.addInitScript((theme) => {
    try { localStorage.setItem('regd-theme', JSON.stringify({ mode: theme, accent: 'teal' })); } catch {}
  }, THEME);
  ctx.setDefaultTimeout(15000);
  const page = await ctx.newPage();
  try { await fn(page); } catch (e) { console.log('  block error:', e.message.split('\n')[0]); }
  await ctx.close();
}

const browser = await chromium.launch({ headless: !HEADED });

// ── Shared login pages (no auth) ────────────────────────────────────────────
await withRole(browser, 'shared', async (page) => {
  await go(page, '/admin/login'); await shot(page, 'shared/admin-login.png', false);
  await go(page, '/auth');        await shot(page, 'shared/staff-login.png', false);
});

// ── Admin ───────────────────────────────────────────────────────────────────
await withRole(browser, 'admin', async (page) => {
  await login(page, 'admin', 'admin@regd.local');

  await go(page, '/admin');                        await shot(page, 'admin/dashboard.png');
  await go(page, '/admin/employees');              await shot(page, 'admin/employees-list.png');
  await go(page, '/admin/projects');               await shot(page, 'admin/projects-list.png');
  await go(page, '/admin/clients');                await shot(page, 'admin/clients-list.png');
  await go(page, '/admin/timesheets');             await shot(page, 'admin/timesheets-review.png');
  await go(page, '/admin/timesheets/summary');     await shot(page, 'admin/monthly-summary.png');
  await go(page, '/admin/reports/time-tracking');  await shot(page, 'admin/report-time-tracking.png');
  await go(page, '/admin/reports/invoicing');      await shot(page, 'admin/report-invoicing.png');
  await go(page, '/admin/settings/modules');       await shot(page, 'admin/settings-modules.png');
  await go(page, '/admin/settings/work-rules');    await shot(page, 'admin/settings-work-rules.png');

  // Tasks board + views
  await go(page, '/admin/tasks');                  await shot(page, 'admin/tasks-board.png');
  if (await clickToggle(page, ['list', 'List']))          await shot(page, 'admin/tasks-list.png');
  if (await clickToggle(page, ['people', 'person', 'By'])) await shot(page, 'admin/tasks-people.png');

  // Task detail drawer (viewport shots, not full-page)
  await go(page, '/admin/tasks');
  try {
    await page.getByText('Kick-off & scope freeze', { exact: false }).first().click({ timeout: 8000 });
    await page.waitForTimeout(1000);
    if (await tab(page, 'Details'))  await shot(page, 'admin/task-detail-details.png', false);
    if (await tab(page, 'RACI'))     await shot(page, 'admin/task-detail-raci.png', false);
    // The RACI tab now leads with the chain stepper (R -> A -> C -> I, skipped
    // roles struck through). Same tab, framed on the stepper.
    if (await tab(page, 'RACI'))     await shot(page, 'admin/tasks-raci-chain.png', false);
    if (await tab(page, 'Hours'))    await shot(page, 'admin/task-detail-hours.png', false);
    if (await tab(page, 'Comments')) await shot(page, 'admin/task-detail-comments.png', false);
    if (await tab(page, 'Files'))    await shot(page, 'admin/task-detail-files.png', false);
  } catch (e) { console.log('  ! task drawer:', e.message.split('\n')[0]); }

  // Project detail tabs
  await go(page, '/admin/projects');
  try {
    await openByText(page, 'DEMO — Near Margin');
    if (await tab(page, 'Overview')) await shot(page, 'admin/project-overview.png');
    if (await tab(page, 'Files'))    await shot(page, 'admin/project-files.png');
    if (await tab(page, 'Payments')) await shot(page, 'admin/project-payments.png');
    if (await tab(page, 'Hours'))    await shot(page, 'admin/project-hours.png');
    if (await tab(page, 'Tasks'))    await shot(page, 'admin/project-tasks.png');
    if (await tab(page, 'Invoices')) await shot(page, 'admin/project-invoices.png');
  } catch (e) { console.log('  ! project detail:', e.message.split('\n')[0]); }

  // Employee detail tabs
  await go(page, '/admin/employees');
  try {
    await openByText(page, 'Omar Khaled');
    if (await tab(page, 'Information')) await shot(page, 'admin/employee-information.png');
    if (await tab(page, 'Projects'))   await shot(page, 'admin/employee-projects.png');
    if (await tab(page, 'Tasks'))      await shot(page, 'admin/employee-tasks.png');
    if (await tab(page, 'Timesheets')) await shot(page, 'admin/employee-timesheets.png');
    if (await tab(page, 'Salary'))     await shot(page, 'admin/employee-salary.png');
  } catch (e) { console.log('  ! employee detail:', e.message.split('\n')[0]); }

  // Payroll: periods → period detail tabs → one salary slip
  await go(page, '/admin/payroll');                await shot(page, 'admin/payroll-periods.png');
  try {
    await page.locator('table tbody tr').first().click({ timeout: 8000 });
    await page.waitForLoadState('networkidle').catch(() => {});
    await page.waitForTimeout(1600);
    await shot(page, 'admin/payroll-period-detail.png');   // Employees tab (default)
    if (await tab(page, 'Projects')) await shot(page, 'admin/payroll-projects.png');
    if (await tab(page, 'Clients'))  await shot(page, 'admin/payroll-clients.png');
    if (await tab(page, 'Charts'))   await shot(page, 'admin/payroll-charts.png');
    await tab(page, 'Employees');
    await page.locator('table tbody tr').first().locator('button, a').first().click({ timeout: 6000 });
    await page.waitForLoadState('networkidle').catch(() => {});
    await page.waitForTimeout(1600);
    await shot(page, 'admin/salary-slip.png');
  } catch (e) { console.log('  ! payroll detail/slip:', e.message.split('\n')[0]); }
});

// ── Engineer ──────────────────────────────────────────────────────────────
await withRole(browser, 'engineer', async (page) => {
  await login(page, 'staff', 'engineer@regd.local');
  await go(page, '/me');          await shot(page, 'engineer/profile.png');
  await go(page, '/timesheets');  await shot(page, 'engineer/timesheets-list.png');
  try {
    await page.getByRole('button', { name: /open this week/i }).first().click({ timeout: 8000 });
    await page.waitForLoadState('networkidle').catch(() => {});
    await page.waitForTimeout(1600);
    await shot(page, 'engineer/timesheet-grid.png');
  } catch (e) { console.log('  ! timesheet grid:', e.message.split('\n')[0]); }
  await go(page, '/tasks');       await shot(page, 'engineer/tasks-board.png');
  // Notification bell, now present for engineers too. Opened so the dropdown
  // (and its mute toggle) is in frame.
  try {
    await page.getByRole('button', { name: /notification/i }).first().click({ timeout: 3000 });
    await page.waitForTimeout(500);
    await shot(page, 'engineer/notification-bell.png', false);
  } catch (e) { console.log('  ! notification bell:', e.message.split('\n')[0]); }
});

// ── Manager ───────────────────────────────────────────────────────────────
await withRole(browser, 'manager', async (page) => {
  await login(page, 'staff', 'manager@regd.local');
  await go(page, '/manager');                       await shot(page, 'manager/profile.png');
  await go(page, '/manager/dashboard');             await shot(page, 'manager/dashboard.png');
  await go(page, '/manager/timesheets');            await shot(page, 'manager/timesheets-review.png');
  await go(page, '/manager/tasks');                 await shot(page, 'manager/tasks-board.png');
  await go(page, '/manager/projects');              await shot(page, 'manager/projects.png');
  await go(page, '/manager/reports/time-tracking'); await shot(page, 'manager/report-time-tracking.png');
});

// ── Accountant ──────────────────────────────────────────────────────────────
await withRole(browser, 'accountant', async (page) => {
  await login(page, 'staff', 'accountant@regd.local');
  await go(page, '/accountant');          await shot(page, 'accountant/dashboard.png');
  await go(page, '/accountant/payroll');  await shot(page, 'accountant/payroll.png');
  await go(page, '/accountant/projects'); await shot(page, 'accountant/projects.png');
  try {
    await page.getByText('Invoicing Reporting', { exact: false }).first().click({ timeout: 8000 });
    await page.waitForLoadState('networkidle').catch(() => {});
    await page.waitForTimeout(1600);
    await shot(page, 'accountant/invoicing-reporting.png');
  } catch (e) { console.log('  ! invoicing reporting:', e.message.split('\n')[0]); }
});

await browser.close();

// ── Summary ─────────────────────────────────────────────────────────────────
const ok = results.filter((r) => r[0] === 'ok');
const failed = results.filter((r) => r[0] === 'fail');
console.log(`\n── Done: ${ok.length}/${results.length} screenshots saved ──`);
if (failed.length) {
  console.log('Failed (capture these manually per MANIFEST.md):');
  failed.forEach((f) => console.log('  -', f[1]));
  process.exitCode = 1;
}
