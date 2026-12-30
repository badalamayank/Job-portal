import { many, maybeOne, one, type Db } from '../../db/pool.js';
import type { Cursor } from '../../http/pagination.js';
import type { Applicant, ApplicationDetail, MyApplication } from './applications.schemas.js';
import type { ApplicationStatus } from './workflow.js';

const BASE = `a.id, a.status, a.created_at AS "createdAt", a.updated_at AS "updatedAt",
  json_build_object('id', j.id, 'title', j.title, 'companyName', c.name) AS job`;
const APPLICANT = `${BASE},
  json_build_object('fullName', u.full_name, 'email', u.email, 'headline', p.headline,
    'location', p.location, 'experienceYears', p.experience_years) AS candidate,
  json_build_object('id', r.id, 'fileName', r.file_name) AS resume`;
const JOB_JOINS = 'applications a JOIN jobs j ON j.id = a.job_id JOIN companies c ON c.id = j.company_id';
const PEOPLE_JOINS = `JOIN users u ON u.id = a.candidate_id JOIN candidate_profiles p ON p.user_id = u.id
  JOIN resumes r ON r.id = a.resume_id`;
const PAGE = '($2::timestamptz IS NULL OR (a.created_at, a.id) < ($2::timestamptz, $3::uuid))';

export const insertApplication = (db: Db, a: { jobId: string; candidateId: string; resumeId: string; coverLetter: string | null }) =>
  one<{ id: string }>(db,
    'INSERT INTO applications (job_id, candidate_id, resume_id, cover_letter) VALUES ($1, $2, $3, $4) RETURNING id',
    [a.jobId, a.candidateId, a.resumeId, a.coverLetter]);

export const insertHistory = (db: Db, h: { applicationId: string; from: ApplicationStatus | null; to: ApplicationStatus; changedBy: string; note: string | null }) =>
  db.query(
    'INSERT INTO application_status_history (application_id, from_status, to_status, changed_by, note) VALUES ($1, $2, $3, $4, $5)',
    [h.applicationId, h.from, h.to, h.changedBy, h.note]);

export const listForCandidate = (db: Db, candidateId: string, limit: number, cursor?: Cursor) =>
  many<MyApplication & { cursorKey: string }>(db,
    `SELECT ${BASE}, a.created_at::text AS "cursorKey" FROM ${JOB_JOINS}
     WHERE a.candidate_id = $1 AND ${PAGE} ORDER BY a.created_at DESC, a.id DESC LIMIT $4`,
    [candidateId, cursor?.key ?? null, cursor?.id ?? null, limit + 1]);

export const listForJob = (db: Db, jobId: string, status: ApplicationStatus | undefined, limit: number, cursor?: Cursor) =>
  many<Applicant & { cursorKey: string }>(db,
    `SELECT ${APPLICANT}, a.created_at::text AS "cursorKey" FROM ${JOB_JOINS} ${PEOPLE_JOINS}
     WHERE a.job_id = $1 AND ${PAGE} AND ($5::application_status IS NULL OR a.status = $5)
     ORDER BY a.created_at DESC, a.id DESC LIMIT $4`,
    [jobId, cursor?.key ?? null, cursor?.id ?? null, limit + 1, status ?? null]);

export const countByStatus = (db: Db, jobId: string) =>
  many<{ status: ApplicationStatus; count: number }>(db,
    'SELECT status, count(*)::int AS count FROM applications WHERE job_id = $1 GROUP BY status', [jobId]);

export const appliedJobs = (db: Db, candidateId: string) =>
  many<{ jobId: string; applicationId: string }>(db,
    'SELECT job_id AS "jobId", id AS "applicationId" FROM applications WHERE candidate_id = $1', [candidateId]);

const OWNERSHIP = `SELECT a.status, a.candidate_id AS "candidateId", j.company_id AS "companyId"
  FROM applications a JOIN jobs j ON j.id = a.job_id WHERE a.id = $1`;
interface Ownership { status: ApplicationStatus; candidateId: string; companyId: string }

export const findOwnership = (db: Db, id: string) => maybeOne<Ownership>(db, OWNERSHIP, [id]);

/** Locks the application so two people moving it at once cannot both succeed. */
export const lockApplication = (db: Db, id: string) => maybeOne<Ownership>(db, `${OWNERSHIP} FOR UPDATE OF a`, [id]);

export const setStatus = (db: Db, id: string, status: ApplicationStatus) =>
  db.query('UPDATE applications SET status = $2 WHERE id = $1', [id, status]);

export const findDetail = (db: Db, id: string) =>
  maybeOne<Omit<ApplicationDetail, 'nextStatuses' | 'history'>>(db,
    `SELECT ${APPLICANT}, a.cover_letter AS "coverLetter" FROM ${JOB_JOINS} ${PEOPLE_JOINS} WHERE a.id = $1`, [id]);

export const findHistory = (db: Db, id: string) =>
  many<ApplicationDetail['history'][number]>(db,
    `SELECT h.to_status AS "toStatus", h.note, u.full_name AS "changedBy", h.created_at AS "createdAt"
     FROM application_status_history h LEFT JOIN users u ON u.id = h.changed_by
     WHERE h.application_id = $1 ORDER BY h.id`, [id]);
