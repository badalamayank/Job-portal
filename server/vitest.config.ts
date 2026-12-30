import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { defineConfig } from 'vitest/config';

if (existsSync('.env')) process.loadEnvFile('.env');

export default defineConfig({
  test: {
    globalSetup: './tests/global-setup.ts',
    include: ['tests/**/*.test.ts'],
    fileParallelism: false, // the files share one database
    env: {
      NODE_ENV: 'test',
      // The app under test only ever sees the test database.
      DATABASE_URL: process.env.TEST_DATABASE_URL ?? '',
      JWT_SECRET: 'test-secret-test-secret-test-secret',
      STORAGE_DIR: path.join(tmpdir(), 'job-portal-test-storage'),
      LOG_LEVEL: 'silent',
      SMTP_URL: '',
    },
  },
});
