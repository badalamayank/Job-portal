import { z } from 'zod';
import { clearableText, timestamp } from '../../http/schemas.js';

const website = z.string().trim().max(300).transform((v) => v || null)
  .pipe(z.url({ protocol: /^https?$/, error: 'Enter a full address starting with https://' }).nullable())
  .nullable().optional();

export const companyBody = z.object({
  name: z.string().trim().min(1, 'Enter the company name.').max(120),
  slug: z.string().trim().min(2).max(60)
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'Use lowercase letters, numbers and single hyphens.'),
  description: clearableText(3000),
  website,
  location: clearableText(120),
});
export const companyPatch = companyBody.omit({ slug: true }).partial();

export const company = z.object({
  id: z.uuid(), name: z.string(), slug: z.string(), description: z.string().nullable(),
  website: z.string().nullable(), location: z.string().nullable(),
});
export const memberRole = z.enum(['owner', 'recruiter']);
export const myCompany = company.extend({ memberRole });

export const member = z.object({
  userId: z.uuid(), fullName: z.string(), email: z.string(), memberRole, createdAt: timestamp,
});
export const addMemberBody = z.object({ email: z.string().trim().toLowerCase().pipe(z.email('Enter a valid email address.')) });
export const memberParams = z.object({ id: z.uuid(), userId: z.uuid() });

export type Company = z.infer<typeof company>;
export type MyCompany = z.infer<typeof myCompany>;
export type Member = z.infer<typeof member>;
export type CompanyBody = z.infer<typeof companyBody>;
export type CompanyPatch = z.infer<typeof companyPatch>;
