import { expect, test } from '@playwright/test'

const DEMO_PRODUCTS_BODY = JSON.stringify({
  products: [
    {
      id: 'demo-1',
      bankName: 'Demo Bank A',
      rateByBand: { excellent: 8.35, good: 8.55, fair: 9.0 },
      processingFeePct: 0.5,
      processingFeeMin: 5000,
      processingFeeMax: 25000,
      rateAsOf: '2026-12-01',
    },
    {
      id: 'demo-2',
      bankName: 'Demo Bank B',
      rateByBand: { excellent: 8.5, good: 8.75, fair: 9.25 },
      processingFeePct: 0.25,
      processingFeeMin: 5000,
      processingFeeMax: 20000,
      rateAsOf: '2026-12-01',
    },
  ],
})

test('public /loans advisor desk renders offers and switches workspace tabs', async ({ page }) => {
  test.setTimeout(90_000)
  await page.route('**/api/loan-products', async (route) => {
    await route.fulfill({ status: 200, contentType: 'application/json', body: DEMO_PRODUCTS_BODY })
  })

  await page.goto('/loans')
  await expect(page.getByRole('heading', { name: /Home Loan Advisor Desk/i })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Demo Bank A' })).toBeVisible()
  await expect(page.getByText(/Estimates only/i)).toBeVisible()

  await page.getByRole('tab', { name: /Balance Transfer/i }).click()
  await expect(page.getByRole('heading', { name: /Home Loan Balance Transfer/i })).toBeVisible()

  await page.getByRole('tab', { name: /Sanction & Docs/i }).click()
  await expect(page.getByRole('heading', { name: /Sanction Document Readiness Vault/i })).toBeVisible()
})

test('public /loans calculators and bank compare compute estimates', async ({ page }) => {
  test.setTimeout(120_000)
  await page.route('**/api/loan-products', async (route) => {
    await route.fulfill({ status: 200, contentType: 'application/json', body: DEMO_PRODUCTS_BODY })
  })

  await page.goto('/loans/affordability')
  await page.getByLabel(/Your monthly income/i).fill('200000')
  await page.getByLabel(/Your age/i).fill('32')
  await page.getByLabel(/Savings you can put in/i).fill('2500000')
  await expect(page.getByText(/Estimated affordable home price/i)).toBeVisible()
  await expect(page.getByRole('link', { name: /Browse homes in this budget/i })).toBeVisible()

  await page.goto('/loans/emi-calculator')
  await expect(page.getByText(/Estimated monthly EMI/i)).toBeVisible()
  await expect(page.getByText(/Yearly amortisation schedule/i)).toBeVisible()

  await page.goto('/loans/compare')
  await expect(page.getByText('Demo Bank A')).toBeVisible()
  await expect(page.getByText(/Indicative rates as of 2026-12-01/i)).toBeVisible()
})

test('project page Finance tab renders guest gate or interactive finance plan and handles blocked RERA', async ({
  page,
  request,
}) => {
  const projectsRes = await request.get('/api/projects')
  if (!projectsRes.ok()) test.skip(true, 'Projects API unavailable in standalone smoke environment')

  const projects = (await projectsRes.json()) as Array<{ slug?: string; reraStatus?: string | null }>
  const sample = projects.find((p) => typeof p.slug === 'string' && p.slug.length > 0)
  if (!sample?.slug) {
    test.skip(true, 'No published projects available in database')
    return
  }

  await page.route('**/api/loan-products', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        products: [
          {
            id: 'demo-1',
            bankName: 'Demo Bank A',
            rateByBand: { excellent: 8.35, good: 8.55, fair: 9.0 },
            processingFeePct: 0.5,
            processingFeeMin: 5000,
            processingFeeMax: 25000,
            rateAsOf: '2026-12-01',
          },
          {
            id: 'demo-2',
            bankName: 'Demo Bank B',
            rateByBand: { excellent: 8.5, good: 8.75, fair: 9.25 },
            processingFeePct: 0.25,
            processingFeeMin: 5000,
            processingFeeMax: 20000,
            rateAsOf: '2026-12-01',
          },
        ],
      }),
    })
  })

  await page.goto(`/projects/${sample.slug}#bank-approvals`)

  await expect(page.getByRole('heading', { name: /Home Loan & Finance/i })).toBeVisible()

  const guestGate = page.getByText('Sign up to see your personal finance plan')
  if (await guestGate.isVisible()) {
    await expect(guestGate).toBeVisible()
    return
  }

  await expect(page.getByRole('tab', { name: /Cost & EMI/i })).toBeVisible()
  await page.getByRole('tab', { name: /Eligibility & Plan/i }).click()

  await page.getByLabel(/Your monthly income/i).fill('250000')
  await page.getByLabel(/Your age/i).fill('32')
  await page.getByLabel(/Savings you can put in/i).fill('3000000')

  await expect(page.getByText(/Loan you can get/i)).toBeVisible()
  await expect(page.getByText(/Estimates only/i)).toBeVisible()

  await page.getByRole('tab', { name: /Top Loan Options/i }).click()
  if (sample.reraStatus === 'expired' || sample.reraStatus === 'not_registered') {
    await expect(page.getByText(/Bank offers are hidden because of the blockers above/i)).toBeVisible()
  } else {
    await expect(page.getByText(/Top loan options for/i)).toBeVisible()
  }
})
