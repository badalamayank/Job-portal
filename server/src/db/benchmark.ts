import pg from 'pg';
import { requireEnv } from '../config/require-env.js';
import { searchQuery } from '../modules/jobs/jobs.schemas.js';
import { buildSearch } from '../modules/jobs/jobs.repository.js';

// Measures the real search queries on 100,000 jobs, with and without the indexes.
// Runs on the test database inside a transaction that is rolled back.
const JOBS = 100_000;
const RUNS = 15;
const url = requireEnv('TEST_DATABASE_URL');
if (!new URL(url).pathname.endsWith('_test')) throw new Error('TEST_DATABASE_URL must name a database ending in "_test".');

const cases = {
  'Newest jobs feed': searchQuery.parse({}),
  'Search "kubernetes", newest first': searchQuery.parse({ q: 'kubernetes', sort: 'newest' }),
  'Search "kubernetes", best match': searchQuery.parse({ q: 'kubernetes' }),
};

const db = new pg.Client({ connectionString: url });
await db.connect();

async function measure() {
  const results: number[] = [];
  for (const filters of Object.values(cases)) {
    const { text, params } = buildSearch(filters, undefined);
    const times: number[] = [];
    for (let i = 0; i < RUNS; i++) {
      const { rows } = await db.query(`EXPLAIN (ANALYZE, FORMAT JSON) ${text}`, params);
      times.push(rows[0]['QUERY PLAN'][0]['Execution Time']);
    }
    results.push(times.sort((a, b) => a - b)[Math.floor(RUNS / 2)]!);
  }
  return results;
}

try {
  await db.query('BEGIN');
  console.log(`Creating ${JOBS.toLocaleString('en')} jobs...`);
  const company = (await db.query(`INSERT INTO companies (name, slug) VALUES ('Benchmark', 'benchmark') RETURNING id`)).rows[0].id;
  // About 1 job in 100 mentions kubernetes, and 1 in 5 is closed.
  await db.query(
    `INSERT INTO jobs (company_id, title, description, employment_type, work_mode, status, published_at)
     SELECT $1, (ARRAY['Frontend Developer', 'Backend Developer', 'Data Engineer', 'Product Designer', 'QA Engineer'])[1 + n % 5],
       'Work with a small team on ' || (ARRAY['payments', 'logistics', 'healthcare', 'education', 'retail', 'travel', 'media'])[1 + n % 7]
         || ' software. ' || repeat('You will plan, build and review features with other engineers. ', 6)
         || CASE WHEN n % 100 = 0 THEN 'Experience with kubernetes is needed.' ELSE '' END,
       'full_time', 'remote', CASE WHEN n % 5 = 4 THEN 'closed' ELSE 'open' END::job_status, now() - make_interval(mins => n)
     FROM generate_series(1, ${JOBS}) n`, [company]);
  await db.query('ANALYZE jobs');
  const indexed = await measure();
  await db.query('DROP INDEX jobs_search_idx, jobs_open_feed_idx');
  const plain = await measure();
  console.log(`Median database time over ${RUNS} runs, in milliseconds:`);
  console.table(Object.fromEntries(Object.keys(cases).map((name, i) => [name, { 'with indexes': indexed[i]!.toFixed(1), 'without': plain[i]!.toFixed(1) }])));
} finally {
  await db.query('ROLLBACK');
  await db.end();
}
