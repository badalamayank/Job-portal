import type { AuthUser } from '../modules/auth/tokens.js';

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}
