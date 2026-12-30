import { z } from 'zod';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  DATABASE_URL: z.string().min(1),
  PORT: z.coerce.number().int().default(4000),
  APP_URL: z.url().default('http://localhost:5173'),
  JWT_SECRET: z.string().min(32, 'must be at least 32 characters. Run "npm run setup".'),
  SMTP_URL: z.string().optional(),
  MAIL_FROM: z.string().default('Openings <no-reply@example.com>'),
  STORAGE_DIR: z.string().default('./storage'),
  // Number of reverse proxies in front of the app, so rate limits see the real client IP.
  TRUST_PROXY: z.coerce.number().int().default(0),
  LOG_LEVEL: z.string().default('info'),
});

function load() {
  const result = schema.safeParse(process.env);
  if (result.success) return result.data;
  const problems = result.error.issues.map((i) => `  ${i.path.join('.')}: ${i.message}`).join('\n');
  throw new Error(`Invalid settings. Check server/.env:\n${problems}`);
}

export const env = load();
export const isProduction = env.NODE_ENV === 'production';
