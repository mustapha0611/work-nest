import type { OpenAPIRegistry } from '@asteasolutions/zod-to-openapi';
import { z } from 'zod';
import { dataEnvelope } from '../schemas.js';
import { jsonResponse } from '../responses.js';

const healthSchema = z.object({
  status: z.literal('ok'),
  uptimeSeconds: z.number().int().min(0),
  timestamp: z.iso.datetime(),
});

export function registerHealthPaths(registry: OpenAPIRegistry): void {
  registry.registerPath({
    method: 'get',
    path: '/health',
    tags: ['Health'],
    summary: 'Liveness probe',
    description:
      'Reports that the process is running. It deliberately touches no dependency, so a failure means the process itself is unhealthy.',
    responses: {
      200: jsonResponse('The process is running.', dataEnvelope(healthSchema)),
    },
  });
}
