import type { Role } from '../generated/prisma/enums.js';
import type { PublicUser } from '../modules/auth/auth.types.js';

/**
 * Express request augmentation.
 *
 * `requireAuth` is the only writer of `user`; `requireWorkspaceRole` is the only
 * writer of `membership`. Reading either in a handler that is not behind the
 * matching middleware is a type error, which is exactly the reminder you want.
 */
declare global {
  namespace Express {
    interface Request {
      user?: PublicUser;
      membership?: { workspaceId: string; role: Role };
    }
  }
}

export {};
