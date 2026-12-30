import { z } from 'zod';

export const idParams = z.object({ id: z.uuid() });
export const timestamp = z.iso.datetime();

export const pageQuery = z.object({
  cursor: z.string().max(300).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const page = <T extends z.ZodType>(item: T) =>
  z.object({ items: z.array(item), nextCursor: z.string().nullable() });

/** Optional text where a blank value means "clear this field". */
export const clearableText = (max: number) =>
  z.string().trim().max(max).transform((v) => v || null).nullable().optional();
