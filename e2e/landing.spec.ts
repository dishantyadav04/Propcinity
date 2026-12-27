import { expect, test } from '@playwright/test'

test('landing page renders four-floor interactive building, advisor sheet, and zero Match % copy', async ({ page }) => {
  test.setTimeout(90_000)
  await page.goto('/')

  // Hero headline and primary/secondary actions
  await expect(
    page.getByRole('heading', { level: 1, name: /From shortlist to keys, with one advisor beside you\./i }),
  ).toBeVisible()
  await expect(page.getByRole('button', { name: 'Talk to an advisor' }).first()).toBeVisible()
  await expect(page.getByRole('link', { name: 'Explore projects' }).first()).toHaveAttribute('href', '/explore')

  // Interactive 4-floor building works via keyboard and updates tabpanel
  const chooseTab = page.getByRole('tab', { name: /Choose/i })
  const financeTab = page.getByRole('tab', { name: /Finance/i })
  const possessionTab = page.getByRole('tab', { name: /Possession/i })

  await expect(chooseTab).toHaveAttribute('aria-selected', 'true')
  await chooseTab.focus()
  await page.keyboard.press('ArrowUp')
  await expect(financeTab).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByRole('heading', { name: /Stage 2: Finance/i })).toBeVisible()

  await page.keyboard.press('Home')
  await expect(possessionTab).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByRole('heading', { name: /Stage 4: Possession/i })).toBeVisible()

  // Verify no Match % appears anywhere in visible page text or metadata description
  const pageText = await page.locator('body').innerText()
  expect(pageText).not.toMatch(/Match\s*%/i)
  const metaDescription = await page.locator('meta[name="description"]').getAttribute('content')
  expect(metaDescription ?? '').not.toMatch(/Match\s*%/i)

  // "Talk to an advisor" opens the existing CallbackRequestSheet
  await page.getByRole('button', { name: 'Talk to an advisor' }).first().click()
  await expect(page.getByRole('dialog')).toBeVisible()
})

test('landing page works at 360px width in light and dark themes with no horizontal scroll', async ({ page }) => {
  test.setTimeout(90_000)
  await page.setViewportSize({ width: 360, height: 800 })
  await page.goto('/')

  await expect(
    page.getByRole('heading', { level: 1, name: /From shortlist to keys, with one advisor beside you\./i }),
  ).toBeVisible()

  const lightOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth + 1,
  )
  expect(lightOverflow).toBe(false)

  // Switch to dark theme and confirm no horizontal overflow
  await page.evaluate(() => {
    document.documentElement.classList.add('dark')
    document.documentElement.setAttribute('data-theme', 'dark')
  })

  const darkOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth + 1,
  )
  expect(darkOverflow).toBe(false)
})
