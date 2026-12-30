import { z } from 'zod';
import { route } from '../../http/route.js';
import { idParams } from '../../http/schemas.js';
import { addMemberBody, company, companyBody, companyPatch, member, memberParams, myCompany } from './companies.schemas.js';
import * as companies from './companies.service.js';

const recruiter = ['recruiter'] as const;

export const companyRoutes = [
  route({
    method: 'post', path: '/companies', summary: 'Create a company and become its owner', access: recruiter,
    body: companyBody, response: myCompany, status: 201,
    handler: ({ user, body }) => companies.create(user.id, body),
  }),
  // Declared before /companies/:slug, which would otherwise match "mine".
  route({
    method: 'get', path: '/companies/mine', summary: 'Companies I recruit for', access: recruiter,
    response: z.array(myCompany),
    handler: ({ user }) => companies.listMine(user.id),
  }),
  route({
    method: 'get', path: '/companies/:slug', summary: 'Public company page', access: 'public',
    params: z.object({ slug: z.string().max(60) }), response: company,
    handler: ({ params }) => companies.getBySlug(params.slug),
  }),
  route({
    method: 'patch', path: '/companies/:id', summary: 'Edit a company (owner only)', access: recruiter,
    params: idParams, body: companyPatch, response: company,
    handler: ({ user, params, body }) => companies.update(user.id, params.id, body),
  }),
  route({
    method: 'get', path: '/companies/:id/members', summary: 'List the hiring team', access: recruiter,
    params: idParams, response: z.array(member),
    handler: ({ user, params }) => companies.listMembers(user.id, params.id),
  }),
  route({
    method: 'post', path: '/companies/:id/members', summary: 'Add a recruiter by email (owner only)', access: recruiter,
    params: idParams, body: addMemberBody, response: z.array(member), status: 201,
    handler: ({ user, params, body }) => companies.addMember(user.id, params.id, body.email),
  }),
  route({
    method: 'delete', path: '/companies/:id/members/:userId', summary: 'Remove a recruiter (owner only)', access: recruiter,
    params: memberParams,
    handler: ({ user, params }) => companies.removeMember(user.id, params.id, params.userId),
  }),
];
