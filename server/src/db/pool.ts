import pg from 'pg';
import { env } from '../config/env.js';
import { logger } from '../logger.js';

const { TIMESTAMPTZ } = pg.types.builtins;

export const pool = new pg.Pool({
  connectionString: env.DATABASE_URL,
  max: 10,
  types: {
    // Timestamps leave the database as ISO strings, the same shape the API returns.
    getTypeParser: ((oid: number, format?: 'text' | 'binary') =>
      oid === TIMESTAMPTZ
        ? (value: string) => new Date(value).toISOString()
        : pg.types.getTypeParser(oid, format as 'text')) as typeof pg.types.getTypeParser,
  },
});
pool.on('error', (err) => logger.error({ err }, 'Idle database connection failed'));

/** The pool, or one connection inside a transaction. Repositories accept either. */
export type Db = Pick<pg.PoolClient, 'query'>;

export async function many<T>(db: Db, sql: string, params: unknown[] = []): Promise<T[]> {
  return (await db.query(sql, params)).rows as T[];
}

export async function maybeOne<T>(db: Db, sql: string, params: unknown[] = []): Promise<T | undefined> {
  return (await many<T>(db, sql, params))[0];
}

export async function one<T>(db: Db, sql: string, params: unknown[] = []): Promise<T> {
  const row = await maybeOne<T>(db, sql, params);
  if (!row) throw new Error('Expected one row but the query returned none');
  return row;
}

export async function transaction<T>(work: (db: Db) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  let broken: Error | undefined;
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK').catch((e: Error) => { broken = e; });
    throw error;
  } finally {
    client.release(broken);
  }
}

/** Builds "a = $2, b = $3" from defined values. Column names must come from code, never from a request. */
export function assignments(columns: Record<string, unknown>, firstParam: number) {
  const entries = Object.entries(columns).filter(([, value]) => value !== undefined);
  return {
    sql: entries.map(([column], i) => `${column} = $${i + firstParam}`).join(', '),
    values: entries.map(([, value]) => value),
  };
}
