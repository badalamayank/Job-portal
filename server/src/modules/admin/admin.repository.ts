import { many, maybeOne, one, type Db } from '../../db/pool.js';
import type { Cursor } from '../../http/pagination.js';
import type { AdminUser, Stats } from './admin.schemas.js';

const USER = 'id, email, full_name AS "fullName", role, is_active AS "isActive", created_at AS "createdAt"';

export const getStats = (db: Db) =>
  one<Stats>(db, `SELECT
    (SELECT count(*) FROM users WHERE role = 'candidate')::int AS candidates,
    (SELECT count(*) FROM users WHERE role = 'recruiter')::int AS recruiters,
    (SELECT count(*) FROM companies)::int AS companies,
    (SELECT count(*) FROM jobs WHERE status = 'open')::int AS "openJobs",
    (SELECT count(*) FROM applications)::int AS applications`);

export const listUsers = (db: Db, q: string | undefined, limit: number, cursor?: Cursor) =>
  many<AdminUser & { cursorKey: string }>(db,
    `SELECT ${USER}, created_at::text AS "cursorKey" FROM users
     WHERE ($1::text IS NULL OR strpos(email, lower($1)) > 0 OR strpos(lower(full_name), lower($1)) > 0)
       AND ($2::timestamptz IS NULL OR (created_at, id) < ($2::timestamptz, $3::uuid))
     ORDER BY created_at DESC, id DESC LIMIT $4`,
    [q || null, cursor?.key ?? null, cursor?.id ?? null, limit + 1]);

export const setActive = (db: Db, id: string, isActive: boolean) =>
  maybeOne<AdminUser>(db, `UPDATE users SET is_active = $2 WHERE id = $1 RETURNING ${USER}`, [id, isActive]);
