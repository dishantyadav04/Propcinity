import { expect, test } from '@playwright/test'

test('explore page renders publicly without uncaught page errors', async ({ page }) => {
  const pageErrors: string[] = []
  page.on('pageerror', (err) => pageErrors.push(err.message))

  const response = await page.goto('/explore')
  expect(response?.ok()).toBeTruthy()
  await expect(page.locator('main')).toBeVisible()
  expect(pageErrors).toEqual([])
})

test('compare page renders publicly without uncaught page errors', async ({ page }) => {
  const pageErrors: string[] = []
  page.on('pageerror', (err) => pageErrors.push(err.message))

  const response = await page.goto('/compare')
  expect(response?.ok()).toBeTruthy()
  await expect(page.locator('main')).toBeVisible()
  expect(pageErrors).toEqual([])
})

test('public domain hides admin UI and API with 404', async ({ request }) => {
  const uiRes = await request.get('/admin')
  expect(uiRes.status()).toBe(404)

  const apiRes = await request.get('/api/admin/counts')
  expect(apiRes.status()).toBe(404)
})

test('admin host enforces auth redirect and renders per-admin login without break-glass option', async ({ request }) => {
  const adminHost = `admin.localhost:${process.env.PLAYWRIGHT_PORT || '3000'}`

  const unauthRoot = await request.get('/', {
    headers: { host: adminHost },
    maxRedirects: 0,
  })
  expect([302, 307, 308]).toContain(unauthRoot.status())
  expect(unauthRoot.headers()['location']).toContain('/login')

  const loginRes = await request.get('/login', {
    headers: { host: adminHost },
  })
  expect(loginRes.status()).toBe(200)
  const html = await loginRes.text()
  expect(html).toContain('Admin console')
  expect(html.toLowerCase()).not.toContain('break-glass')
  expect(html.toLowerCase()).not.toContain('master password')
})
