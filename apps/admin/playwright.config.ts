import { defineConfig, devices } from '@playwright/test';

const baseURL = 'http://localhost:3100';

/**
 * End-to-end tests against the admin dev server and the local Supabase
 * stack (`pnpm db:start && pnpm db:reset` first, so seed.sql's users exist).
 */
export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL,
    trace: 'on-first-retry'
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: 'pnpm dev',
    url: baseURL,
    reuseExistingServer: true,
    timeout: 120_000
  }
});
