import type { ErrorRequestHandler, RequestHandler } from 'express';
import multer from 'multer';
import pg from 'pg';
import { AppError, badRequest, conflict, notFound } from './errors.js';

// Constraints a user can hit through normal use, including when two requests race.
const CONSTRAINT_MESSAGES: Record<string, [code: string, message: string]> = {
  users_email_key: ['email_taken', 'An account with this email already exists.'],
  companies_slug_key: ['slug_taken', 'A company already uses this web address. Choose another.'],
  applications_one_per_job: ['already_applied', 'You have already applied to this job.'],
  company_members_pkey: ['already_member', 'This person is already in your company.'],
};

function toAppError(error: unknown): AppError | undefined {
  if (error instanceof AppError) return error;
  if (error instanceof multer.MulterError) {
    return error.code === 'LIMIT_FILE_SIZE'
      ? new AppError(413, 'file_too_large', 'The file is larger than 5 MB.')
      : badRequest('invalid_upload', 'Send one file in the "file" field.');
  }
  if (error instanceof pg.DatabaseError && error.constraint && CONSTRAINT_MESSAGES[error.constraint]) {
    return conflict(...CONSTRAINT_MESSAGES[error.constraint]!);
  }
  // Errors raised by Express itself, such as malformed JSON.
  const status = (error as { status?: unknown } | null)?.status;
  if (typeof status === 'number' && status >= 400 && status < 500) {
    return new AppError(status, 'bad_request', 'The request could not be read.');
  }
  return undefined;
}

export const notFoundHandler: RequestHandler = () => {
  throw notFound('Endpoint');
};

export const errorHandler: ErrorRequestHandler = (error, req, res, next) => {
  if (res.headersSent) return next(error);
  const known = toAppError(error);
  if (!known) req.log.error({ err: error }, 'Unhandled error');
  const { status, code, message, details } =
    known ?? new AppError(500, 'internal_error', 'Something went wrong on our side. Try again.');
  res.status(status).json({ error: { code, message, details, requestId: req.id } });
};
