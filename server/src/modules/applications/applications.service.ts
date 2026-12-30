import { pool, transaction, type Db } from '../../db/pool.js';
import { badRequest, conflict, notFound } from '../../http/errors.js';
import { decodeCursor, toPage } from '../../http/pagination.js';
import { sendEmail } from '../../jobs/queue.js';
import type { AuthUser } from '../auth/tokens.js';
import { findMembership } from '../companies/companies.repository.js';
import { lockAcceptingJob } from '../jobs/jobs.repository.js';
import { getManaged } from '../jobs/jobs.service.js';
import { findOwned } from '../resumes/resumes.repository.js';
import * as repo from './applications.repository.js';
import type { ApplyBody, MoveBody } from './applications.schemas.js';
import { canMove, nextStatuses, STATUSES, type Actor, type ApplicationStatus } from './workflow.js';

export const apply = (userId: string, jobId: string, input: ApplyBody) =>
  transaction(async (db) => {
    const job = await lockAcceptingJob(db, jobId);
    if (!job) throw conflict('job_not_open', 'This job is not accepting applications.');
    if (!(await findOwned(db, input.resumeId, userId))) throw badRequest('resume_not_found', 'Choose one of your own resumes.');

    const { id } = await repo.insertApplication(db, { jobId, candidateId: userId, resumeId: input.resumeId, coverLetter: input.coverLetter ?? null });
    await repo.insertHistory(db, { applicationId: id, from: null, to: 'applied', changedBy: userId, note: null });

    const application = await detail(db, id, 'candidate');
    // Queued in the same transaction: if saving fails, no email goes out.
    await sendEmail(db, { template: 'applicationReceived', to: application.candidate.email, name: application.candidate.fullName, jobTitle: job.title, companyName: job.companyName });
    if (job.recruiterEmail) {
      await sendEmail(db, { template: 'newApplicant', to: job.recruiterEmail, name: application.candidate.fullName, jobTitle: job.title, jobId });
    }
    return application;
  });

async function detail(db: Db, id: string, actor: Actor) {
  const application = await repo.findDetail(db, id);
  if (!application) throw notFound('Application');
  const history = await repo.findHistory(db, id);
  return {
    ...application,
    // Notes are written for the hiring team, so candidates do not see them.
    history: actor === 'candidate' ? history.map((h) => ({ ...h, note: null, changedBy: null })) : history,
    nextStatuses: nextStatuses(actor, application.status),
  };
}

/** Works out how this user relates to the application, or reports it as missing. */
async function actorFor(db: Db, user: AuthUser, application: { candidateId: string; companyId: string } | undefined): Promise<Actor> {
  if (application?.candidateId === user.id) return 'candidate';
  if (application && user.role === 'recruiter' && (await findMembership(db, application.companyId, user.id))) return 'recruiter';
  throw notFound('Application');
}

export const get = async (user: AuthUser, id: string) =>
  detail(pool, id, await actorFor(pool, user, await repo.findOwnership(pool, id)));

export const move = (user: AuthUser, id: string, { status, note }: MoveBody) =>
  transaction(async (db) => {
    const current = await repo.lockApplication(db, id);
    const actor = await actorFor(db, user, current);
    const from = current!.status;
    if (!canMove(actor, from, status)) {
      throw conflict('invalid_transition', `An application that is ${from} cannot be moved to ${status}.`);
    }
    await repo.setStatus(db, id, status);
    await repo.insertHistory(db, { applicationId: id, from, to: status, changedBy: user.id, note: note ?? null });

    const application = await detail(db, id, actor);
    if (actor === 'recruiter') {
      await sendEmail(db, {
        template: 'statusChanged', to: application.candidate.email, name: application.candidate.fullName,
        jobTitle: application.job.title, companyName: application.job.companyName, status, applicationId: id,
      });
    }
    return application;
  });

export async function listMine(userId: string, page: { limit: number; cursor?: string | undefined }) {
  return toPage(await repo.listForCandidate(pool, userId, page.limit, decodeCursor(page.cursor)), page.limit);
}

export const listAppliedJobs = (userId: string) => repo.appliedJobs(pool, userId);

export async function listForJob(userId: string, jobId: string, query: { limit: number; cursor?: string | undefined; status?: ApplicationStatus | undefined }) {
  await getManaged(pool, userId, jobId);
  return toPage(await repo.listForJob(pool, jobId, query.status, query.limit, decodeCursor(query.cursor)), query.limit);
}

export async function countsForJob(userId: string, jobId: string) {
  await getManaged(pool, userId, jobId);
  const rows = await repo.countByStatus(pool, jobId);
  return Object.fromEntries(STATUSES.map((s) => [s, rows.find((r) => r.status === s)?.count ?? 0])) as Record<ApplicationStatus, number>;
}
