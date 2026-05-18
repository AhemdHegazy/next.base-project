import { test, expect } from '@playwright/test'

const TEACHER_EMAIL = process.env.E2E_TEACHER_EMAIL ?? 'teacher@bis.sa'
const TEACHER_PASSWORD = process.env.E2E_TEACHER_PASSWORD ?? 'password'

async function loginTeacher(page: import('@playwright/test').Page) {
  await page.goto('/login')
  await page.fill('input[type="email"]', TEACHER_EMAIL)
  await page.fill('input[type="password"]', TEACHER_PASSWORD)
  await page.click('button[type="submit"]')
  await page.waitForURL(/\/teacher/, { timeout: 10_000 })
}

test.describe('Teacher Grade Entry', () => {
  test('teacher lands on /teacher after login', async ({ page }) => {
    await loginTeacher(page)
    await expect(page).toHaveURL(/\/teacher$/)
  })

  test('students page shows table', async ({ page }) => {
    await loginTeacher(page)
    await page.goto('/teacher/students')
    await expect(page.locator('table')).toBeVisible()
  })

  test('journey page shows student select', async ({ page }) => {
    await loginTeacher(page)
    await page.goto('/teacher/journey')
    await expect(page.locator('h1')).toBeVisible()
    // Select dropdown should exist
    await expect(page.locator('[role="combobox"]')).toBeVisible()
  })

  test('reports page loads', async ({ page }) => {
    await loginTeacher(page)
    await page.goto('/teacher/reports')
    await expect(page.locator('h1')).toBeVisible()
  })
})
