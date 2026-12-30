import { describe, expect, it } from 'vitest';
import { pool } from '../src/db/pool.js';
import { anonymous, createCompany, expectError, jobInput, openJob, signUp, signUpAdmin, useApp, type TestUser } from './helpers.js';

useApp();

const titles = (res: { body: { items: { title: string }[] } }) => res.body.items.map((j) => j.title);
const search = (query: string) => anonymous('get', `/jobs?${query}`).expect(200);

async function recruiterWithCompany(): Promise<[TestUser, string]> {
  const recruiter = await signUp('recruiter');
  return [recruiter, await createCompany(recruiter)];
}

describe('managing jobs', () => {
  it('keeps a draft private until it is published', async () => {
    const [recruiter, company] = await recruiterWithCompany();
    const { body: job } = await recruiter.call('post', `/companies/${company}/jobs`).send(jobInput()).expect(201);
    expect(job).toMatchObject({ status: 'draft', skills: ['Node.js', 'PostgreSQL'] });
    expectError(await anonymous('get', `/jobs/${job.id}`), 404, 'not_found');
    expect(titles(await search(''))).toEqual([]);

    await recruiter.call('post', `/jobs/${job.id}/publish`).expect(200);
    expect(titles(await search(''))).toEqual(['Backend Developer']);
    expectError(await recruiter.call('post', `/jobs/${job.id}/publish`), 409, 'already_open');

    await recruiter.call('post', `/jobs/${job.id}/close`).expect(200);
    expect(titles(await search(''))).toEqual([]);
    await anonymous('get', `/jobs/${job.id}`).expect(200);
  });
  it("hides another company's jobs from an outside recruiter", async () => {
    const [recruiter, company] = await recruiterWithCompany();
    const job = await openJob(recruiter, company);
    const outsider = await signUp('recruiter');
    for (const [method, path] of [
      ['get', `/manage/jobs/${job}`], ['patch', `/jobs/${job}`], ['post', `/jobs/${job}/close`],
      ['get', `/jobs/${job}/applications`], ['get', `/companies/${company}/jobs`], ['get', `/companies/${company}/members`],
    ] as const) {
      expectError(await outsider.call(method, path).send(method === 'patch' ? { title: 'Hacked' } : undefined), 404, 'not_found');
    }
  });
  it('checks a one-sided salary edit against the stored value', async () => {
    const [recruiter, company] = await recruiterWithCompany();
    const job = await openJob(recruiter, company);
    expectError(await recruiter.call('patch', `/jobs/${job}`).send({ salaryMax: 5 }), 422, 'validation_failed');
    const res = await recruiter.call('patch', `/jobs/${job}`).send({ salaryMin: null, salaryMax: null, skills: ['node.js', 'Go', 'go'] }).expect(200);
    expect(res.body).toMatchObject({ salaryMin: null, salaryMax: null, skills: ['Go', 'Node.js'] });
  });
  it('shares a company with a second recruiter, but keeps owner actions with the owner', async () => {
    const [owner, company] = await recruiterWithCompany();
    const colleague = await signUp('recruiter');
    expectError(await owner.call('post', `/companies/${company}/members`).send({ email: 'nobody@test.dev' }), 404, 'recruiter_not_found');
    await owner.call('post', `/companies/${company}/members`).send({ email: colleague.email }).expect(201);
    expectError(await owner.call('post', `/companies/${company}/members`).send({ email: colleague.email }), 409, 'already_member');
    await openJob(colleague, company);
    expectError(await colleague.call('patch', `/companies/${company}`).send({ name: 'Mine now' }), 403, 'forbidden');
    expectError(await owner.call('delete', `/companies/${company}/members/${owner.id}`), 400, 'owner_cannot_leave');
    await owner.call('delete', `/companies/${company}/members/${colleague.id}`).expect(204);
    await colleague.call('get', `/companies/${company}/jobs`).expect(404);
  });
  it('lets an admin close any job', async () => {
    const [recruiter, company] = await recruiterWithCompany();
    const job = await openJob(recruiter, company);
    await (await signUpAdmin()).call('post', `/admin/jobs/${job}/close`).expect(204);
    expect((await anonymous('get', `/jobs/${job}`)).body.status).toBe('closed');
  });
});

describe('searching', () => {
  it('ranks title matches first and applies filters', async () => {
    const [recruiter, company] = await recruiterWithCompany();
    await openJob(recruiter, company, { title: 'Data Engineer', description: 'Move data around with kafka every day.', skills: ['Kafka'], workMode: 'remote', location: 'Chennai' });
    await openJob(recruiter, company, { title: 'Kafka Specialist', description: 'Own our streaming platform end to end.', skills: ['Kafka'], minExperience: 8 });
    await openJob(recruiter, company, { title: 'Designer', skills: ['Figma'], salaryMin: null, salaryMax: null });

    expect(titles(await search('q=kafka'))).toEqual(['Kafka Specialist', 'Data Engineer']);
    expect(titles(await search('q=kafka&sort=newest'))).toEqual(['Kafka Specialist', 'Data Engineer']);
    expect(titles(await search('q=kafka&experience=3'))).toEqual(['Data Engineer']);
    expect(titles(await search('skills=kafka,figma&workMode=remote'))).toEqual(['Data Engineer']);
    expect(titles(await search('location=chen'))).toEqual(['Data Engineer']);
    expect(titles(await search('location=%25'))).toEqual([]);
    expect(titles(await search('minSalary=1200000')).sort()).toEqual(['Data Engineer', 'Kafka Specialist']);
    expect(titles(await search(`q=${encodeURIComponent('"unbalanced & (')}`))).toEqual([]);
  });
  it('leaves out expired jobs', async () => {
    const [recruiter, company] = await recruiterWithCompany();
    await openJob(recruiter, company);
    await pool.query(`UPDATE jobs SET published_at = now() - interval '9 days', expires_at = now() - interval '1 day'`);
    expect(titles(await search(''))).toEqual([]);
  });
  it.each(['', 'q=developer&'])('pages through every job exactly once (%s)', async (query) => {
    const [recruiter, company] = await recruiterWithCompany();
    for (let i = 0; i < 7; i++) await openJob(recruiter, company, { title: `Developer ${i}` });
    // Identical times and ranks are the hard case: only the id separates these rows.
    await pool.query(`UPDATE jobs SET published_at = '2026-01-01 00:00:00.123456+00'`);
    const seen: string[] = [];
    let cursor: string | null = '';
    do {
      const { body }: { body: { items: { title: string }[]; nextCursor: string | null } } =
        await search(`${query}limit=3${cursor ? `&cursor=${cursor}` : ''}`);
      seen.push(...body.items.map((j) => j.title));
      cursor = body.nextCursor;
    } while (cursor);
    expect(seen.length).toBe(7);
    expect(new Set(seen).size).toBe(7);
  });
  it('rejects a broken cursor', async () => {
    expectError(await anonymous('get', '/jobs?cursor=abc'), 400, 'invalid_cursor');
  });
});
