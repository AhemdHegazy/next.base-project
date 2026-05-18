import { test, expect } from '@playwright/test'

test.describe('Authentication', () => {
  test('login page is accessible', async ({ page }) => {
    await page.goto('/login')
    await expect(page).toHaveURL(/login/)
    await expect(page.locator('input[type="email"]')).toBeVisible()
    await expect(page.locator('input[type="password"]')).toBeVisible()
  })

  test('shows error on invalid credentials', async ({ page }) => {
    await page.goto('/login')
    await page.fill('input[type="email"]', 'wrong@example.com')
    await page.fill('input[type="password"]', 'wrongpassword')
    await page.click('button[type="submit"]')
    await expect(page.locator('text=/خطأ|Error|Invalid/i')).toBeVisible({ timeout: 10_000 })
  })

  test('admin login redirects to /admin', async ({ page }) => {
    const adminEmail = process.env.E2E_ADMIN_EMAIL ?? 'admin@bis.sa'
    const adminPassword = process.env.E2E_ADMIN_PASSWORD ?? 'password'
    await page.goto('/login')
    await page.fill('input[type="email"]', adminEmail)
    await page.fill('input[type="password"]', adminPassword)
    await page.click('button[type="submit"]')
    await expect(page).toHaveURL(/\/admin/, { timeout: 10_000 })
  })

  test('unauthenticated access to /admin redirects to /login', async ({ page }) => {
    await page.goto('/admin')
    await expect(page).toHaveURL(/login/)
  })
})
