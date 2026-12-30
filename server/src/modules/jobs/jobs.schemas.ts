import { z } from 'zod';
import { clearableText, page, pageQuery, timestamp } from '../../http/schemas.js';

export const employmentType = z.enum(['full_time', 'part_time', 'contract', 'internship']);
export const workMode = z.enum(['onsite', 'hybrid', 'remote']);
export const jobStatus = z.enum(['draft', 'open', 'closed']);

const salary = z.number().int().min(0).max(1_000_000_000).nullable().optional();

const jobFields = z.object({
  title: z.string().trim().min(3, 'Use at least 3 characters.').max(150),
  description: z.string().trim().min(20, 'Describe the job in at least 20 characters.').max(20_000),
  location: clearableText(120),
  employmentType,
  workMode,
  minExperience: z.number().int().min(0).max(60),
  salaryMin: salary,
  salaryMax: salary,
  skills: z.array(z.string().trim().min(1).max(50)).max(15, 'Add at most 15 skills.'),
});
const salaryInOrder = (j: { salaryMin?: number | null; salaryMax?: number | null }) =>
  j.salaryMin == null || j.salaryMax == null || j.salaryMax >= j.salaryMin;
const salaryError = { path: ['salaryMax'], error: 'The maximum must be at least the minimum.' };

export const jobBody = jobFields.refine(salaryInOrder, salaryError);
export const jobPatch = jobFields.partial().refine(salaryInOrder, salaryError);

export const searchQuery = pageQuery.extend({
  q: z.string().trim().max(200).optional(),
  location: z.string().trim().max(120).optional(),
  workMode: workMode.optional(),
  employmentType: employmentType.optional(),
  /** Comma-separated names. A job matches if it needs any of them. */
  skills: z.string().max(500).transform((v) => v.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean)).optional(),
  /** Jobs open to someone with this many years. */
  experience: z.coerce.number().int().min(0).max(60).optional(),
  minSalary: z.coerce.number().int().min(0).optional(),
  company: z.string().max(60).optional(),
  sort: z.enum(['relevance', 'newest']).default('relevance'),
});

export const jobSummary = z.object({
  id: z.uuid(),
  title: z.string(),
  location: z.string().nullable(),
  employmentType,
  workMode,
  minExperience: z.number(),
  salaryMin: z.number().nullable(),
  salaryMax: z.number().nullable(),
  salaryCurrency: z.string(),
  status: jobStatus,
  publishedAt: timestamp.nullable(),
  expiresAt: timestamp.nullable(),
  company: z.object({ id: z.uuid(), name: z.string(), slug: z.string() }),
  skills: z.array(z.string()),
});
export const jobDetail = jobSummary.extend({ description: z.string() });
export const jobPage = page(jobSummary);
export const managedJob = jobSummary.extend({ applicationCount: z.number(), newCount: z.number() });

export type JobBody = z.infer<typeof jobBody>;
export type JobPatch = z.infer<typeof jobPatch>;
export type SearchQuery = z.infer<typeof searchQuery>;
export type JobSummary = z.infer<typeof jobSummary>;
export type JobDetail = z.infer<typeof jobDetail>;
export type JobPage = z.infer<typeof jobPage>;
export type ManagedJob = z.infer<typeof managedJob>;
export type JobStatus = z.infer<typeof jobStatus>;
