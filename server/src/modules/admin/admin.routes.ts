import { route } from '../../http/route.js';
import { idParams } from '../../http/schemas.js';
import { adminUser, stats, userPage, userPatch, usersQuery } from './admin.schemas.js';
import * as admin from './admin.service.js';

const access = ['admin'] as const;

export const adminRoutes = [
  route({
    method: 'get', path: '/admin/stats', summary: 'Site totals', access, response: stats,
    handler: () => admin.getStats(),
  }),
  route({
    method: 'get', path: '/admin/users', summary: 'Find users', access, query: usersQuery, response: userPage,
    handler: ({ query }) => admin.listUsers(query),
  }),
  route({
    method: 'patch', path: '/admin/users/:id', summary: 'Activate or deactivate a user', access,
    params: idParams, body: userPatch, response: adminUser,
    handler: ({ user, params, body }) => admin.setActive(user.id, params.id, body.isActive),
  }),
  route({
    method: 'post', path: '/admin/jobs/:id/close', summary: 'Close any open job', access, params: idParams,
    handler: ({ params }) => admin.closeJob(params.id),
  }),
];
