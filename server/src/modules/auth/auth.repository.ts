import { many, maybeOne, one, type Db } from '../../db/pool.js';
import type { User } from './auth.schemas.js';

const USER = 'id, email, full_name AS "fullName", role';

export const insertUser = (db: Db, u: { email: string; passwordHash: string; fullName: string; role: string }) =>
  one<User>(db, `INSERT INTO users (email, password_hash, full_name, role) VALUES ($1, $2, $3, $4) RETURNING ${USER}`,
    [u.email, u.passwordHash, u.fullName, u.role]);

export const insertCandidateProfile = (db: Db, userId: string) =>
  db.query('INSERT INTO candidate_profiles (user_id) VALUES ($1)', [userId]);

export const findUserByEmail = (db: Db, email: string) =>
  maybeOne<User & { passwordHash: string; isActive: boolean }>(db,
    `SELECT ${USER}, password_hash AS "passwordHash", is_active AS "isActive" FROM users WHERE email = $1`, [email]);

export const findActiveUser = (db: Db, id: string) =>
  maybeOne<User>(db, `SELECT ${USER} FROM users WHERE id = $1 AND is_active`, [id]);

export const insertRefreshToken = (db: Db, t: { userId: string; familyId: string; hash: string; days: number }) =>
  db.query(
    `INSERT INTO refresh_tokens (user_id, family_id, token_hash, expires_at)
     VALUES ($1, $2, $3, now() + make_interval(days => $4))`,
    [t.userId, t.familyId, t.hash, t.days]);

/** Locks the row so two requests with the same token are handled one after the other. */
export const lockRefreshToken = (db: Db, hash: string) =>
  maybeOne<{ id: string; userId: string; familyId: string; expired: boolean; revoked: boolean; justRotated: boolean }>(db,
    `SELECT id, user_id AS "userId", family_id AS "familyId", expires_at <= now() AS expired,
            revoked_at IS NOT NULL AS revoked,
            -- A reload can drop the reply that carried the new token. Allow a short retry,
            -- but only while the login itself is still active.
            coalesce(revoked_at > now() - interval '10 seconds', false) AND EXISTS (
              SELECT 1 FROM refresh_tokens live WHERE live.family_id = t.family_id AND live.revoked_at IS NULL
            ) AS "justRotated"
     FROM refresh_tokens t WHERE token_hash = $1 FOR UPDATE`, [hash]);

export const revokeToken = (db: Db, id: string) =>
  db.query('UPDATE refresh_tokens SET revoked_at = now() WHERE id = $1 AND revoked_at IS NULL', [id]);

export const revokeFamily = (db: Db, familyId: string) =>
  db.query('UPDATE refresh_tokens SET revoked_at = now() WHERE family_id = $1 AND revoked_at IS NULL', [familyId]);

export const revokeFamilyByToken = (db: Db, hash: string) =>
  db.query(
    `UPDATE refresh_tokens SET revoked_at = now() WHERE revoked_at IS NULL
     AND family_id = (SELECT family_id FROM refresh_tokens WHERE token_hash = $1)`, [hash]);

export const revokeAllForUser = (db: Db, userId: string) =>
  db.query('UPDATE refresh_tokens SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL', [userId]);

export const deleteExpiredTokens = (db: Db) =>
  many<{ id: string }>(db, 'DELETE FROM refresh_tokens WHERE expires_at < now() RETURNING id');
