import { z } from 'zod';
import { page, pageQuery, timestamp } from '../../http/schemas.js';

export const stats = z.object({
  candidates: z.number(), recruiters: z.number(), companies: z.number(), openJobs: z.number(), applications: z.number(),
});
export const adminUser = z.object({
  id: z.uuid(), email: z.string(), fullName: z.string(), role: z.enum(['candidate', 'recruiter', 'admin']),
  isActive: z.boolean(), createdAt: timestamp,
});
export const usersQuery = pageQuery.extend({ q: z.string().trim().max(100).optional() });
export const userPage = page(adminUser);
export const userPatch = z.object({ isActive: z.boolean() });

export type Stats = z.infer<typeof stats>;
export type AdminUser = z.infer<typeof adminUser>;
