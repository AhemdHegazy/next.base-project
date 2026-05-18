import { test, expect } from '@playwright/test'

const ADMIN_EMAIL = process.env.E2E_ADMIN_EMAIL ?? 'admin@bis.sa'
const ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD ?? 'password'

async function loginAdmin(page: import('@playwright/test').Page) {
  await page.goto('/login')
  await page.fill('input[type="email"]', ADMIN_EMAIL)
  await page.fill('input[type="password"]', ADMIN_PASSWORD)
  await page.click('button[type="submit"]')
  await page.waitForURL(/\/admin/, { timeout: 10_000 })
}

test.describe('Admin CRUD', () => {
  test('admin dashboard shows stat cards', async ({ page }) => {
    await loginAdmin(page)
    await page.goto('/admin')
    // Stat cards should render (one per metric)
    await expect(page.locator('.grid .card, .grid [class*="Card"]')).toHaveCount(6, { timeout: 10_000 })
  })

  test('areas page loads and shows table', async ({ page }) => {
    await loginAdmin(page)
    await page.goto('/admin/areas')
    await expect(page.locator('table')).toBeVisible()
  })

  test('can open create area dialog', async ({ page }) => {
    await loginAdmin(page)
    await page.goto('/admin/areas')
    // Click the create button
    await page.click('button:has([data-lucide="plus"]), button:has-text("إنشاء"), button:has-text("Create")')
    await expect(page.locator('[role="dialog"]')).toBeVisible()
    await expect(page.locator('input[name="name_ar"]')).toBeVisible()
  })

  test('admin can navigate all sidebar links', async ({ page }) => {
    await loginAdmin(page)
    const links = [
      '/admin/areas',
      '/admin/departments',
      '/admin/schools',
      '/admin/assignments',
      '/admin/activities',
      '/admin/reports',
    ]
    for (const href of links) {
      await page.goto(href)
      await expect(page.locator('h1')).toBeVisible()
    }
  })
})
