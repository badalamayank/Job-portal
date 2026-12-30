import { Router, type Request, type RequestHandler, type Response } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { verifyAccessToken, type AuthUser, type Role } from '../modules/auth/tokens.js';
import { AppError, forbidden, unauthorized } from './errors.js';

/** 'public' needs no login, 'any' needs any logged-in user, and a list allows only those roles. */
type Access = 'public' | 'any' | readonly Role[];
type Output<S> = S extends z.ZodType ? z.output<S> : undefined;

interface Context<A, P, Q, B> {
  user: A extends 'public' ? undefined : AuthUser;
  params: Output<P>;
  query: Output<Q>;
  body: Output<B>;
  file: Express.Multer.File | undefined;
  req: Request;
  res: Response;
}

interface RouteSpec<A, P, Q, B, R> {
  method: 'get' | 'post' | 'put' | 'patch' | 'delete';
  path: string;
  summary: string;
  access: A;
  params?: P;
  query?: Q;
  body?: B;
  /** Omit for a 204 response, or when the handler writes the response itself. */
  response?: R;
  status?: number;
  upload?: boolean;
  /** Counts failed attempts per IP address, to slow down password guessing. */
  limitFailures?: boolean;
  handler: (ctx: Context<A, P, Q, B>) => Promise<R extends z.ZodType ? z.input<R> : void>;
}

export type AnyRoute = RouteSpec<Access, z.ZodType, z.ZodType, z.ZodType, z.ZodType>;

/**
 * One definition gives an endpoint its access rule, validation, response shape and documentation,
 * so the docs cannot drift from the code.
 */
export function route<
  const A extends Access,
  P extends z.ZodType | undefined = undefined,
  Q extends z.ZodType | undefined = undefined,
  B extends z.ZodType | undefined = undefined,
  R extends z.ZodType | undefined = undefined,
>(spec: RouteSpec<A, P, Q, B, R>): AnyRoute {
  return spec as unknown as AnyRoute;
}

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024, files: 1 } }).single('file');

function authorize(access: Access): RequestHandler {
  return async (req, _res, next) => {
    if (access !== 'public') {
      const header = req.headers.authorization;
      const user = header?.startsWith('Bearer ') ? await verifyAccessToken(header.slice(7)) : undefined;
      if (!user) throw unauthorized();
      if (access !== 'any' && !access.includes(user.role)) throw forbidden();
      req.user = user;
    }
    next();
  };
}

function parse(schema: z.ZodType | undefined, value: unknown) {
  if (!schema) return undefined;
  const result = schema.safeParse(value ?? {});
  if (result.success) return result.data;
  throw new AppError(422, 'validation_failed', 'Some fields need your attention.',
    result.error.issues.map((i) => ({ field: i.path.join('.'), message: i.message })));
}

export function buildRouter(routes: AnyRoute[], failureLimiter: RequestHandler): Router {
  const router = Router();
  for (const spec of routes) {
    const middleware: RequestHandler[] = [authorize(spec.access)];
    if (spec.limitFailures) middleware.unshift(failureLimiter);
    if (spec.upload) middleware.push(upload);

    router[spec.method](spec.path, ...middleware, async (req, res) => {
      const result = await spec.handler({
        user: req.user as AuthUser,
        params: parse(spec.params, req.params),
        query: parse(spec.query, req.query),
        body: parse(spec.body, req.body),
        file: req.file,
        req,
        res,
      });
      if (res.headersSent) return;
      if (!spec.response) return void res.status(204).end();
      // Parsing drops any field that is not in the schema, so internal columns never leak.
      res.status(spec.status ?? 200).json(spec.response.parse(result));
    });
  }
  return router;
}
