import { existsSync } from 'node:fs';
import { defineConfig, devices } from '@playwright/test';

if (existsSync('server/.env')) process.loadEnvFile('server/.env');
const PORT = '4100';
const url = `http://localhost:${PORT}`;

// Set E2E_CHANNEL=chrome to use your installed Chrome instead of downloading a browser.
// Runs the production build against the test database, so your development data is untouched.
export default defineConfig({
  testDir: 'e2e',
  retries: process.env.CI ? 1 : 0,
  use: { baseURL: url, trace: 'retain-on-failure', ...devices['Desktop Chrome'], channel: process.env.E2E_CHANNEL },
  webServer: {
    command: 'node server/dist/db/migrate.js up && node server/dist/server.js',
    url: `${url}/health/ready`,
    env: {
      DATABASE_URL: process.env.TEST_DATABASE_URL ?? '',
      JWT_SECRET: 'e2e-secret-e2e-secret-e2e-secret-e2e',
      PORT, APP_URL: url, SMTP_URL: '', STORAGE_DIR: './test-results/storage',
    },
  },
});
