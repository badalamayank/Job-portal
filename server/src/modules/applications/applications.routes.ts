import { route } from '../../http/route.js';
import { idParams, pageQuery } from '../../http/schemas.js';
import {
  applicantPage, applicantsQuery, applicationDetail, appliedJobs, applyBody, moveBody, myApplicationPage, statusCounts,
} from './applications.schemas.js';
import * as applications from './applications.service.js';

const candidate = ['candidate'] as const;
const recruiter = ['recruiter'] as const;
const both = ['candidate', 'recruiter'] as const;

export const applicationRoutes = [
  route({
    method: 'post', path: '/jobs/:id/applications', summary: 'Apply to a job', access: candidate,
    params: idParams, body: applyBody, response: applicationDetail, status: 201,
    handler: ({ user, params, body }) => applications.apply(user.id, params.id, body),
  }),
  route({
    method: 'get', path: '/applications', summary: 'My applications', access: candidate,
    query: pageQuery, response: myApplicationPage,
    handler: ({ user, query }) => applications.listMine(user.id, query),
  }),
  route({
    method: 'get', path: '/applied-jobs', summary: 'Ids of the jobs I applied to', access: candidate, response: appliedJobs,
    handler: ({ user }) => applications.listAppliedJobs(user.id),
  }),
  route({
    method: 'get', path: '/jobs/:id/applications', summary: 'Applicants for my job', access: recruiter,
    params: idParams, query: applicantsQuery, response: applicantPage,
    handler: ({ user, params, query }) => applications.listForJob(user.id, params.id, query),
  }),
  route({
    method: 'get', path: '/jobs/:id/application-counts', summary: 'Applicants per stage', access: recruiter,
    params: idParams, response: statusCounts,
    handler: ({ user, params }) => applications.countsForJob(user.id, params.id),
  }),
  route({
    method: 'get', path: '/applications/:id', summary: 'One application with its history', access: both,
    params: idParams, response: applicationDetail,
    handler: ({ user, params }) => applications.get(user, params.id),
  }),
  route({
    method: 'post', path: '/applications/:id/status', summary: 'Move an application to its next stage, or withdraw it', access: both,
    params: idParams, body: moveBody, response: applicationDetail,
    handler: ({ user, params, body }) => applications.move(user, params.id, body),
  }),
];
