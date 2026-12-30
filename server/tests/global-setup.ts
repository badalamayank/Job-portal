import pg from 'pg';
import { requireEnv } from '../src/config/require-env.js';
import { migrate } from '../src/db/migrate.js';

// Rebuilds the test database, which also proves every migration runs down and up.
export default async function setup() {
  const url = requireEnv('TEST_DATABASE_URL');
  if (!new URL(url).pathname.endsWith('_test')) {
    throw new Error('TEST_DATABASE_URL must name a database ending in "_test".');
  }
  await migrate(url, 'up');
  await migrate(url, 'down', Infinity);

  const client = new pg.Client({ connectionString: url });
  await client.connect();
  const { rows } = await client.query(
    `SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> 'schema_migrations'`,
  );
  await client.end();
  if (rows.length) throw new Error(`Rollback left tables behind: ${rows.map((r) => r.tablename).join(', ')}`);

  await migrate(url, 'up');
}
