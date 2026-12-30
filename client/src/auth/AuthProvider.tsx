import { useQueryClient } from '@tanstack/react-query';
import { createContext, use, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, ApiError, refreshSession, setAccessToken, setSessionEndHandler } from '../api/client';
import type { Session, User } from '../api/types';
import { Failure, Loading } from '../ui/states';

interface Auth {
  user: User | undefined;
  logIn: (input: { email: string; password: string }) => Promise<User>;
  register: (input: { email: string; password: string; fullName: string; role: string }) => Promise<User>;
  logOut: () => Promise<void>;
}

const AuthContext = createContext<Auth | undefined>(undefined);

export function useAuth() {
  const auth = use(AuthContext);
  if (!auth) throw new Error('useAuth needs AuthProvider');
  return auth;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<{ user?: User; ready: boolean; error?: Error }>({ ready: false });
  const queryClient = useQueryClient();

  // The refresh cookie outlives a page reload, so ask for a session first.
  const restore = useCallback(() => {
    setState({ ready: false });
    refreshSession().then(
      ({ user }) => setState({ user, ready: true }),
      (error: Error) => setState({ ready: true, error: error instanceof ApiError && error.status === 401 ? undefined : error }),
    );
  }, []);

  const end = useCallback(() => {
    setAccessToken(undefined);
    queryClient.clear(); // The next person on this device must not see this person's data.
    setState({ ready: true });
  }, [queryClient]);

  useEffect(() => {
    setSessionEndHandler(end);
    restore();
  }, [end, restore]);

  const value = useMemo<Auth>(() => {
    const start = async (path: string, input: unknown) => {
      const session = await api.post<Session>(path, input);
      queryClient.clear();
      setAccessToken(session.accessToken);
      setState({ user: session.user, ready: true });
      return session.user;
    };
    return {
      user: state.user,
      logIn: (input) => start('/auth/login', input),
      register: (input) => start('/auth/register', input),
      logOut: async () => {
        await api.post('/auth/logout');
        end();
      },
    };
  }, [state.user, end, queryClient]);

  if (!state.ready) return <Loading />;
  if (state.error) return <main className="page"><Failure error={state.error} retry={restore} /></main>;
  return <AuthContext value={value}>{children}</AuthContext>;
}
