import type { Session } from './types';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details: { field: string; message: string }[] = [],
  ) {
    super(message);
  }
}

// Kept in memory only. Storing it in localStorage would let any injected script steal it.
let accessToken: string | undefined;
let onSessionEnd = () => {};

export const setAccessToken = (token: string | undefined) => { accessToken = token; };
export const setSessionEndHandler = (handler: () => void) => { onSessionEnd = handler; };

async function send(method: string, path: string, body?: unknown): Promise<Response> {
  const isFile = body instanceof FormData;
  try {
    return await fetch(`/api/v1${path}`, {
      method,
      headers: {
        ...(accessToken && { Authorization: `Bearer ${accessToken}` }),
        ...(body !== undefined && !isFile && { 'Content-Type': 'application/json' }),
      },
      body: isFile ? body : body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'offline', 'Cannot reach the server. Check your connection and try again.');
  }
}

async function read<T>(res: Response): Promise<T> {
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => undefined);
  if (res.ok) return data as T;
  const error = data?.error;
  throw new ApiError(res.status, error?.code ?? 'unknown', error?.message ?? 'The server did not respond properly. Try again.', error?.details);
}

let refreshing: Promise<Session> | undefined;

/** Refresh tokens work once, so calls are shared within a tab and queued between tabs. */
export function refreshSession(): Promise<Session> {
  const run = async () => {
    const session = await read<Session>(await send('POST', '/auth/refresh'));
    accessToken = session.accessToken;
    return session;
  };
  refreshing ??= (navigator.locks ? navigator.locks.request('refresh-session', run) : run())
    .finally(() => { refreshing = undefined; }) as Promise<Session>;
  return refreshing;
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const hadToken = accessToken !== undefined;
  let res = await send(method, path, body);
  if (res.status === 401 && hadToken) {
    try {
      await refreshSession();
    } catch (error) {
      // Only a refused refresh ends the session. A dropped connection should not log anyone out.
      if (error instanceof ApiError && error.status === 401) {
        accessToken = undefined;
        onSessionEnd();
      }
      throw error;
    }
    res = await send(method, path, body);
  }
  return read<T>(res);
}

export const api = {
  get: <T>(path: string) => request<T>('GET', path),
  post: <T = void>(path: string, body?: unknown) => request<T>('POST', path, body),
  put: <T = void>(path: string, body?: unknown) => request<T>('PUT', path, body),
  patch: <T = void>(path: string, body?: unknown) => request<T>('PATCH', path, body),
  delete: <T = void>(path: string) => request<T>('DELETE', path),
};

export function queryString(values: Record<string, string | number | null | undefined>) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) if (value) params.set(key, String(value));
  const text = params.toString();
  return text ? `?${text}` : '';
}
