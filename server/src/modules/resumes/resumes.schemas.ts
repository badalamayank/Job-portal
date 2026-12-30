import { z } from 'zod';
import { timestamp } from '../../http/schemas.js';

export const resume = z.object({
  id: z.uuid(), fileName: z.string(), sizeBytes: z.number(), isDefault: z.boolean(), createdAt: timestamp,
});
export const resumeLink = z.object({ url: z.string() });
export type Resume = z.infer<typeof resume>;
