import { pool, transaction } from '../../db/pool.js';
import { badRequest, conflict, notFound } from '../../http/errors.js';
import { decodeCursor, toPage } from '../../http/pagination.js';
import { revokeAllForUser } from '../auth/auth.repository.js';
import { findJob, setStatus } from '../jobs/jobs.repository.js';
import * as repo from './admin.repository.js';

export const getStats = () => repo.getStats(pool);

export async function listUsers(query: { q?: string | undefined; limit: number; cursor?: string | undefined }) {
  return toPage(await repo.listUsers(pool, query.q, query.limit, decodeCursor(query.cursor)), query.limit);
}

/** A deactivated user is logged out once their current access token expires, within 15 minutes. */
export const setActive = (adminId: string, userId: string, isActive: boolean) =>
  transaction(async (db) => {
    if (adminId === userId) throw badRequest('own_account', 'You cannot deactivate your own account.');
    const user = await repo.setActive(db, userId, isActive);
    if (!user) throw notFound('User');
    if (!isActive) await revokeAllForUser(db, userId);
    return user;
  });

export async function closeJob(id: string) {
  const job = await findJob(pool, id);
  if (!job) throw notFound('Job');
  if (job.status !== 'open') throw conflict('not_open', 'Only an open job can be closed.');
  await setStatus(pool, id, 'closed');
}
