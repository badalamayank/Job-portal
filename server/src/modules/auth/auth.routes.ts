import type { CookieOptions, Response } from 'express';
import { env } from '../../config/env.js';
import { route } from '../../http/route.js';
import { loginBody, registerBody, session, user } from './auth.schemas.js';
import * as auth from './auth.service.js';
import { REFRESH_TOKEN_DAYS } from './tokens.js';

const COOKIE = 'refresh_token';
// JavaScript cannot read this cookie, and other sites cannot send it.
const cookieOptions: CookieOptions = {
  httpOnly: true,
  sameSite: 'strict',
  secure: env.APP_URL.startsWith('https://'),
  path: '/api/v1/auth',
};

function sendSession(res: Response, result: Awaited<ReturnType<typeof auth.login>>) {
  res.cookie(COOKIE, result.refreshToken, { ...cookieOptions, maxAge: REFRESH_TOKEN_DAYS * 86_400_000 });
  return { accessToken: result.accessToken, user: result.user };
}

export const authRoutes = [
  route({
    method: 'post', path: '/auth/register', summary: 'Create an account', access: 'public', limitFailures: true,
    body: registerBody, response: session, status: 201,
    handler: async ({ body, res }) => sendSession(res, await auth.register(body)),
  }),
  route({
    method: 'post', path: '/auth/login', summary: 'Log in', access: 'public', limitFailures: true,
    body: loginBody, response: session,
    handler: async ({ body, res }) => sendSession(res, await auth.login(body)),
  }),
  route({
    method: 'post', path: '/auth/refresh', summary: 'Get a new access token using the refresh cookie', access: 'public',
    response: session,
    handler: async ({ req, res }) => sendSession(res, await auth.refresh(req.cookies[COOKIE])),
  }),
  route({
    method: 'post', path: '/auth/logout', summary: 'Log out', access: 'public',
    handler: async ({ req, res }) => {
      await auth.logout(req.cookies[COOKIE]);
      res.clearCookie(COOKIE, cookieOptions);
    },
  }),
  route({
    method: 'get', path: '/auth/me', summary: 'The logged-in user', access: 'any', response: user,
    handler: ({ user }) => auth.currentUser(user.id),
  }),
];
