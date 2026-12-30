import { z } from 'zod';
import { clearableText, page, pageQuery, timestamp } from '../../http/schemas.js';
import { STATUSES } from './workflow.js';

export const applicationStatus = z.enum(STATUSES);

export const applyBody = z.object({ resumeId: z.uuid('Choose a resume.'), coverLetter: clearableText(5000) });
export const moveBody = z.object({ status: applicationStatus, note: clearableText(1000) });
export const applicantsQuery = pageQuery.extend({ status: applicationStatus.optional() });

const base = z.object({
  id: z.uuid(), status: applicationStatus, createdAt: timestamp, updatedAt: timestamp,
  job: z.object({ id: z.uuid(), title: z.string(), companyName: z.string() }),
});
export const myApplication = base;
export const applicant = base.extend({
  candidate: z.object({
    fullName: z.string(), email: z.string(), headline: z.string().nullable(), location: z.string().nullable(), experienceYears: z.number(),
  }),
  resume: z.object({ id: z.uuid(), fileName: z.string() }),
});
export const applicationDetail = applicant.extend({
  coverLetter: z.string().nullable(),
  /** Moves the current user may make from here. */
  nextStatuses: z.array(applicationStatus),
  history: z.array(z.object({
    toStatus: applicationStatus, note: z.string().nullable(), changedBy: z.string().nullable(), createdAt: timestamp,
  })),
});
export const myApplicationPage = page(myApplication);
export const applicantPage = page(applicant);
export const statusCounts = z.record(applicationStatus, z.number());
export const appliedJobs = z.array(z.object({ jobId: z.uuid(), applicationId: z.uuid() }));

export type ApplyBody = z.infer<typeof applyBody>;
export type MoveBody = z.infer<typeof moveBody>;
export type MyApplication = z.infer<typeof myApplication>;
export type Applicant = z.infer<typeof applicant>;
export type ApplicationDetail = z.infer<typeof applicationDetail>;
export type StatusCounts = z.infer<typeof statusCounts>;
export type { ApplicationStatus } from './workflow.js';
