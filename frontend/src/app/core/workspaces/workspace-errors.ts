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
 * A 400 means different things on these screens: the create form rejected a
 * name, while the detail route rejected a malformed id. The mapper owns the
 * copy, so it needs to know which sentence applies.
 */
export type WorkspaceErrorContext = 'list' | 'create' | 'detail' | 'member';

const BAD_REQUEST_MESSAGES: Record<WorkspaceErrorContext, string> = {
  create: 'That workspace name is not valid. Use 2 to 80 characters.',
  detail: 'That workspace link is not valid.',
  list: 'The request was not valid. Reload the page and try again.',
  member: 'That member change is not valid. Check the email or role and try again.',
};

/**
 * Turns a failed workspace request into one sentence a person can act on.
 *
 * The API deliberately answers 404 `WORKSPACE_NOT_FOUND` for both "this
 * workspace is gone" and "you are not a member", so the copy stays deliberately
 * vague and never confirms that a workspace id exists.
 */
export function describeWorkspaceError(
  error: unknown,
  context: WorkspaceErrorContext = 'list',
): string {
  if (!(error instanceof HttpErrorResponse)) {
    return 'The API could not complete the request. Try again.';
  }

  if (error.status === 0) {
    return 'Cannot reach the API. Make sure the backend is running and try again.';
  }

  const code = apiErrorCode(error);

  // Membership endpoints reuse 404 for two different records. The code, not the
  // status, decides which sentence is true.
  if (code === 'USER_NOT_FOUND') {
    return 'No active account matches that email.';
  }

  if (code === 'MEMBER_NOT_FOUND') {
    return 'That person is no longer a member of this workspace.';
  }

  if (code === 'ALREADY_MEMBER') {
    return 'That account is already a member of this workspace.';
  }

  if (code === 'LAST_OWNER') {
    return 'A workspace must keep at least one owner. Promote someone else first.';
  }

  if (error.status === 401 || code === 'UNAUTHENTICATED') {
    return 'Your session has expired. Sign in again.';
  }

  if (error.status === 403 || code === 'FORBIDDEN') {
    return 'You do not have permission to do that.';
  }

  if (error.status === 404 || code === 'WORKSPACE_NOT_FOUND') {
    return 'Workspace not found, or you no longer have access.';
  }

  if (error.status === 400 || code === 'INVALID_REQUEST') {
    return BAD_REQUEST_MESSAGES[context];
  }

  if (error.status === 409) {
    return 'The workspace could not be changed. Reload and try again.';
  }

  return 'The API could not complete the request. Try again.';
}

/**
 * A 404 is used on purpose for both "missing" and "not a member of".
 *
 * The UI may therefore show a generic not-found screen, but must never claim
 * that the workspace does not exist.
 */
export function isWorkspaceNotFound(error: unknown): boolean {
  if (!(error instanceof HttpErrorResponse) || error.status !== 404) {
    return false;
  }

  const code = apiErrorCode(error);

  // `USER_NOT_FOUND` and `MEMBER_NOT_FOUND` are 404s about a person, not about
  // the workspace; they must not trigger the workspace not-found screen.
  return code !== 'USER_NOT_FOUND' && code !== 'MEMBER_NOT_FOUND';
}
