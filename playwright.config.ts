import { defineConfig, devices } from '@playwright/test'

const PORT = process.env.PLAYWRIGHT_PORT || '3000'
const baseURL = `http://localhost:${PORT}`

/**
 * Browser smoke tests. These run against a real Next.js server and are kept
 * independent of Supabase/Redis so they can run on a clean CI checkout.
 */
export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL,
    trace: 'on-first-retry',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: {
    // The production build is verified by the `check` CI job. Running the dev
    // server here avoids a second full build (and its network dependencies) in
    // the smoke-test job, which previously failed on a clean runner.
    command: `npm run dev -- -p ${PORT}`,
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 240_000,
  },
})
