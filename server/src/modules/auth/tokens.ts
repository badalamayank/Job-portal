import { createHash, randomBytes } from 'node:crypto';
import { jwtVerify, SignJWT } from 'jose';
import { env } from '../../config/env.js';

export type Role = 'candidate' | 'recruiter' | 'admin';
export interface AuthUser { id: string; role: Role }

export const ACCESS_TOKEN_MINUTES = 15;
export const REFRESH_TOKEN_DAYS = 30;
export const RESUME_LINK_MINUTES = 5;

const secret = new TextEncoder().encode(env.JWT_SECRET);

// The audience keeps the two kinds of token apart: a resume link can never be used to log in.
const sign = (audience: 'api' | 'resume', subject: string, minutes: number, claims = {}) =>
  new SignJWT(claims)
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(subject)
    .setAudience(audience)
    .setIssuedAt()
    .setExpirationTime(`${minutes}m`)
    .sign(secret);

async function verify(audience: 'api' | 'resume', token: string) {
  try {
    return (await jwtVerify(token, secret, { audience, algorithms: ['HS256'] })).payload;
  } catch {
    return undefined;
  }
}

export const signAccessToken = (user: AuthUser) => sign('api', user.id, ACCESS_TOKEN_MINUTES, { role: user.role });

export async function verifyAccessToken(token: string): Promise<AuthUser | undefined> {
  const payload = await verify('api', token);
  return payload?.sub ? { id: payload.sub, role: payload.role as Role } : undefined;
}

export const signResumeToken = (resumeId: string) => sign('resume', resumeId, RESUME_LINK_MINUTES);
export const verifyResumeToken = async (token: string) => (await verify('resume', token))?.sub;

/** Refresh tokens are random strings. Only the hash is stored, so a leaked database cannot log anyone in. */
export const newRefreshToken = () => randomBytes(32).toString('base64url');
export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');
