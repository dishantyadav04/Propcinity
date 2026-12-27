import { expect, test } from '@playwright/test'

const MATCH_RESPONSE = {
  defaultSort: 'apr_asc',
  borrowerFee: 0,
  matched: [
    {
      productId: '11111111-1111-4111-8111-111111111111',
      bankName: 'Alpha Bank',
      category: 'psu',
      ratePct: 8.5,
      aprPct: 8.56,
      emi: 43_391,
      processingFee: 11_800,
      tenureMonths: 240,
      penalCharges: '2% p.a. on overdue EMI',
      kfsUrl: 'https://alpha.example/kfs.pdf',
      sourceUrl: 'https://alpha.example/rates',
      rateAsOf: '2026-12-15',
      matchReasons: ['Credit band (good) eligible', 'Within 80% LTV cap'],
    },
    {
      productId: '22222222-2222-4222-8222-222222222222',
      bankName: 'Beta Bank',
      category: 'private',
      ratePct: 8.45,
      aprPct: 8.71,
      emi: 43_234,
      processingFee: 59_000,
      tenureMonths: 240,
      penalCharges: '24% p.a. on overdue principal',
      kfsUrl: 'https://beta.example/kfs.pdf',
      sourceUrl: 'https://beta.example/rates',
      rateAsOf: '2026-12-15',
      matchReasons: ['Credit band (good) eligible', 'Within 80% LTV cap'],
    },
  ],
  unmatched: [
    { bankName: 'Gamma HFC', reason: 'Income is below the lender minimum' },
  ],
}

const SUBMITTED_APPLICATION = {
  id: '33333333-3333-4333-8333-333333333333',
  bankName: 'Alpha Bank',
  productId: '11111111-1111-4111-8111-111111111111',
  amount: 5_000_000,
  propertyPrice: 6_500_000,
  tenureYears: 20,
  ratePct: 8.5,
  aprPct: 8.56,
  emi: 43_391,
  processingFee: 11_800,
  rateAsOf: '2026-12-15',
  status: 'under_review',
  consentVersion: '2026-12-v1',
  consentAt: '2026-12-27T06:10:00Z',
  createdAt: '2026-12-27T06:10:00Z',
  updatedAt: '2026-12-27T06:15:00Z',
  events: [
    {
      id: 'ev-1',
      status: 'submitted',
      note: 'Application submitted with verified mobile number and borrower consent.',
      createdAt: '2026-12-27T06:10:00Z',
    },
    {
      id: 'ev-2',
      status: 'under_review',
      note: 'Income profile received for review.',
      createdAt: '2026-12-27T06:15:00Z',
    },
  ],
}

test('check offers, compare side by side, and complete 4-step apply flow', async ({ page }) => {
  test.setTimeout(90_000)

  await page.route('**/api/loans/match', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(MATCH_RESPONSE),
    })
  })
  await page.route('**/api/loans/otp/send', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ sent: true }),
    })
  })
  await page.route('**/api/loans/otp/verify', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ verified: true }),
    })
  })
  await page.route('**/api/loans/applications', async (route) => {
    await route.fulfill({
      status: 201,
      contentType: 'application/json',
      body: JSON.stringify({ application: SUBMITTED_APPLICATION }),
    })
  })

  await page.goto('/loans/apply')

  // Offers loaded sorted by APR with unmatched lender listed separately
  await expect(page.getByText(/Sorted by lowest APR by default/i)).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Alpha Bank' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Beta Bank' })).toBeVisible()
  await expect(page.getByText('Gamma HFC')).toBeVisible()
  await expect(page.getByText(/Income is below the lender minimum/i)).toBeVisible()

  // Compare 2 offers side by side
  const compareButtons = page.getByRole('button', { name: /^Compare$/i })
  await compareButtons.nth(0).click()
  await compareButtons.nth(0).click()
  await expect(page.getByRole('heading', { name: /Side-by-side comparison/i })).toBeVisible()

  // Walk through 4-step wizard
  await page.getByRole('button', { name: /^Continue$/i }).click() // Step 1 -> 2
  await page.getByRole('button', { name: /^Continue$/i }).click() // Step 2 -> 3
  await page.getByRole('button', { name: /^Continue$/i }).click() // Step 3 -> 4

  // Verify consent checkbox starts unticked and submit button is disabled
  const consentCheckbox = page.locator('#wizard-consent')
  await expect(consentCheckbox).not.toBeChecked()
  const submitBtn = page.getByRole('button', { name: /Submit application/i })
  await expect(submitBtn).toBeDisabled()

  // Fill name + phone, verify OTP, tick consent, submit
  await page.locator('#wizard-full-name').fill('Asha Rao')
  await page.locator('#wizard-phone').fill('9876543210')
  await page.getByRole('button', { name: /Send OTP/i }).click()
  await page.locator('#wizard-otp').fill('123456')
  await page.getByRole('button', { name: /Verify OTP/i }).click()
  await expect(page.getByText(/Mobile number verified via OTP/i)).toBeVisible()

  await consentCheckbox.check()
  await expect(submitBtn).toBeEnabled()
  await submitBtn.click()

  await expect(page.getByRole('heading', { name: /Application submitted/i })).toBeVisible()
  await expect(page.getByRole('link', { name: /Track application status/i })).toBeVisible()
})

test('track applications renders stages, timeline, checklist, and fits 360px viewport', async ({ page }) => {
  test.setTimeout(90_000)
  await page.setViewportSize({ width: 360, height: 800 })

  await page.route('**/api/loans/applications', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ applications: [SUBMITTED_APPLICATION] }),
    })
  })

  await page.goto('/loans/applications')
  await expect(page.getByRole('heading', { name: 'Alpha Bank' })).toBeVisible()
  await expect(page.getByText(/Income profile received for review/i)).toBeVisible()
  await expect(page.getByRole('heading', { name: /Document upload checklist/i })).toBeVisible()

  // Assert no horizontal document overflow at 360px
  const hasOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth + 1,
  )
  expect(hasOverflow).toBe(false)

  // Also check 360px layout on /loans/apply
  await page.route('**/api/loans/match', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(MATCH_RESPONSE),
    })
  })
  await page.goto('/loans/apply')
  await expect(page.getByRole('heading', { name: 'Alpha Bank' })).toBeVisible()
  const applyOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth + 1,
  )
  expect(applyOverflow).toBe(false)
})
