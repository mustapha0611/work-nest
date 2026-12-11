/** Name of the cookie security scheme registered in `registry.ts`. */
export const SESSION_SECURITY_SCHEME = 'sessionCookie';

/** Tag names keep the Swagger UI groups stable and typo-free. */
export const TAGS = {
  health: 'Health',
  auth: 'Authentication',
  workspaces: 'Workspaces',
  members: 'Members',
  projects: 'Projects',
  tasks: 'Tasks',
  dashboard: 'Dashboard',
} as const;
