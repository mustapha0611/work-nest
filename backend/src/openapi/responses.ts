import type { z } from 'zod';
import { errorResponseSchema } from './schemas.js';

/**
 * Response helpers.
 *
 * They exist so every operation describes the same media type and error
 * envelope. The return shape matches the generator's `ResponseConfig`.
 */
export function jsonResponse(description: string, schema: z.ZodType) {
  return {
    description,
    content: {
      'application/json': { schema },
    },
  };
}

export function errorResponse(description: string) {
  return jsonResponse(description, errorResponseSchema);
}
