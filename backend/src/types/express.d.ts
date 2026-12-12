import type { ProjectStatus } from '../generated/prisma/enums.js';
import type { Role } from '../generated/prisma/enums.js';
import type { PublicUser } from '../modules/auth/auth.types.js';

/**
 * Express request augmentation.
 *
 * `requireAuth` is the only writer of `user`; `requireWorkspaceRole` is the only
 * writer of `membership`; `requireProject` is the only writer of `project`.
 * Reading one in a handler that is not behind the matching middleware is a type
 * error, which is exactly the reminder you want.
 */
declare global {
  namespace Express {
    interface Request {
      /** Set by the request logger; present for every request it handles. */
      requestId?: string;
      user?: PublicUser;
      membership?: { workspaceId: string; role: Role };
      project?: { id: string; workspaceId: string; status: ProjectStatus };
    }
  }
}

export {};
