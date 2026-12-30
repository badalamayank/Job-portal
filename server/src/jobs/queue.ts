import nodemailer from 'nodemailer';
import { PgBoss } from 'pg-boss';
import { env } from '../config/env.js';
import { pool, type Db } from '../db/pool.js';
import { logger } from '../logger.js';
import { deleteExpiredTokens } from '../modules/auth/auth.repository.js';
import { closeExpired } from '../modules/jobs/jobs.repository.js';
import { renderEmail, type EmailJob } from './emails.js';

const EMAIL = 'send-email';
const CLEANUP = 'cleanup';

// The queue lives in PostgreSQL, so there is no second service to run and jobs can join a transaction.
const boss = new PgBoss({ connectionString: env.DATABASE_URL, max: 3 });
boss.on('error', (err) => logger.error({ err }, 'Queue error'));

export async function startQueue({ work }: { work: boolean }) {
  await boss.start();
  await boss.createQueue(EMAIL, { retryLimit: 5, retryDelay: 30, retryBackoff: true });
  await boss.createQueue(CLEANUP);
  if (!work) return;

  const mailer = env.SMTP_URL ? nodemailer.createTransport(env.SMTP_URL) : undefined;
  await boss.work<EmailJob>(EMAIL, async ([job]) => {
    if (!job) return;
    const { to, template } = job.data;
    const message = { from: env.MAIL_FROM, to, ...renderEmail(job.data) };
    if (mailer) await mailer.sendMail(message);
    logger.info({ jobId: job.id, template, delivery: mailer ? 'smtp' : 'log' }, 'Email sent');
  });

  await boss.work(CLEANUP, async () => {
    const [jobs, tokens] = [await closeExpired(pool), await deleteExpiredTokens(pool)];
    logger.info({ closedJobs: jobs.length, deletedTokens: tokens.length }, 'Cleanup finished');
  });
  await boss.schedule(CLEANUP, '0 * * * *');
}

export const stopQueue = () => boss.stop();

/** Adds the email to the caller's transaction. It becomes visible to the worker only after COMMIT. */
export async function sendEmail(db: Db, email: EmailJob) {
  await boss.send(EMAIL, email, { db: { executeSql: (text, values) => db.query(text, values) } });
}
