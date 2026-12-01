/**
 * A project's lifecycle state.
 *
 * Mirrors the backend `ProjectStatus` enum. Projects are archived, never
 * deleted, so `ARCHIVED` is the closest thing to "gone" the UI ever shows.
 */
export type ProjectStatus = 'ACTIVE' | 'ARCHIVED';

/** The list filter adds `all`; it is a query concept, not a stored status. */
export type ProjectStatusFilter = 'active' | 'archived' | 'all';

export interface ProjectSummary {
  id: string;
  name: string;
  description: string | null;
  status: ProjectStatus;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

const FILTERS: readonly ProjectStatusFilter[] = ['active', 'archived', 'all'];

/** Narrows untrusted input, such as a `<select>` value, to a known filter. */
export function isProjectStatusFilter(value: string): value is ProjectStatusFilter {
  return (FILTERS as readonly string[]).includes(value);
}

export const PROJECT_STATUS_LABELS: Record<ProjectStatus, string> = {
  ACTIVE: 'Active',
  ARCHIVED: 'Archived',
};
