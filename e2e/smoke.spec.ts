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
