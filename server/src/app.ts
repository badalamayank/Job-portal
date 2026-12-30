import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cookieParser from 'cookie-parser';
import express, { type RequestHandler } from 'express';
import { rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import swaggerUi from 'swagger-ui-express';
import { env } from './config/env.js';
import { pool } from './db/pool.js';
import { errorHandler, notFoundHandler } from './http/error-handler.js';
import { buildOpenApi } from './http/openapi.js';
import { buildRouter } from './http/route.js';
import { logger } from './logger.js';
import { routeGroups } from './routes.js';

const CLIENT_DIR = fileURLToPath(new URL('../../client/dist', import.meta.url));

interface Limits { requestsPerMinute: number; failedLogins: number }

const tooMany = (message: string): RequestHandler => (req, res) => {
  res.status(429).json({ error: { code: 'rate_limited', message, requestId: req.id } });
};

export function createApp(limits: Limits = { requestsPerMinute: 300, failedLogins: 10 }) {
  const app = express();
  app.set('trust proxy', env.TRUST_PROXY);
  app.disable('x-powered-by');

  app.use(pinoHttp({
    logger,
    genReqId: (_req, res) => {
      const id = randomUUID();
      res.setHeader('X-Request-Id', id);
      return id;
    },
    // Query strings can hold resume link tokens, so only the path is logged.
    serializers: {
      req: (req: { id: string; method: string; url: string }) => ({ id: req.id, method: req.method, path: req.url.split('?')[0] }),
      res: (res: { statusCode: number }) => ({ statusCode: res.statusCode }),
    },
    autoLogging: { ignore: (req) => req.url?.startsWith('/health') ?? false },
  }));
  app.use(helmet({
    contentSecurityPolicy: { directives: { upgradeInsecureRequests: env.APP_URL.startsWith('https://') ? [] : null } },
    strictTransportSecurity: env.APP_URL.startsWith('https://'),
  }));

  app.get('/health/live', (_req, res) => void res.json({ status: 'ok' }));
  app.get('/health/ready', async (_req, res) => {
    const ready = await pool.query('SELECT 1').then(() => true, () => false);
    res.status(ready ? 200 : 503).json({ status: ready ? 'ok' : 'database_unavailable' });
  });

  const openApi = buildOpenApi(routeGroups);
  app.get('/api/openapi.json', (_req, res) => void res.json(openApi));
  app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(openApi));

  const headers = { standardHeaders: 'draft-8', legacyHeaders: false } as const;
  const general = rateLimit({ ...headers, windowMs: 60_000, limit: limits.requestsPerMinute, handler: tooMany('Too many requests. Wait a minute and try again.') });
  const failures = rateLimit({
    ...headers, windowMs: 15 * 60_000, limit: limits.failedLogins, skipSuccessfulRequests: true,
    handler: tooMany('Too many failed attempts. Try again in 15 minutes.'),
  });
  app.use('/api/v1', general, express.json({ limit: '100kb' }), cookieParser(), buildRouter(Object.values(routeGroups).flat(), failures));
  app.use('/api', notFoundHandler);

  // In production one server delivers both the API and the built React app.
  if (existsSync(CLIENT_DIR)) {
    app.use('/assets', express.static(path.join(CLIENT_DIR, 'assets'), { immutable: true, maxAge: '1y', fallthrough: false }));
    app.use(express.static(CLIENT_DIR, { index: false }));
    app.get('/{*path}', (_req, res) => res.sendFile(path.join(CLIENT_DIR, 'index.html'), { headers: { 'Cache-Control': 'no-cache' } }));
  }

  app.use(errorHandler);
  return app;
}
