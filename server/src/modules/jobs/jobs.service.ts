import { pool, transaction, type Db } from '../../db/pool.js';
import { AppError, conflict, notFound } from '../../http/errors.js';
import { decodeCursor, toPage } from '../../http/pagination.js';
import { requireMember } from '../companies/companies.service.js';
import * as repo from './jobs.repository.js';
import type { JobBody, JobPatch, SearchQuery } from './jobs.schemas.js';

export async function search(filters: SearchQuery) {
  const cursor = decodeCursor(filters.cursor, filters.q && filters.sort === 'relevance' ? 'number' : 'timestamp');
  return toPage(await repo.search(pool, filters, cursor), filters.limit);
}

/** Closed jobs stay visible, because candidates still need to read what they applied to. Drafts do not. */
export async function getPublic(id: string) {
  const job = await repo.findJob(pool, id);
  if (!job || job.status === 'draft') throw notFound('Job');
  return job;
}

export async function getManaged(db: Db, userId: string, id: string) {
  const job = await repo.findJob(db, id);
  if (!job) throw notFound('Job');
  await requireMember(db, job.company.id, userId, 'Job');
  return job;
}

export async function listForCompany(userId: string, companyId: string) {
  await requireMember(pool, companyId, userId);
  return repo.listForCompany(pool, companyId);
}

export const create = (userId: string, companyId: string, input: JobBody) =>
  transaction(async (db) => {
    await requireMember(db, companyId, userId);
    const id = await repo.insertJob(db, companyId, userId, input);
    await repo.replaceSkills(db, id, input.skills);
    return (await repo.findJob(db, id))!;
  });

export const update = (userId: string, id: string, patch: JobPatch) =>
  transaction(async (db) => {
    const job = await getManaged(db, userId, id);
    // One end of the range may be stored already, so check the combined result.
    const { salaryMin, salaryMax } = { ...job, ...patch };
    if (salaryMin != null && salaryMax != null && salaryMax < salaryMin) {
      throw new AppError(422, 'validation_failed', 'Some fields need your attention.',
        [{ field: 'salaryMax', message: 'The maximum must be at least the minimum.' }]);
    }
    await repo.updateJob(db, id, patch);
    if (patch.skills) await repo.replaceSkills(db, id, patch.skills);
    return (await repo.findJob(db, id))!;
  });

export const publish = (userId: string, id: string) =>
  transaction(async (db) => {
    const job = await getManaged(db, userId, id);
    if (job.status === 'open') throw conflict('already_open', 'This job is already open.');
    await repo.publish(db, id);
    return (await repo.findJob(db, id))!;
  });

export const close = (userId: string, id: string) =>
  transaction(async (db) => {
    const job = await getManaged(db, userId, id);
    if (job.status !== 'open') throw conflict('not_open', 'Only an open job can be closed.');
    await repo.setStatus(db, id, 'closed');
    return (await repo.findJob(db, id))!;
  });

export const listSkills = () => repo.listSkills(pool);
