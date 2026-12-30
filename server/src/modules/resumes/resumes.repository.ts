import { many, maybeOne, one, type Db } from '../../db/pool.js';
import type { Resume } from './resumes.schemas.js';

const RESUME = 'id, file_name AS "fileName", size_bytes AS "sizeBytes", is_default AS "isDefault", created_at AS "createdAt"';

export const listForCandidate = (db: Db, candidateId: string) =>
  many<Resume>(db,
    `SELECT ${RESUME} FROM resumes WHERE candidate_id = $1 AND deleted_at IS NULL ORDER BY is_default DESC, created_at DESC`, [candidateId]);

/** Serializes changes to one candidate's resumes, so the limit and the single default hold under load. */
export const lockCandidate = (db: Db, candidateId: string) =>
  db.query('SELECT 1 FROM candidate_profiles WHERE user_id = $1 FOR UPDATE', [candidateId]);

export const insertResume = (db: Db, r: { candidateId: string; fileName: string; storageKey: string; mimeType: string; sizeBytes: number; isDefault: boolean }) =>
  one<Resume>(db,
    `INSERT INTO resumes (candidate_id, file_name, storage_key, mime_type, size_bytes, is_default)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING ${RESUME}`,
    [r.candidateId, r.fileName, r.storageKey, r.mimeType, r.sizeBytes, r.isDefault]);

export const findOwned = (db: Db, id: string, candidateId: string) =>
  maybeOne<Resume>(db, `SELECT ${RESUME} FROM resumes WHERE id = $1 AND candidate_id = $2 AND deleted_at IS NULL`, [id, candidateId]);

export const clearDefault = (db: Db, candidateId: string) =>
  db.query('UPDATE resumes SET is_default = false WHERE candidate_id = $1 AND is_default', [candidateId]);

export const setDefault = (db: Db, id: string) => db.query('UPDATE resumes SET is_default = true WHERE id = $1', [id]);

export const softDelete = (db: Db, id: string) =>
  db.query('UPDATE resumes SET deleted_at = now(), is_default = false WHERE id = $1', [id]);

/** The owner can always read a resume. A recruiter can once it was sent to their company. */
export const canRead = (db: Db, resumeId: string, userId: string) =>
  maybeOne(db,
    `SELECT 1 FROM resumes r WHERE r.id = $1 AND (
       (r.candidate_id = $2 AND r.deleted_at IS NULL) OR EXISTS (
         SELECT 1 FROM applications a JOIN jobs j ON j.id = a.job_id JOIN company_members m ON m.company_id = j.company_id
         WHERE a.resume_id = r.id AND m.user_id = $2))`, [resumeId, userId]);

export const findFile = (db: Db, id: string) =>
  maybeOne<{ fileName: string; storageKey: string; mimeType: string }>(db,
    'SELECT file_name AS "fileName", storage_key AS "storageKey", mime_type AS "mimeType" FROM resumes WHERE id = $1', [id]);
