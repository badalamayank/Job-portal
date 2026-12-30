import { createApp } from './app.js';
import { env } from './config/env.js';
import { pool } from './db/pool.js';
import { startQueue, stopQueue } from './jobs/queue.js';
import { logger } from './logger.js';

await startQueue({ work: true });
const server = createApp().listen(env.PORT, (error) => {
  if (error) throw error;
  logger.info(`API ready on http://localhost:${env.PORT} (docs at /api/docs)`);
});

let stopping = false;
async function shutdown(signal: string) {
  if (stopping) return;
  stopping = true;
  logger.info({ signal }, 'Shutting down');
  setTimeout(() => process.exit(1), 10_000).unref();
  // Finish requests in progress, then background jobs, then the database.
  await new Promise((resolve) => server.close(resolve));
  await stopQueue();
  await pool.end();
  process.exit(0);
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
