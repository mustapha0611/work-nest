import { HttpErrorResponse } from '@angular/common/http';

interface ApiErrorBody {
  error?: {
    code?: unknown;
  };
}

function apiErrorCode(error: HttpErrorResponse): string | null {
  const body: unknown = error.error;

  if (typeof body !== 'object' || body === null) {
    return null;
  }

  const { error: inner } = body as ApiErrorBody;

  if (typeof inner !== 'object' || inner === null) {
    return null;
  }

  return typeof inner.code === 'string' ? inner.code : null;
}

/**
 * Where the message will be shown.
 *
 * A 400 means "the name is invalid" on the create form but "the link is
 * malformed" on the detail route, so the mapper needs the context to pick the
 * right sentence.
 */
export type ProjectErrorContext = 'list' | 'create' | 'update' | 'detail';

const BAD_REQUEST_MESSAGES: Record<ProjectErrorContext, string> = {
  create: 'That project name is not valid. Use 2 to 80 characters.',
  update: 'That project change is not valid. Check the name and description.',
  detail: 'That project link is not valid.',
  list: 'The request was not valid. Reload the page and try again.',
};

/**
 * Turns a failed project request into one sentence a person can act on.
 *
 * A project outside the caller's workspace answers `404 PROJECT_NOT_FOUND`
 * exactly like a missing one, so the copy never confirms that an id exists
 * somewhere else.
 */
export function describeProjectError(
  error: unknown,
  context: ProjectErrorContext = 'list',
): string {
  if (!(error instanceof HttpErrorResponse)) {
    return 'The API could not complete the request. Try again.';
  }

  if (error.status === 0) {
    return 'Cannot reach the API. Make sure the backend is running and try again.';
  }

  const code = apiErrorCode(error);

  if (code === 'PROJECT_NOT_FOUND') {
    return 'Project not found, or it no longer belongs to this workspace.';
  }

  if (code === 'WORKSPACE_NOT_FOUND') {
    return 'Workspace not found, or you no longer have access.';
  }

  if (error.status === 401 || code === 'UNAUTHENTICATED') {
    return 'Your session has expired. Sign in again.';
  }

  if (error.status === 403 || code === 'FORBIDDEN') {
    return 'You do not have permission to do that.';
  }

  if (error.status === 404) {
    return 'Project not found, or it no longer belongs to this workspace.';
  }

  if (error.status === 400 || code === 'INVALID_REQUEST') {
    return BAD_REQUEST_MESSAGES[context];
  }

  return 'The API could not complete the request. Try again.';
}

/** True only for a 404 that is about the project itself. */
export function isProjectNotFound(error: unknown): boolean {
  if (!(error instanceof HttpErrorResponse) || error.status !== 404) {
    return false;
  }

  return apiErrorCode(error) !== 'WORKSPACE_NOT_FOUND';
}
