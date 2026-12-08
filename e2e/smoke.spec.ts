import { expect, test } from '@playwright/test'

test('health endpoint responds without secrets', async ({ request }) => {
  const response = await request.get('/api/health')

  expect(response.ok()).toBeTruthy()
  expect(await response.json()).toEqual({ ok: true })
})

test('about page renders publicly', async ({ page }) => {
  await page.goto('/about')

  await expect(page.getByRole('heading', { name: 'About Propcinity' })).toBeVisible()
})

test('FAQ page renders publicly', async ({ page }) => {
  await page.goto('/faq')

  await expect(page.getByRole('heading', { name: 'Frequently Asked Questions' })).toBeVisible()
  await expect(page.getByText('Is Propcinity really free for buyers?')).toBeVisible()
})

test('unknown routes return a 404', async ({ page }) => {
  const response = await page.goto('/definitely-not-a-real-page')

  expect(response?.status()).toBe(404)
})

test('consulting public pages render cleanly', async ({ page }) => {
  for (const path of ['/how-it-works', '/services', '/trust', '/tools', '/advisors', '/start']) {
    const res = await page.goto(path)
    expect(res?.ok()).toBeTruthy()
  }
})

test('shortlist and decision room load without server errors', async ({ page }) => {
  const shortlistRes = await page.goto('/shortlist')
  expect(shortlistRes?.ok()).toBeTruthy()

  const roomRes = await page.goto('/decision-room')
  expect(roomRes?.ok()).toBeTruthy()
})

test('advisor workspace enforces noindex and redirects unauthenticated visitors to login', async ({ page }) => {
  const res = await page.goto('/advisor/cases')
  expect(res?.headers()['x-robots-tag']).toContain('noindex')
  await expect(page).toHaveURL(/\/advisor\/login/)
})
