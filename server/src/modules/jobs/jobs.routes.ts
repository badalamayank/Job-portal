import { z } from 'zod';
import { pool } from '../../db/pool.js';
import { route } from '../../http/route.js';
import { idParams } from '../../http/schemas.js';
import { jobBody, jobDetail, jobPage, jobPatch, managedJob, searchQuery } from './jobs.schemas.js';
import * as jobs from './jobs.service.js';

const recruiter = ['recruiter'] as const;

export const jobRoutes = [
  route({
    method: 'get', path: '/jobs', summary: 'Search open jobs', access: 'public',
    query: searchQuery, response: jobPage,
    handler: ({ query }) => jobs.search(query),
  }),
  route({
    method: 'get', path: '/jobs/:id', summary: 'Read a job', access: 'public', params: idParams, response: jobDetail,
    handler: ({ params }) => jobs.getPublic(params.id),
  }),
  route({
    method: 'get', path: '/skills', summary: 'Skill names, for suggestions', access: 'public', response: z.array(z.string()),
    handler: () => jobs.listSkills(),
  }),
  route({
    method: 'get', path: '/companies/:id/jobs', summary: "All of a company's jobs, with application counts", access: recruiter,
    params: idParams, response: z.array(managedJob),
    handler: ({ user, params }) => jobs.listForCompany(user.id, params.id),
  }),
  route({
    method: 'post', path: '/companies/:id/jobs', summary: 'Create a draft job', access: recruiter,
    params: idParams, body: jobBody, response: jobDetail, status: 201,
    handler: ({ user, params, body }) => jobs.create(user.id, params.id, body),
  }),
  route({
    method: 'get', path: '/manage/jobs/:id', summary: 'Read my own job, drafts included', access: recruiter,
    params: idParams, response: jobDetail,
    handler: ({ user, params }) => jobs.getManaged(pool, user.id, params.id),
  }),
  route({
    method: 'patch', path: '/jobs/:id', summary: 'Edit a job', access: recruiter,
    params: idParams, body: jobPatch, response: jobDetail,
    handler: ({ user, params, body }) => jobs.update(user.id, params.id, body),
  }),
  route({
    method: 'post', path: '/jobs/:id/publish', summary: 'Open a job for 45 days', access: recruiter,
    params: idParams, response: jobDetail,
    handler: ({ user, params }) => jobs.publish(user.id, params.id),
  }),
  route({
    method: 'post', path: '/jobs/:id/close', summary: 'Stop accepting applications', access: recruiter,
    params: idParams, response: jobDetail,
    handler: ({ user, params }) => jobs.close(user.id, params.id),
  }),
];
