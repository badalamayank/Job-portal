import { pipeline } from 'node:stream/promises';
import { z } from 'zod';
import { route } from '../../http/route.js';
import { idParams } from '../../http/schemas.js';
import { resume, resumeLink } from './resumes.schemas.js';
import * as resumes from './resumes.service.js';

const candidate = ['candidate'] as const;

export const resumeRoutes = [
  route({
    method: 'get', path: '/resumes', summary: 'My resumes', access: candidate, response: z.array(resume),
    handler: ({ user }) => resumes.list(user.id),
  }),
  route({
    method: 'post', path: '/resumes', summary: 'Upload a PDF or .docx, up to 5 MB', access: candidate, upload: true,
    response: resume, status: 201,
    handler: ({ user, file }) => resumes.upload(user.id, file),
  }),
  route({
    method: 'post', path: '/resumes/:id/default', summary: 'Use this resume by default', access: candidate, params: idParams,
    handler: ({ user, params }) => resumes.makeDefault(user.id, params.id),
  }),
  route({
    method: 'delete', path: '/resumes/:id', summary: 'Delete a resume', access: candidate, params: idParams,
    handler: ({ user, params }) => resumes.remove(user.id, params.id),
  }),
  route({
    method: 'get', path: '/resumes/:id/link', summary: 'Get a download link that works for 5 minutes',
    access: ['candidate', 'recruiter'], params: idParams, response: resumeLink,
    handler: ({ user, params }) => resumes.createLink(user.id, params.id),
  }),
  route({
    method: 'get', path: '/resume-file', summary: 'Download a resume using a link token', access: 'public',
    query: z.object({ token: z.string().max(1000) }),
    handler: async ({ query, res }) => {
      const file = await resumes.openByToken(query.token);
      res.attachment(file.fileName).type(file.mimeType).set('Cache-Control', 'private, no-store');
      await pipeline(file.stream, res);
    },
  }),
];
