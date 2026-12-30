import { z } from 'zod';
import { clearableText, idParams } from '../../http/schemas.js';
import { jobSummary } from '../jobs/jobs.schemas.js';

export const profile = z.object({
  headline: z.string().nullable(), bio: z.string().nullable(), location: z.string().nullable(), experienceYears: z.number(),
});
export const profilePatch = z.object({
  headline: clearableText(150), bio: clearableText(3000), location: clearableText(120),
  experienceYears: z.number().int().min(0).max(60).optional(),
});
export const savedJobs = z.array(jobSummary);
export const savedJobParams = idParams;

export type Profile = z.infer<typeof profile>;
export type ProfilePatch = z.infer<typeof profilePatch>;
