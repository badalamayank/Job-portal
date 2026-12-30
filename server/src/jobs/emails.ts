import { env } from '../config/env.js';
import type { ApplicationStatus } from '../modules/applications/workflow.js';

export type EmailJob = { to: string; name: string; jobTitle: string } & (
  | { template: 'applicationReceived'; companyName: string }
  | { template: 'newApplicant'; jobId: string }
  | { template: 'statusChanged'; companyName: string; status: ApplicationStatus; applicationId: string }
);

const STATUS_TEXT: Partial<Record<ApplicationStatus, string>> = {
  shortlisted: 'You have been shortlisted.',
  interview: 'You have moved to the interview stage. The team will contact you to arrange it.',
  offered: 'The team would like to make you an offer.',
  hired: 'You are hired. Congratulations!',
  rejected: 'The team has decided not to take your application further.',
};

/** Plain text on purpose: names and job titles come from users, and text cannot carry markup. */
export function renderEmail(job: EmailJob): { subject: string; text: string } {
  switch (job.template) {
    case 'applicationReceived':
      return {
        subject: `Application sent: ${job.jobTitle}`,
        text: `Hi ${job.name},\n\nYour application for ${job.jobTitle} at ${job.companyName} has been sent.\n\nTrack it here: ${env.APP_URL}/applications`,
      };
    case 'newApplicant':
      return {
        subject: `New applicant: ${job.jobTitle}`,
        text: `${job.name} applied for ${job.jobTitle}.\n\nReview applicants: ${env.APP_URL}/recruiter/jobs/${job.jobId}`,
      };
    case 'statusChanged':
      return {
        subject: `Update on your application: ${job.jobTitle}`,
        text: `Hi ${job.name},\n\n${STATUS_TEXT[job.status] ?? 'Your application has been updated.'}\n\n${job.jobTitle} at ${job.companyName}\n${env.APP_URL}/applications/${job.applicationId}`,
      };
  }
}
