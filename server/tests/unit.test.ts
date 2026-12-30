import { describe, expect, it } from 'vitest';
import { renderEmail } from '../src/jobs/emails.js';
import { decodeCursor, encodeCursor, toPage } from '../src/http/pagination.js';
import { canMove, nextStatuses, STATUSES } from '../src/modules/applications/workflow.js';
import { signAccessToken, signResumeToken, verifyAccessToken, verifyResumeToken } from '../src/modules/auth/tokens.js';

const ID = '3f0e8a52-6c0f-4c0e-9f3e-0a4f2f1f7a11';

describe('application workflow', () => {
  it('moves forward one stage at a time', () => {
    expect(canMove('recruiter', 'applied', 'shortlisted')).toBe(true);
    expect(canMove('recruiter', 'applied', 'hired')).toBe(false);
    expect(canMove('recruiter', 'interview', 'shortlisted')).toBe(false);
  });
  it('lets only the candidate withdraw, and lets the candidate do nothing else', () => {
    expect(canMove('recruiter', 'applied', 'withdrawn')).toBe(false);
    expect(nextStatuses('candidate', 'offered')).toEqual(['withdrawn']);
  });
  it('treats hired, rejected and withdrawn as final', () => {
    for (const from of ['hired', 'rejected', 'withdrawn'] as const) {
      for (const to of STATUSES) {
        expect(canMove('recruiter', from, to) || canMove('candidate', from, to)).toBe(false);
      }
    }
  });
});

describe('pagination', () => {
  it('keeps microseconds through a round trip', () => {
    const cursor = { key: '2026-12-26 18:45:01.123456+05:30', id: ID };
    expect(decodeCursor(encodeCursor(cursor))).toEqual(cursor);
    expect(decodeCursor(encodeCursor({ key: '2026-12-26 13:15:01.123456+00', id: ID }))?.id).toBe(ID);
  });
  it.each(['garbage', encodeCursor({ key: "x'; DROP", id: ID }), Buffer.from('{"key":"1"}').toString('base64url')])(
    'rejects a tampered cursor: %s', (value) => {
      expect(() => decodeCursor(value)).toThrow('not valid');
    });
  it('reports a next page only when there is one', () => {
    const rows = [1, 2, 3].map((n) => ({ id: `${n}`, cursorKey: `${n}` }));
    expect(toPage(rows, 2)).toMatchObject({ items: [{ id: '1' }, { id: '2' }], nextCursor: expect.any(String) });
    expect(toPage(rows, 3).nextCursor).toBeNull();
  });
});

describe('tokens', () => {
  it('does not accept a resume link token as a login, or the reverse', async () => {
    expect(await verifyAccessToken(await signResumeToken(ID))).toBeUndefined();
    expect(await verifyResumeToken(await signAccessToken({ id: ID, role: 'admin' }))).toBeUndefined();
    expect(await verifyAccessToken(await signAccessToken({ id: ID, role: 'admin' }))).toEqual({ id: ID, role: 'admin' });
  });
});

it('writes the new status into the email', () => {
  const email = renderEmail({ template: 'statusChanged', to: 'a@b.c', name: 'Asha', jobTitle: 'Engineer', companyName: 'Acme', status: 'offered', applicationId: ID });
  expect(email.text).toContain('make you an offer');
  expect(email.text).toContain(`/applications/${ID}`);
});
