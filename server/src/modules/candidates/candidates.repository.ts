import { assignments, many, one, type Db } from '../../db/pool.js';
import { JOB_SUMMARY } from '../jobs/jobs.repository.js';
import type { JobSummary } from '../jobs/jobs.schemas.js';
import type { Profile, ProfilePatch } from './candidates.schemas.js';

const PROFILE = 'headline, bio, location, experience_years AS "experienceYears"';

export const getProfile = (db: Db, userId: string) =>
  one<Profile>(db, `SELECT ${PROFILE} FROM candidate_profiles WHERE user_id = $1`, [userId]);

export const updateProfile = (db: Db, userId: string, p: ProfilePatch) => {
  const set = assignments({ headline: p.headline, bio: p.bio, location: p.location, experience_years: p.experienceYears }, 2);
  return one<Profile>(db,
    `UPDATE candidate_profiles SET ${set.sql || 'updated_at = now()'} WHERE user_id = $1 RETURNING ${PROFILE}`, [userId, ...set.values]);
};

export const listSaved = (db: Db, userId: string) =>
  many<JobSummary>(db,
    `SELECT ${JOB_SUMMARY} FROM saved_jobs sj JOIN jobs j ON j.id = sj.job_id JOIN companies c ON c.id = j.company_id
     WHERE sj.candidate_id = $1 AND j.status <> 'draft' ORDER BY sj.created_at DESC LIMIT 200`, [userId]);

export const saveJob = (db: Db, userId: string, jobId: string) =>
  db.query('INSERT INTO saved_jobs (candidate_id, job_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [userId, jobId]);

export const unsaveJob = (db: Db, userId: string, jobId: string) =>
  db.query('DELETE FROM saved_jobs WHERE candidate_id = $1 AND job_id = $2', [userId, jobId]);
