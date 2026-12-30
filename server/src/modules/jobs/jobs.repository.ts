import { assignments, many, maybeOne, one, type Db } from '../../db/pool.js';
import type { Cursor } from '../../http/pagination.js';
import type { JobBody, JobDetail, JobPatch, JobStatus, JobSummary, ManagedJob, SearchQuery } from './jobs.schemas.js';

export const JOB_SUMMARY = `
  j.id, j.title, j.location, j.employment_type AS "employmentType", j.work_mode AS "workMode",
  j.min_experience AS "minExperience", j.salary_min AS "salaryMin", j.salary_max AS "salaryMax",
  j.salary_currency AS "salaryCurrency", j.status, j.published_at AS "publishedAt", j.expires_at AS "expiresAt",
  json_build_object('id', c.id, 'name', c.name, 'slug', c.slug) AS company,
  ARRAY(SELECT s.name FROM job_skills js JOIN skills s ON s.id = js.skill_id WHERE js.job_id = j.id ORDER BY s.name) AS skills`;
export const JOB_TABLES = 'jobs j JOIN companies c ON c.id = j.company_id';
const ACCEPTING = `j.status = 'open' AND (j.expires_at IS NULL OR j.expires_at > now())`;

const escapeLike = (value: string) => value.replace(/[\\%_]/g, '\\$&');

export function buildSearch(filters: SearchQuery, cursor: Cursor | undefined) {
  const params: unknown[] = [];
  const param = (value: unknown) => `$${params.push(value)}`;
  const where = [ACCEPTING];
  let sortKey = 'j.published_at';
  let keyType = 'timestamptz';

  // Only the filters in use reach the SQL, so PostgreSQL can pick the index that fits.
  if (filters.q) {
    const query = `websearch_to_tsquery('english', ${param(filters.q)})`;
    where.push(`j.search_vector @@ ${query}`);
    if (filters.sort === 'relevance') {
      sortKey = `ts_rank(j.search_vector, ${query})`;
      keyType = 'real';
    }
  }
  if (filters.location) where.push(`j.location ILIKE ${param(`%${escapeLike(filters.location)}%`)}`);
  if (filters.workMode) where.push(`j.work_mode = ${param(filters.workMode)}`);
  if (filters.employmentType) where.push(`j.employment_type = ${param(filters.employmentType)}`);
  if (filters.experience !== undefined) where.push(`j.min_experience <= ${param(filters.experience)}`);
  if (filters.minSalary !== undefined) where.push(`j.salary_max >= ${param(filters.minSalary)}`);
  if (filters.company) where.push(`c.slug = ${param(filters.company)}`);
  if (filters.skills?.length) {
    where.push(`EXISTS (SELECT 1 FROM job_skills js JOIN skills s ON s.id = js.skill_id
      WHERE js.job_id = j.id AND lower(s.name) = ANY(${param(filters.skills)}))`);
  }
  if (cursor) where.push(`(${sortKey}, j.id) < (${param(cursor.key)}::${keyType}, ${param(cursor.id)}::uuid)`);

  const text = `SELECT ${JOB_SUMMARY}, (${sortKey})::text AS "cursorKey" FROM ${JOB_TABLES}
    WHERE ${where.join(' AND ')} ORDER BY ${sortKey} DESC, j.id DESC LIMIT ${param(filters.limit + 1)}`;
  return { text, params };
}

export function search(db: Db, filters: SearchQuery, cursor: Cursor | undefined) {
  const { text, params } = buildSearch(filters, cursor);
  return many<JobSummary & { cursorKey: string }>(db, text, params);
}

export const findJob = (db: Db, id: string) =>
  maybeOne<JobDetail>(db, `SELECT ${JOB_SUMMARY}, j.description FROM ${JOB_TABLES} WHERE j.id = $1`, [id]);

/** FOR SHARE stops the job from being closed while an application to it is being saved. */
export const lockAcceptingJob = (db: Db, id: string) =>
  maybeOne<{ id: string; title: string; companyName: string; recruiterEmail: string | null }>(db,
    `SELECT j.id, j.title, c.name AS "companyName", u.email AS "recruiterEmail"
     FROM ${JOB_TABLES} LEFT JOIN users u ON u.id = j.created_by AND u.is_active
     WHERE j.id = $1 AND ${ACCEPTING} FOR SHARE OF j`, [id]);

export const listForCompany = (db: Db, companyId: string) =>
  many<ManagedJob>(db,
    `SELECT ${JOB_SUMMARY}, coalesce(a.total, 0)::int AS "applicationCount", coalesce(a.fresh, 0)::int AS "newCount"
     FROM ${JOB_TABLES}
     LEFT JOIN LATERAL (
       SELECT count(*) AS total, count(*) FILTER (WHERE status = 'applied') AS fresh FROM applications WHERE job_id = j.id
     ) a ON true
     WHERE j.company_id = $1
     ORDER BY array_position(ARRAY['draft', 'open', 'closed']::job_status[], j.status), j.created_at DESC, j.id`, [companyId]);

const columns = (j: JobPatch) => ({
  title: j.title, description: j.description, location: j.location, employment_type: j.employmentType,
  work_mode: j.workMode, min_experience: j.minExperience, salary_min: j.salaryMin, salary_max: j.salaryMax,
});

export async function insertJob(db: Db, companyId: string, userId: string, job: JobBody) {
  const entries = Object.entries({ company_id: companyId, created_by: userId, ...columns(job) }).filter(([, v]) => v !== undefined);
  const { id } = await one<{ id: string }>(db,
    `INSERT INTO jobs (${entries.map(([c]) => c).join(', ')}) VALUES (${entries.map((_, i) => `$${i + 1}`).join(', ')}) RETURNING id`,
    entries.map(([, v]) => v));
  return id;
}

export async function updateJob(db: Db, id: string, patch: JobPatch) {
  const set = assignments(columns(patch), 2);
  if (set.sql) await db.query(`UPDATE jobs SET ${set.sql} WHERE id = $1`, [id, ...set.values]);
}

export async function replaceSkills(db: Db, jobId: string, names: string[]) {
  // "Go" and "go" are one skill. The first spelling wins.
  const unique = names.filter((name, i) => names.findIndex((n) => n.toLowerCase() === name.toLowerCase()) === i);
  await db.query('DELETE FROM job_skills WHERE job_id = $1', [jobId]);
  await db.query('INSERT INTO skills (name) SELECT unnest($1::text[]) ON CONFLICT (lower(name)) DO NOTHING', [unique]);
  await db.query(
    `INSERT INTO job_skills (job_id, skill_id)
     SELECT $1, id FROM skills WHERE lower(name) = ANY(SELECT lower(n) FROM unnest($2::text[]) n)`, [jobId, unique]);
}

export const publish = (db: Db, id: string) =>
  db.query(`UPDATE jobs SET status = 'open', published_at = now(), expires_at = now() + interval '45 days' WHERE id = $1`, [id]);

export const setStatus = (db: Db, id: string, status: JobStatus) =>
  db.query('UPDATE jobs SET status = $2 WHERE id = $1', [id, status]);

export const closeExpired = (db: Db) =>
  many<{ id: string }>(db, `UPDATE jobs SET status = 'closed' WHERE status = 'open' AND expires_at <= now() RETURNING id`);

export const listSkills = async (db: Db) =>
  (await many<{ name: string }>(db, 'SELECT name FROM skills ORDER BY name LIMIT 500')).map((s) => s.name);
