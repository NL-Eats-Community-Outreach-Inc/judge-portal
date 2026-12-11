
import { defineConfig, devices } from '@playwright/test';
import dotenv from 'dotenv';

dotenv.config({ path: ['.env.local', '.env'] });

export default defineConfig({
  testDir: './tests/e2e',
  globalSetup: './tests/e2e/global-setup.ts',
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: 1,
  timeout: 90_000,
  expect: { timeout: 10_000 },
  reporter: process.env.CI
    ? [['html', { open: 'never' }], ['github']]
    : 'html',

  use: {
    baseURL: process.env.BASE_URL ?? 'http://localhost:3000',
    trace: 'on-first-retry',
    navigationTimeout: 30_000,
  },

  projects: [
    // Existing non-classroom tests.
    {
      name: 'chromium',
      testIgnore: /classroom\//,
      use: { ...devices['Desktop Chrome'] },
    },

    // TEACHER: UI setup -> teacher tests -> cleanup.
    {
      name: 'classroom-teacher-setup',
      testMatch: /classroom\/teacher\/setup\.spec\.ts/,
      teardown: 'classroom-teacher-cleanup',
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'classroom-teacher-cleanup',
      testMatch: /classroom\/teacher\/delete-and-verify\.spec\.ts/,
      use: { ...devices['Desktop Chrome'] },
    },

    // LEARNER: backend setup -> learner tests -> cleanup.
    {
      name: 'classroom-learner-setup',
      testMatch: /classroom\/learner\/setup\/seed-course\.setup\.ts/,
      teardown: 'classroom-learner-cleanup',
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'classroom-learner',
      testMatch: /classroom\/(learner|navigation)\/.*\.spec\.ts/,
      dependencies: ['classroom-learner-setup'],
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'classroom-learner-cleanup',
      testMatch: /classroom\/learner\/setup\/cleanup\.spec\.ts/,
      use: { ...devices['Desktop Chrome'] },
    },
  ],
});
