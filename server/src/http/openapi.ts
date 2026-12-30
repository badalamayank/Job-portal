import { z } from 'zod';
import type { AnyRoute } from './route.js';

type JsonSchema = Record<string, unknown> & { properties?: Record<string, unknown>; required?: string[] };

const toSchema = (schema: z.ZodType, io: 'input' | 'output') => {
  const { $schema: _, ...json } = z.toJSONSchema(schema, { io, unrepresentable: 'any' });
  return json as JsonSchema;
};

function parameters(schema: z.ZodType | undefined, location: 'path' | 'query') {
  if (!schema) return [];
  const { properties = {}, required = [] } = toSchema(schema, 'input');
  return Object.entries(properties).map(([name, value]) => ({
    name, in: location, required: location === 'path' || required.includes(name), schema: value,
  }));
}

const errorResponse = {
  description: 'Error',
  content: {
    'application/json': {
      schema: toSchema(z.object({
        error: z.object({
          code: z.string(),
          message: z.string(),
          details: z.array(z.object({ field: z.string(), message: z.string() })).optional(),
          requestId: z.string(),
        }),
      }), 'output'),
    },
  },
};

export function buildOpenApi(groups: Record<string, AnyRoute[]>) {
  const paths: Record<string, Record<string, unknown>> = {};
  for (const [tag, routes] of Object.entries(groups)) {
    for (const r of routes) {
      const path = r.path.replace(/:(\w+)/g, '{$1}');
      const roles = Array.isArray(r.access) ? r.access.join(', ') : r.access === 'any' ? 'any logged-in user' : 'everyone';
      const requestBody = r.upload
        ? { content: { 'multipart/form-data': { schema: { type: 'object', required: ['file'], properties: { file: { type: 'string', format: 'binary' } } } } } }
        : r.body && { content: { 'application/json': { schema: toSchema(r.body, 'input') } } };
      (paths[path] ??= {})[r.method] = {
        tags: [tag],
        summary: r.summary,
        description: `Access: ${roles}`,
        security: r.access === 'public' ? [] : [{ bearer: [] }],
        parameters: [...parameters(r.params, 'path'), ...parameters(r.query, 'query')],
        requestBody: requestBody || undefined,
        responses: {
          [r.response ? (r.status ?? 200) : 204]: r.response
            ? { description: 'Success', content: { 'application/json': { schema: toSchema(r.response, 'output') } } }
            : { description: 'Success' },
          default: errorResponse,
        },
      };
    }
  }
  return {
    openapi: '3.1.0',
    info: { title: 'Openings API', version: '1.0.0' },
    servers: [{ url: '/api/v1' }],
    components: { securitySchemes: { bearer: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } } },
    paths,
  };
}
