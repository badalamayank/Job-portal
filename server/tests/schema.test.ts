import pg from 'pg';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { requireEnv } from '../src/config/require-env.js';

const db = new pg.Client({ connectionString: requireEnv('TEST_DATABASE_URL') });
let counter = 0;

beforeAll(async () => {
  await db.connect();
  await db.query('TRUNCATE users, companies, skills CASCADE');
});
afterAll(() => db.end());
// Each test runs in a transaction that is thrown away.
beforeEach(() => db.query('BEGIN'));
afterEach(() => db.query('ROLLBACK'));

async function id(sql: string, params: unknown[] = []): Promise<string> {
  return (await db.query(`${sql} RETURNING id`, params)).rows[0].id;
}
const addUser = (role: string, email = `user${++counter}@test.dev`) =>
  id(`INSERT INTO users (email, password_hash, full_name, role) VALUES ($1, 'x', 'Test User', $2)`, [email, role]);

async function addCandidate() {
  const userId = await addUser('candidate');
  await db.query('INSERT INTO candidate_profiles (user_id) VALUES ($1)', [userId]);
  return userId;
}
const addResume = (candidateId: string, isDefault = false) =>
  id(`INSERT INTO resumes (candidate_id, file_name, storage_key, mime_type, size_bytes, is_default)
      VALUES ($1, 'cv.pdf', $2, 'application/pdf', 1000, $3)`, [candidateId, `key-${++counter}`, isDefault]);
const addCompany = () => id(`INSERT INTO companies (name, slug) VALUES ('Acme', $1)`, [`acme-${++counter}`]);

async function addJob(overrides: Record<string, unknown> = {}) {
  const job = {
    company_id: overrides.company_id ?? (await addCompany()),
    title: 'Backend Developer', description: 'Build APIs', employment_type: 'full_time',
    work_mode: 'remote', status: 'open', published_at: new Date(), ...overrides,
  };
  const keys = Object.keys(job);
  return id(`INSERT INTO jobs (${keys.join(', ')}) VALUES (${keys.map((_, i) => `$${i + 1}`).join(', ')})`, Object.values(job));
}
const apply = (jobId: string, candidateId: string, resumeId: string) =>
  id('INSERT INTO applications (job_id, candidate_id, resume_id) VALUES ($1, $2, $3)', [jobId, candidateId, resumeId]);

const count = async (table: string) => Number((await db.query(`SELECT count(*) FROM ${table}`)).rows[0].count);

describe('users and roles', () => {
  it('rejects a duplicate email', async () => {
    await addUser('candidate', 'same@test.dev');
    await expect(addUser('recruiter', 'same@test.dev')).rejects.toMatchObject({ constraint: 'users_email_key' });
  });
  it('rejects an email that is not lowercase', async () => {
    await expect(addUser('candidate', 'Mixed@test.dev')).rejects.toMatchObject({ constraint: 'users_email_format' });
  });
  it('does not let a recruiter have a candidate profile', async () => {
    const recruiter = await addUser('recruiter');
    await expect(db.query('INSERT INTO candidate_profiles (user_id) VALUES ($1)', [recruiter])).rejects.toMatchObject({ code: '23503' });
  });
  it('does not let a candidate join a company as a recruiter', async () => {
    const [company, candidate] = [await addCompany(), await addCandidate()];
    await expect(db.query('INSERT INTO company_members (company_id, user_id) VALUES ($1, $2)', [company, candidate]))
      .rejects.toMatchObject({ code: '23503' });
  });
});

describe('jobs', () => {
  it('rejects a maximum salary below the minimum', async () => {
    await expect(addJob({ salary_min: 900000, salary_max: 500000 })).rejects.toMatchObject({ constraint: 'jobs_salary_range' });
  });
  it('rejects an open job with no publish date', async () => {
    await expect(addJob({ published_at: null })).rejects.toMatchObject({ constraint: 'jobs_open_is_published' });
  });
  it('ranks a title match above a description match', async () => {
    const inDescription = await addJob({ title: 'Engineer', description: 'Some kafka work' });
    const inTitle = await addJob({ title: 'Kafka Engineer', description: 'Streaming' });
    await addJob({ title: 'Designer', description: 'Figma' });
    const { rows } = await db.query(
      `SELECT id FROM jobs, websearch_to_tsquery('english', 'kafka') q
       WHERE search_vector @@ q ORDER BY ts_rank(search_vector, q) DESC`);
    expect(rows.map((r) => r.id)).toEqual([inTitle, inDescription]);
  });
  it('keeps the job when the recruiter who posted it is deleted', async () => {
    const recruiter = await addUser('recruiter');
    const job = await addJob({ created_by: recruiter });
    await db.query('DELETE FROM users WHERE id = $1', [recruiter]);
    const { rows } = await db.query('SELECT created_by FROM jobs WHERE id = $1', [job]);
    expect(rows).toEqual([{ created_by: null }]);
  });
});

describe('applications', () => {
  it('rejects a second application to the same job', async () => {
    const [job, candidate] = [await addJob(), await addCandidate()];
    const resume = await addResume(candidate);
    await apply(job, candidate, resume);
    await expect(apply(job, candidate, resume)).rejects.toMatchObject({ constraint: 'applications_one_per_job' });
  });
  it("rejects applying with someone else's resume", async () => {
    const [job, candidate, other] = [await addJob(), await addCandidate(), await addCandidate()];
    const resume = await addResume(other);
    await expect(apply(job, candidate, resume)).rejects.toMatchObject({ constraint: 'applications_own_resume' });
  });
  it('blocks deleting a resume that was submitted', async () => {
    const [job, candidate] = [await addJob(), await addCandidate()];
    const resume = await addResume(candidate);
    await apply(job, candidate, resume);
    await expect(db.query('DELETE FROM resumes WHERE id = $1', [resume])).rejects.toMatchObject({ constraint: 'applications_own_resume' });
  });
  it('still lets a candidate delete their whole account', async () => {
    const [job, candidate] = [await addJob(), await addCandidate()];
    await apply(job, candidate, await addResume(candidate));
    await db.query('DELETE FROM users WHERE id = $1', [candidate]);
    expect([await count('applications'), await count('resumes'), await count('jobs')]).toEqual([0, 0, 1]);
  });
  it('allows only one default resume', async () => {
    const candidate = await addCandidate();
    await addResume(candidate, true);
    await expect(addResume(candidate, true)).rejects.toMatchObject({ constraint: 'resumes_one_default_idx' });
  });
  it('rejects a history entry where the status did not change', async () => {
    const [job, candidate] = [await addJob(), await addCandidate()];
    const application = await apply(job, candidate, await addResume(candidate));
    await expect(db.query(
      `INSERT INTO application_status_history (application_id, from_status, to_status) VALUES ($1, 'applied', 'applied')`,
      [application])).rejects.toMatchObject({ constraint: 'history_status_changes' });
  });
});
