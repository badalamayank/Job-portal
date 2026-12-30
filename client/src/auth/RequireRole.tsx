import { Navigate, Outlet, useLocation } from 'react-router';
import type { User } from '../api/types';
import { useAuth } from './AuthProvider';

export const homeFor = (user: User) => ({ candidate: '/', recruiter: '/recruiter', admin: '/admin' })[user.role];

/** Hides pages a role cannot use. The server checks every request as well, and that check is the real one. */
export function RequireRole({ role }: { role: User['role'] }) {
  const { user } = useAuth();
  const { pathname, search } = useLocation();
  if (!user) return <Navigate to={`/login?next=${encodeURIComponent(pathname + search)}`} replace />;
  if (user.role !== role) return <Navigate to={homeFor(user)} replace />;
  return <Outlet />;
}
