import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { pool, transaction } from '../../db/pool.js';
import { AppError, badRequest, conflict, notFound } from '../../http/errors.js';
import { storage } from '../../storage/storage.js';
import { signResumeToken, verifyResumeToken } from '../auth/tokens.js';
import * as repo from './resumes.repository.js';

const MAX_RESUMES = 5;

// Checked against the file's own bytes. The name and type sent by the browser can be faked.
const FORMATS = [
  { ext: '.pdf', magic: Buffer.from('%PDF-'), mimeType: 'application/pdf' },
  { ext: '.docx', magic: Buffer.from([0x50, 0x4b, 0x03, 0x04]), mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' },
];

export const list = (candidateId: string) => repo.listForCandidate(pool, candidateId);

export async function upload(candidateId: string, file: Express.Multer.File | undefined) {
  if (!file) throw badRequest('file_required', 'Choose a file to upload.');
  // Browsers send the name as UTF-8, but multer reads it as Latin-1.
  const fileName = path.basename(Buffer.from(file.originalname, 'latin1').toString('utf8')).slice(-200);
  const format = FORMATS.find((f) =>
    f.ext === path.extname(fileName).toLowerCase() && file.buffer.subarray(0, f.magic.length).equals(f.magic));
  if (!format) throw new AppError(415, 'unsupported_file', 'Upload a PDF or Word (.docx) file.');

  const storageKey = `resumes/${candidateId}/${randomUUID()}${format.ext}`;
  await storage.save(storageKey, file.buffer);
  try {
    return await transaction(async (db) => {
      await repo.lockCandidate(db, candidateId);
      const existing = await repo.listForCandidate(db, candidateId);
      if (existing.length >= MAX_RESUMES) throw conflict('resume_limit', `You can keep ${MAX_RESUMES} resumes. Delete one first.`);
      return repo.insertResume(db, {
        candidateId, fileName, storageKey, mimeType: format.mimeType, sizeBytes: file.size, isDefault: existing.length === 0,
      });
    });
  } catch (error) {
    await storage.remove(storageKey);
    throw error;
  }
}

export const makeDefault = (candidateId: string, id: string) =>
  transaction(async (db) => {
    await repo.lockCandidate(db, candidateId);
    if (!(await repo.findOwned(db, id, candidateId))) throw notFound('Resume');
    await repo.clearDefault(db, candidateId);
    await repo.setDefault(db, id);
  });

/** Hides the resume. Employers who already received it keep access. */
export const remove = (candidateId: string, id: string) =>
  transaction(async (db) => {
    await repo.lockCandidate(db, candidateId);
    const resume = await repo.findOwned(db, id, candidateId);
    if (!resume) throw notFound('Resume');
    await repo.softDelete(db, id);
    const [next] = await repo.listForCandidate(db, candidateId);
    if (resume.isDefault && next) await repo.setDefault(db, next.id);
  });

export async function createLink(userId: string, id: string) {
  if (!(await repo.canRead(pool, id, userId))) throw notFound('Resume');
  return { url: `/api/v1/resume-file?token=${await signResumeToken(id)}` };
}

export async function openByToken(token: string) {
  const id = await verifyResumeToken(token);
  if (!id) throw new AppError(403, 'link_expired', 'This link has expired. Open the resume again.');
  const file = await repo.findFile(pool, id);
  const stream = file && (await storage.open(file.storageKey));
  if (!stream) throw notFound('File');
  return { ...file, stream };
}
