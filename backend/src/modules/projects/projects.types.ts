import type { ProjectStatus } from '../../generated/prisma/enums.js';

/**
 * The project shape the API exposes.
 *
 * Kept separate from the database record so relation objects and future
 * private columns cannot leak by accident. Dates are serialised here rather
 * than by the driver, matching the workspace DTOs.
 */
export interface ProjectSummary {
  id: string;
  name: string;
  description: string | null;
  status: ProjectStatus;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

interface ProjectSummaryInput {
  id: string;
  name: string;
  description: string | null;
  status: ProjectStatus;
  archivedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export function toProjectSummary(input: ProjectSummaryInput): ProjectSummary {
  return {
    id: input.id,
    name: input.name,
    description: input.description,
    status: input.status,
    archivedAt: input.archivedAt?.toISOString() ?? null,
    createdAt: input.createdAt.toISOString(),
    updatedAt: input.updatedAt.toISOString(),
  };
}
