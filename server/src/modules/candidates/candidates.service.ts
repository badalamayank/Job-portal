import { pool } from '../../db/pool.js';
import { getPublic } from '../jobs/jobs.service.js';
import * as repo from './candidates.repository.js';
import type { ProfilePatch } from './candidates.schemas.js';

export const getProfile = (userId: string) => repo.getProfile(pool, userId);
export const updateProfile = (userId: string, patch: ProfilePatch) => repo.updateProfile(pool, userId, patch);
export const listSaved = (userId: string) => repo.listSaved(pool, userId);

export async function saveJob(userId: string, jobId: string) {
  await getPublic(jobId); // Drafts and unknown jobs are "not found".
  await repo.saveJob(pool, userId, jobId);
}

export async function unsaveJob(userId: string, jobId: string) {
  await repo.unsaveJob(pool, userId, jobId);
}
