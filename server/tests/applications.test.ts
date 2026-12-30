import { describe, expect, it } from 'vitest';
import { pool } from '../src/db/pool.js';
import {
  anonymous, applicationSetup, createCompany, expectError, openJob, PDF, queuedEmails, signUp, uploadResume, useApp,
} from './helpers.js';

useApp();

describe('applying', () => {
  it('records the application, its history and both emails', async () => {
    const { recruiter, candidate, jobId, applicationId } = await applicationSetup();
    const { body } = await candidate.call('get', `/applications/${applicationId}`).expect(200);
    expect(body).toMatchObject({ status: 'applied', coverLetter: 'Hello', nextStatuses: ['withdrawn'], history: [{ toStatus: 'applied' }] });
    expect((await queuedEmails()).map((e) => [e.template, e.to]).sort()).toEqual([
      ['applicationReceived', candidate.email], ['newApplicant', recruiter.email],
    ]);
    expect((await candidate.call('get', '/applied-jobs')).body).toEqual([{ jobId, applicationId }]);
  });
  it('allows one application per job even when two arrive together, and queues no extra email', async () => {
    const recruiter = await signUp('recruiter');
    const jobId = await openJob(recruiter, await createCompany(recruiter));
    const candidate = await signUp('candidate');
    const resumeId = await uploadResume(candidate);
    const attempts = await Promise.all([1, 2, 3].map(() => candidate.call('post', `/jobs/${jobId}/applications`).send({ resumeId })));
    expect(attempts.map((r) => r.status).sort()).toEqual([201, 409, 409]);
    expect(await queuedEmails()).toHaveLength(2);
  });
  it("refuses a closed job and someone else's resume", async () => {
    const { recruiter, jobId, resumeId } = await applicationSetup();
    const other = await signUp('candidate');
    expectError(await other.call('post', `/jobs/${jobId}/applications`).send({ resumeId }), 400, 'resume_not_found');
    await recruiter.call('post', `/jobs/${jobId}/close`).expect(200);
    const own = await uploadResume(other);
    expectError(await other.call('post', `/jobs/${jobId}/applications`).send({ resumeId: own }), 409, 'job_not_open');
  });
});

describe('moving an application', () => {
  it('goes from applied to hired, one stage at a time', async () => {
    const { recruiter, candidate, applicationId, jobId } = await applicationSetup();
    const move = (status: string, note?: string) => recruiter.call('post', `/applications/${applicationId}/status`).send({ status, note });
    expectError(await move('hired'), 409, 'invalid_transition');
    await move('shortlisted', 'Strong on databases').expect(200);
    for (const status of ['interview', 'offered', 'hired']) await move(status).expect(200);
    expectError(await move('rejected'), 409, 'invalid_transition');

    const forRecruiter = (await recruiter.call('get', `/applications/${applicationId}`)).body;
    expect(forRecruiter.history.map((h: { toStatus: string }) => h.toStatus)).toEqual(['applied', 'shortlisted', 'interview', 'offered', 'hired']);
    expect(forRecruiter.history[1]).toMatchObject({ note: 'Strong on databases', changedBy: 'Rina Recruiter' });
    const forCandidate = (await candidate.call('get', `/applications/${applicationId}`)).body;
    expect(JSON.stringify(forCandidate)).not.toContain('Strong on databases');
    expect((await recruiter.call('get', `/jobs/${jobId}/application-counts`)).body).toMatchObject({ applied: 0, hired: 1 });
    expect((await queuedEmails()).filter((e) => e.template === 'statusChanged').map((e) => e.status).sort()).toEqual(['hired', 'interview', 'offered', 'shortlisted']);
  });
  it('lets the candidate withdraw but not promote themselves', async () => {
    const { recruiter, candidate, applicationId } = await applicationSetup();
    const move = (status: string) => candidate.call('post', `/applications/${applicationId}/status`).send({ status });
    expectError(await move('shortlisted'), 409, 'invalid_transition');
    await move('withdrawn').expect(200);
    expectError(await recruiter.call('post', `/applications/${applicationId}/status`).send({ status: 'shortlisted' }), 409, 'invalid_transition');
  });
  it('accepts only one of two moves made at the same moment', async () => {
    const { recruiter, applicationId } = await applicationSetup();
    const results = await Promise.all(['shortlisted', 'shortlisted'].map((status) =>
      recruiter.call('post', `/applications/${applicationId}/status`).send({ status })));
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
  });
  it('is invisible to other candidates and other companies', async () => {
    const { applicationId } = await applicationSetup();
    for (const outsider of [await signUp('candidate'), await signUp('recruiter')]) {
      expectError(await outsider.call('get', `/applications/${applicationId}`), 404, 'not_found');
      expectError(await outsider.call('post', `/applications/${applicationId}/status`).send({ status: 'rejected' }), 404, 'not_found');
    }
  });
});

