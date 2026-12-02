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
 * A 400 means "the title is invalid" on the create form, "that person cannot be
 * assigned" on an update, and "the link is malformed" on the detail route, so
 * the mapper needs the context to pick the right sentence.
 */
export type TaskErrorContext = 'list' | 'create' | 'update' | 'delete' | 'detail';

const BAD_REQUEST_MESSAGES: Record<TaskErrorContext, string> = {
  create: 'That task is not valid. Use a title of 2 to 200 characters.',
  update: 'That task change is not valid. Check the title, dates and assignee.',
  delete: 'That task could not be deleted.',
  detail: 'That task link is not valid.',
  list: 'The request was not valid. Reload the page and try again.',
};

/**
 * Turns a failed task request into one sentence a person can act on.
 *
 * A task outside the caller's project answers `404 TASK_NOT_FOUND` exactly like
 * a missing one, so the copy never confirms that an id exists elsewhere.
 */
export function describeTaskError(error: unknown, context: TaskErrorContext = 'list'): string {
  if (!(error instanceof HttpErrorResponse)) {
    return 'The API could not complete the request. Try again.';
  }

  if (error.status === 0) {
    return 'Cannot reach the API. Make sure the backend is running and try again.';
  }

  const code = apiErrorCode(error);

  if (code === 'TASK_NOT_FOUND') {
    return 'Task not found, or it no longer belongs to this project.';
  }

  if (code === 'PROJECT_NOT_FOUND') {
    return 'Project not found, or it no longer belongs to this workspace.';
  }

  if (code === 'WORKSPACE_NOT_FOUND') {
    return 'Workspace not found, or you no longer have access.';
  }

  if (code === 'PROJECT_ARCHIVED') {
    return 'This project is archived. Restore it before changing tasks.';
  }

  if (code === 'ASSIGNEE_NOT_MEMBER') {
    return 'That person is not a member of this workspace, so they cannot be assigned.';
  }

  if (error.status === 401 || code === 'UNAUTHENTICATED') {
    return 'Your session has expired. Sign in again.';
  }

  if (error.status === 403 || code === 'FORBIDDEN') {
    return 'You do not have permission to do that.';
  }

  if (error.status === 404) {
    return 'Task not found, or it no longer belongs to this project.';
  }

  if (error.status === 400 || code === 'INVALID_REQUEST') {
    return BAD_REQUEST_MESSAGES[context];
  }

  return 'The API could not complete the request. Try again.';
}

/** True only for a 404 that is about the task itself. */
export function isTaskNotFound(error: unknown): boolean {
  if (!(error instanceof HttpErrorResponse) || error.status !== 404) {
    return false;
  }

  return apiErrorCode(error) === 'TASK_NOT_FOUND';
}
