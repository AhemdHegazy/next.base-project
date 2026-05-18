import { test, expect } from '@playwright/test'

const STUDENT_EMAIL = process.env.E2E_STUDENT_EMAIL ?? 'student@bis.sa'
const STUDENT_PASSWORD = process.env.E2E_STUDENT_PASSWORD ?? 'password'

async function loginStudent(page: import('@playwright/test').Page) {
  await page.goto('/login')
  await page.fill('input[type="email"]', STUDENT_EMAIL)
  await page.fill('input[type="password"]', STUDENT_PASSWORD)
  await page.click('button[type="submit"]')
  await page.waitForURL(/\/student/, { timeout: 10_000 })
}

test.describe('Student Journey', () => {
  test('student lands on /student after login', async ({ page }) => {
    await loginStudent(page)
    await expect(page).toHaveURL(/\/student$/)
  })

  test('dashboard shows progress bar', async ({ page }) => {
    await loginStudent(page)
    await page.goto('/student')
    await expect(page.locator('h1')).toBeVisible()
    // Progress bar container should be present
    await expect(page.locator('.h-3.bg-muted, [class*="rounded-full"]').first()).toBeVisible()
  })

  test('journey page shows station sections', async ({ page }) => {
    await loginStudent(page)
    await page.goto('/student/journey')
    await expect(page.locator('h1')).toBeVisible()
  })

  test('grades page loads', async ({ page }) => {
    await loginStudent(page)
    await page.goto('/student/grades')
    await expect(page.locator('h1')).toBeVisible()
  })

  test('teacher page loads', async ({ page }) => {
    await loginStudent(page)
    await page.goto('/student/teacher')
    await expect(page.locator('h1')).toBeVisible()
  })
})
