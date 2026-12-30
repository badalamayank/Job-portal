import { randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { pool, transaction, type Db } from '../../db/pool.js';
import { unauthorized } from '../../http/errors.js';
import { isTest } from '../../config/runtime.js';
import * as repo from './auth.repository.js';
import type { LoginBody, RegisterBody, User } from './auth.schemas.js';
import { hashToken, newRefreshToken, REFRESH_TOKEN_DAYS, signAccessToken } from './tokens.js';

const HASH_ROUNDS = isTest ? 4 : 12;
// Compared against when the email is unknown, so response time does not reveal who has an account.
const DUMMY_HASH = bcrypt.hashSync('no-such-user', HASH_ROUNDS);

async function startSession(db: Db, user: User, familyId: string = randomUUID()) {
  const refreshToken = newRefreshToken();
  await repo.insertRefreshToken(db, { userId: user.id, familyId, hash: hashToken(refreshToken), days: REFRESH_TOKEN_DAYS });
  return { user, accessToken: await signAccessToken(user), refreshToken };
}

export async function register(input: RegisterBody) {
  const passwordHash = await bcrypt.hash(input.password, HASH_ROUNDS);
  return transaction(async (db) => {
    const user = await repo.insertUser(db, { ...input, passwordHash });
    if (user.role === 'candidate') await repo.insertCandidateProfile(db, user.id);
    return startSession(db, user);
  });
}

export async function login({ email, password }: LoginBody) {
  const user = await repo.findUserByEmail(pool, email);
  const matches = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !matches) throw unauthorized('The email or password is wrong.');
  if (!user.isActive) throw unauthorized('This account has been deactivated.');
  return startSession(pool, user);
}

/** Swaps a refresh token for a new one. Each token works once. */
export async function refresh(refreshToken: string | undefined) {
  if (!refreshToken) throw unauthorized();
  const session = await transaction(async (db) => {
    const token = await repo.lockRefreshToken(db, hashToken(refreshToken));
    if (!token || token.expired) return undefined;
    if (token.revoked && !token.justRotated) {
      // An old token came back, so someone may have copied it. End this login everywhere.
      // Returning (not throwing) lets the transaction commit the revocation.
      await repo.revokeFamily(db, token.familyId);
      return undefined;
    }
    const user = await repo.findActiveUser(db, token.userId);
    if (!user) return undefined;
    await repo.revokeToken(db, token.id);
    return startSession(db, user, token.familyId);
  });
  if (!session) throw unauthorized('Your session has ended. Log in again.');
  return session;
}

export async function logout(refreshToken: string | undefined) {
  if (refreshToken) await repo.revokeFamilyByToken(pool, hashToken(refreshToken));
}

export async function currentUser(id: string) {
  const user = await repo.findActiveUser(pool, id);
  if (!user) throw unauthorized();
  return user;
}
