import { z } from 'zod';
import { badRequest } from './errors.js';

// The sort key stays exactly as PostgreSQL printed it. A JavaScript Date would drop
// microseconds and could skip or repeat rows between pages.
const cursorSchema = z.object({ key: z.string(), id: z.uuid() });
export type Cursor = z.infer<typeof cursorSchema>;

export function encodeCursor(cursor: Cursor): string {
  return Buffer.from(JSON.stringify(cursor)).toString('base64url');
}

export function decodeCursor(value: string | undefined, keyType: 'timestamp' | 'number' = 'timestamp'): Cursor | undefined {
  if (!value) return undefined;
  try {
    const cursor = cursorSchema.parse(JSON.parse(Buffer.from(value, 'base64url').toString()));
    const valid = keyType === 'number' ? Number.isFinite(Number(cursor.key)) : !Number.isNaN(Date.parse(cursor.key.replace(' ', 'T').replace(/([+-]\d\d)$/, '$1:00')));
    if (valid) return cursor;
  } catch { /* reported below */ }
  throw badRequest('invalid_cursor', 'The page cursor is not valid. Start again from the first page.');
}

/** Repositories fetch limit + 1 rows. The extra row only tells us whether another page exists. */
export function toPage<T extends { id: string; cursorKey: string }>(rows: T[], limit: number) {
  const items = rows.slice(0, limit);
  const last = items.at(-1);
  return { items, nextCursor: rows.length > limit && last ? encodeCursor({ key: last.cursorKey, id: last.id }) : null };
}
