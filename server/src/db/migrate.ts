import { fileURLToPath } from 'node:url';
import { runner } from 'node-pg-migrate';
import { requireEnv } from '../config/require-env.js';

const dir = fileURLToPath(new URL('../../migrations', import.meta.url));

export async function migrate(databaseUrl: string, direction: 'up' | 'down', count?: number) {
  return runner({
    databaseUrl,
    dir,
    direction,
    count: count ?? (direction === 'up' ? Infinity : 1),
    migrationsTable: 'schema_migrations',
    log: () => {},
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const direction = process.argv[2] === 'down' ? 'down' : 'up';
  const done = await migrate(requireEnv('DATABASE_URL'), direction);
  console.log(done.length ? `${direction}: ${done.map((m) => m.name).join(', ')}` : 'Nothing to do.');
}
