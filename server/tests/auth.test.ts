import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { pool } from '../src/db/pool.js';
import { anonymous, expectError, signUp, signUpAdmin, useApp } from './helpers.js';

useApp();

const account = { email: 'Asha@Test.dev', password: 'correct-horse', fullName: 'Asha', role: 'candidate' };
const cookieOf = (res: request.Response) => (res.get('Set-Cookie')?.[0] ?? '').split(';')[0]!;
const refreshWith = (cookie: string) => anonymous('post', '/auth/refresh').set('Cookie', cookie);
const ageRotations = () => pool.query(`UPDATE refresh_tokens SET revoked_at = revoked_at - interval '1 minute'`);

describe('registering and logging in', () => {
  it('creates an account, normalizes the email and never returns the password hash', async () => {
    const res = await anonymous('post', '/auth/register').send(account).expect(201);
    expect(res.body.user).toEqual({ id: expect.any(String), email: 'asha@test.dev', fullName: 'Asha', role: 'candidate' });
    expect(res.get('Set-Cookie')?.[0]).toMatch(/HttpOnly.*SameSite=Strict/);
    await anonymous('post', '/auth/login').send({ email: 'ASHA@test.dev', password: account.password }).expect(200);
  });
  it('explains which fields are wrong', async () => {
    const res = await anonymous('post', '/auth/register').send({ ...account, email: 'nope', password: 'short' });
    expectError(res, 422, 'validation_failed');
    expect(res.body.error.details.map((d: { field: string }) => d.field)).toEqual(['email', 'password']);
  });
  it('refuses a duplicate email', async () => {
    await anonymous('post', '/auth/register').send(account).expect(201);
    expectError(await anonymous('post', '/auth/register').send(account), 409, 'email_taken');
  });
  it('does not let anyone register as an admin', async () => {
    expectError(await anonymous('post', '/auth/register').send({ ...account, role: 'admin' }), 422, 'validation_failed');
  });
  it('gives the same answer for a wrong password and an unknown email', async () => {
    await anonymous('post', '/auth/register').send(account);
    const wrong = await anonymous('post', '/auth/login').send({ email: account.email, password: 'wrong-password' });
    const unknown = await anonymous('post', '/auth/login').send({ email: 'nobody@test.dev', password: 'wrong-password' });
    expect([wrong.status, wrong.body.error.message]).toEqual([unknown.status, unknown.body.error.message]);
    expect(wrong.status).toBe(401);
  });
});

describe('refresh tokens', () => {
  it('swaps the token on every use', async () => {
    const first = cookieOf(await anonymous('post', '/auth/register').send(account));
    const second = await refreshWith(first).expect(200);
    expect(cookieOf(second)).not.toBe(first);
    await refreshWith(cookieOf(second)).expect(200);
  });
  it('ends the whole login when an old token is used again', async () => {
    const stolen = cookieOf(await anonymous('post', '/auth/register').send(account));
    const current = cookieOf(await refreshWith(stolen).expect(200));
    await ageRotations();
    await refreshWith(stolen).expect(401);
    await refreshWith(current).expect(401);
  });
  it('allows an immediate retry, in case the first reply was lost', async () => {
    const first = cookieOf(await anonymous('post', '/auth/register').send(account));
    await refreshWith(first).expect(200);
    await refreshWith(first).expect(200);
  });
  it('stops working after logging out, even within the retry window', async () => {
    const first = cookieOf(await anonymous('post', '/auth/register').send(account));
    const second = cookieOf(await refreshWith(first));
    await anonymous('post', '/auth/logout').set('Cookie', second).expect(204);
    await refreshWith(second).expect(401);
    await refreshWith(first).expect(401);
  });
});

describe('access rules', () => {
  it('requires a login', async () => {
    expectError(await anonymous('get', '/applications'), 401, 'unauthorized');
    expectError(await anonymous('get', '/applications').set('Authorization', 'Bearer nonsense'), 401, 'unauthorized');
  });
  it('keeps each role to its own endpoints', async () => {
    const [candidate, recruiter] = [await signUp('candidate'), await signUp('recruiter')];
    expectError(await candidate.call('get', '/companies/mine'), 403, 'forbidden');
    expectError(await recruiter.call('get', '/resumes'), 403, 'forbidden');
    expectError(await recruiter.call('get', '/admin/users'), 403, 'forbidden');
  });
  it('lets an admin deactivate a user, which blocks their login and refresh', async () => {
    const admin = await signUpAdmin();
    const res = await anonymous('post', '/auth/register').send(account);
    await admin.call('patch', `/admin/users/${res.body.user.id}`).send({ isActive: false }).expect(200);
    await anonymous('post', '/auth/login').send(account).expect(401);
    await refreshWith(cookieOf(res)).expect(401);
    expectError(await admin.call('patch', `/admin/users/${admin.id}`).send({ isActive: false }), 400, 'own_account');
  });
  it('limits failed logins but not successful ones', async () => {
    await anonymous('post', '/auth/register').send(account);
    const limited = request(createApp({ requestsPerMinute: 1000, failedLogins: 2 }));
    const login = (password: string) => limited.post('/api/v1/auth/login').send({ email: account.email, password });
    for (let i = 0; i < 4; i++) await login(account.password).expect(200);
    await login('wrong').expect(401);
    await login('wrong').expect(401);
    expectError(await login('wrong'), 429, 'rate_limited');
  });
});

describe('the server itself', () => {
  it('reports health and documents every endpoint', async () => {
    const server = request(createApp());
    await server.get('/health/ready').expect(200, { status: 'ok' });
    const docs = await server.get('/api/openapi.json').expect(200);
    expect(docs.body.paths['/jobs/{id}/applications'].post.responses['201']).toBeDefined();
  });
  it('uses the standard error format for bad JSON and unknown endpoints', async () => {
    expectError(await anonymous('post', '/auth/login').set('Content-Type', 'application/json').send('{oops'), 400, 'bad_request');
    expectError(await anonymous('get', '/nope'), 404, 'not_found');
  });
});
