import { route } from '../../http/route.js';
import { profile, profilePatch, savedJobParams, savedJobs } from './candidates.schemas.js';
import * as candidates from './candidates.service.js';

const candidate = ['candidate'] as const;

export const candidateRoutes = [
  route({
    method: 'get', path: '/profile', summary: 'My profile', access: candidate, response: profile,
    handler: ({ user }) => candidates.getProfile(user.id),
  }),
  route({
    method: 'patch', path: '/profile', summary: 'Edit my profile', access: candidate, body: profilePatch, response: profile,
    handler: ({ user, body }) => candidates.updateProfile(user.id, body),
  }),
  route({
    method: 'get', path: '/saved-jobs', summary: 'My saved jobs', access: candidate, response: savedJobs,
    handler: ({ user }) => candidates.listSaved(user.id),
  }),
  route({
    method: 'put', path: '/saved-jobs/:id', summary: 'Save a job', access: candidate, params: savedJobParams,
    handler: ({ user, params }) => candidates.saveJob(user.id, params.id),
  }),
  route({
    method: 'delete', path: '/saved-jobs/:id', summary: 'Remove a saved job', access: candidate, params: savedJobParams,
    handler: ({ user, params }) => candidates.unsaveJob(user.id, params.id),
  }),
];
