import request from 'supertest';
import { afterAll, beforeAll, beforeEach, expect } from 'vitest';
import { createApp } from '../src/app.js';
import { pool } from '../src/db/pool.js';
import { startQueue, stopQueue } from '../src/jobs/queue.js';

export const app = createApp({ requestsPerMinute: 100_000, failedLogins: 100_000 });
export const PDF = Buffer.from('%PDF-1.4 test file');
const API = '/api/v1';
let counter = 0;

/** Starts the queue without its worker, so tests can read which emails were queued. */
export function useApp() {
  beforeAll(() => startQueue({ work: false }));
  beforeEach(async () => {
    await pool.query('TRUNCATE users, companies, skills CASCADE');
    await pool.query(`DELETE FROM pgboss.job WHERE name = 'send-email'`);
  });
  afterAll(async () => {
    await stopQueue();
    await pool.end();
  });
}

type Method = 'get' | 'post' | 'put' | 'patch' | 'delete';
export const anonymous = (method: Method, path: string) => request(app)[method](API + path);

export interface TestUser { id: string; email: string; token: string; call: (method: Method, path: string) => request.Test }

const asUser = (id: string, email: string, token: string): TestUser => ({
  id, email, token,
  call: (method, path) => anonymous(method, path).set('Authorization', `Bearer ${token}`),
});

export async function signUp(role: 'candidate' | 'recruiter', fullName = 'Test User') {
  const email = `user${++counter}@test.dev`;
  const res = await anonymous('post', '/auth/register').send({ email, password: 'correct-horse', fullName, role }).expect(201);
  return asUser(res.body.user.id, email, res.body.accessToken);
}

export async function signUpAdmin() {
  const user = await signUp('recruiter');
  await pool.query(`UPDATE users SET role = 'admin' WHERE id = $1`, [user.id]);
  const res = await anonymous('post', '/auth/login').send({ email: user.email, password: 'correct-horse' }).expect(200);
  return asUser(user.id, user.email, res.body.accessToken);
}

export const jobInput = (overrides = {}) => ({
  title: 'Backend Developer', description: 'Build and run our public API with the platform team.',
  location: 'Pune', employmentType: 'full_time', workMode: 'hybrid', minExperience: 2,
  salaryMin: 1_000_000, salaryMax: 1_500_000, skills: ['Node.js', 'PostgreSQL'], ...overrides,
});

export async function createCompany(owner: TestUser) {
  const res = await owner.call('post', '/companies').send({ name: 'Acme', slug: `acme-${++counter}` }).expect(201);
  return res.body.id as string;
}

export async function openJob(owner: TestUser, companyId: string, overrides = {}) {
  const res = await owner.call('post', `/companies/${companyId}/jobs`).send(jobInput(overrides)).expect(201);
  await owner.call('post', `/jobs/${res.body.id}/publish`).expect(200);
  return res.body.id as string;
}

export async function uploadResume(candidate: TestUser, name = 'cv.pdf') {
  const res = await candidate.call('post', '/resumes').attach('file', PDF, name).expect(201);
  return res.body.id as string;
}

export async function applicationSetup() {
  const recruiter = await signUp('recruiter', 'Rina Recruiter');
  const candidate = await signUp('candidate', 'Asha Verma');
  const companyId = await createCompany(recruiter);
  const jobId = await openJob(recruiter, companyId);
  const resumeId = await uploadResume(candidate);
  const res = await candidate.call('post', `/jobs/${jobId}/applications`).send({ resumeId, coverLetter: 'Hello' }).expect(201);
  return { recruiter, candidate, companyId, jobId, resumeId, applicationId: res.body.id as string };
}

export async function queuedEmails() {
  const { rows } = await pool.query(`SELECT data FROM pgboss.job WHERE name = 'send-email' ORDER BY created_on`);
  return rows.map((r) => r.data as { template: string; to: string; status?: string });
}

export const expectError = (res: request.Response, status: number, code: string) =>
  expect({ status: res.status, code: res.body.error?.code }).toEqual({ status, code });