describe('resumes', () => {
  it('checks the content of the file, not just its name', async () => {
    const candidate = await signUp('candidate');
    expectError(await candidate.call('post', '/resumes').attach('file', Buffer.from('<script>'), 'cv.pdf'), 415, 'unsupported_file');
    expectError(await candidate.call('post', '/resumes').attach('file', PDF, 'cv.exe'), 415, 'unsupported_file');
    expectError(await candidate.call('post', '/resumes').attach('file', Buffer.alloc(5 * 1024 * 1024 + 1), 'cv.pdf'), 413, 'file_too_large');
    expectError(await candidate.call('post', '/resumes'), 400, 'file_required');
  });
  it('gives the hiring company a working link, and nobody else', async () => {
    const { recruiter, candidate, resumeId } = await applicationSetup();
    for (const outsider of [await signUp('candidate'), await signUp('recruiter')]) {
      expectError(await outsider.call('get', `/resumes/${resumeId}/link`), 404, 'not_found');
    }
    // Deleting hides it from the candidate, but the company keeps what it was sent.
    await candidate.call('delete', `/resumes/${resumeId}`).expect(204);
    expect((await candidate.call('get', '/resumes')).body).toEqual([]);
    const { url } = (await recruiter.call('get', `/resumes/${resumeId}/link`).expect(200)).body;
    const file = await anonymous('get', url.replace('/api/v1', '')).expect(200);
    expect(file.body).toEqual(PDF);
    expect(file.headers['content-disposition']).toContain('cv.pdf');
    expectError(await anonymous('get', `/resume-file?token=${recruiter.token}`), 403, 'link_expired');
  });
  it('keeps one default resume and at most five in total', async () => {
    const candidate = await signUp('candidate');
    const ids = [];
    for (let i = 0; i < 5; i++) ids.push(await uploadResume(candidate, `résumé ${i}.pdf`));
    expectError(await candidate.call('post', '/resumes').attach('file', PDF, 'cv.pdf'), 409, 'resume_limit');
    await candidate.call('post', `/resumes/${ids[2]}/default`).expect(204);
    await candidate.call('delete', `/resumes/${ids[2]}`).expect(204);
    const { body } = await candidate.call('get', '/resumes');
    expect(body.filter((r: { isDefault: boolean }) => r.isDefault)).toHaveLength(1);
    expect(body[0].fileName).toMatch(/^résumé/);
  });
});

it('saves and removes jobs, and edits the profile', async () => {
  const { candidate, jobId } = await applicationSetup();
  await candidate.call('put', `/saved-jobs/${jobId}`).expect(204);
  await candidate.call('put', `/saved-jobs/${jobId}`).expect(204);
  expect((await candidate.call('get', '/saved-jobs')).body).toHaveLength(1);
  await candidate.call('delete', `/saved-jobs/${jobId}`).expect(204);
  expect((await candidate.call('get', '/saved-jobs')).body).toHaveLength(0);

  await candidate.call('patch', '/profile').send({ headline: 'Engineer', experienceYears: 3 }).expect(200);
  expect((await candidate.call('patch', '/profile').send({ headline: '  ' })).body).toMatchObject({ headline: null, experienceYears: 3 });
  expect((await pool.query('SELECT count(*)::int AS n FROM saved_jobs')).rows[0].n).toBe(0);
});
